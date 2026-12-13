import { expect, test, type Page } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { PROHIBITED_EXECUTABLE_NAMES } from '../src/domain/seb-config';

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `e2e/screenshots/${test.info().project.name}-${name}.png`, fullPage: true });
const uniq = () => randomBytes(4).toString('hex');
const testPort = process.env.E2E_PORT ?? '3100';

async function signUp(page: Page, name: string) {
  const email = `${name.toLowerCase()}-${uniq()}@example.test`;
  await page.goto('/cadastro');
  await page.getByLabel('Nome').fill(name);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('senha-de-teste-123');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page).toHaveURL(/\/trilhas$/, { timeout: 45_000 });
  return email;
}

test('entrada DataProof Exam, fallback Plano B (/dataproof.seb) e saída limpa (/sair-prova)', async ({
  page,
  browser,
}) => {
  const accountEmail = await signUp(page, 'CandidatoExam');
  await page.locator('[data-track="ai-engineer"]').getByRole('button', { name: 'Iniciar tentativa' }).click();
  await expect(page).toHaveURL(/\/tentativas\/[a-f0-9]{24}$/);
  const attemptId = new URL(page.url()).pathname.split('/').pop()!;

  await page.getByRole('link', { name: 'Abrir desafio' }).click();
  await expect(page).toHaveURL(`/tentativas/${attemptId}/instrucoes`);
  await expect(page.getByRole('heading', { name: 'Antes de começar a prova' })).toBeVisible();
  await expect(page.getByText('Perfil: AI Engineer')).toBeVisible();

  await expect(page.getByRole('link', { name: 'Abrir no DataProof Exam' })).toHaveAttribute(
    'href',
    `dataproof://prova/${attemptId}/desafio`,
  );
  await expect(page.getByRole('link', { name: 'Baixar DataProof Exam' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Guia rápido de instalação/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Abrir prova no Safe Exam Browser' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Iniciar prova no navegador' })).toHaveAttribute('href', `/tentativas/${attemptId}/desafio`);
  await expect(page.locator('form[action="/seb/launch"] input[name="attemptId"]')).toHaveValue(attemptId);
  await shot(page, '17-instrucoes-dataproof-exam');
  await page.goto(`/tentativas/${attemptId}/desafio`);
  await expect(page).toHaveURL(`/tentativas/${attemptId}/desafio`);
  await expect(page.getByRole('region', { name: 'Consentimento' })).toBeVisible();
  const browserSession = await page.request.post(`/tentativas/${attemptId}/sessao`, {
    data: { action: 'start' },
  });
  expect(browserSession.status()).toBe(404); // A sessão ainda exige consentimento.

  // Handoff de uso único: o navegador comum autoriza, o SEB começa sem cookies na prova.
  const launchResponse = await page.request.post('/seb/launch', {
    form: { attemptId },
    headers: { origin: new URL(page.url()).origin },
    maxRedirects: 0,
  });
  expect(launchResponse.status(), await launchResponse.text()).toBe(303);
  const launchLocation = launchResponse.headers().location;
  expect(launchLocation).toMatch(new RegExp(`^seb://127\\.0\\.0\\.1:${testPort}/dataproof\\.seb\\?attemptId=${attemptId}&handoff=[a-f0-9]{64}$`));
  const configUrl = launchLocation.replace(/^seb:/, 'http:');
  const handoffConfigResponse = await page.request.get(configUrl);
  expect(handoffConfigResponse.status()).toBe(200);
  const handoffConfig = await handoffConfigResponse.text();
  const claimUrl = handoffConfig.match(/<key>startURL<\/key>\s*<string>([^<]+)<\/string>/)?.[1]?.replaceAll('&amp;', '&');
  expect(claimUrl).toContain(`/seb/claim?attemptId=${attemptId}&handoff=`);
  const handoffSebContext = await browser.newContext({ userAgent: 'SEB/3.10.0' });
  const handoffSebPage = await handoffSebContext.newPage();
  await handoffSebPage.goto(claimUrl!);
  await expect(handoffSebPage).toHaveURL(`/tentativas/${attemptId}/desafio`);
  await expect(handoffSebPage.getByRole('heading', { name: 'Desafio: AI Engineer' })).toBeVisible();
  await shot(handoffSebPage, '17c-prova-direta-seb');
  await handoffSebContext.close();
  const replayResponse = await page.request.get(claimUrl!, { maxRedirects: 0 });
  expect(replayResponse.status()).toBeGreaterThanOrEqual(400);

  // O SEB inicia com cookies limpos: a entrada deve retomar esta tentativa.
  const cleanSebContext = await browser.newContext({ userAgent: 'SEB/3.10.0' });
  const cleanSebPage = await cleanSebContext.newPage();
  await cleanSebPage.goto(`/tentativas/${attemptId}/instrucoes`);
  await expect(cleanSebPage).toHaveURL(/\/entrar\?returnTo=/);
  await cleanSebPage.getByRole('navigation').getByRole('link', { name: 'Criar conta' }).click();
  await expect(cleanSebPage).toHaveURL(/\/cadastro\?returnTo=/);
  await cleanSebPage.getByRole('navigation').getByRole('link', { name: 'Entrar' }).click();
  await expect(cleanSebPage).toHaveURL(/\/entrar\?returnTo=/);
  await cleanSebPage.reload();
  await cleanSebPage.getByLabel('E-mail').fill(accountEmail);
  await cleanSebPage.getByLabel('Senha').fill('senha-de-teste-123');
  await cleanSebPage.getByRole('button', { name: 'Entrar' }).click();
  await expect(cleanSebPage).toHaveURL(`/tentativas/${attemptId}/instrucoes`);
  await expect(cleanSebPage.getByRole('heading', { name: 'Abra a prova pelo navegador comum' })).toBeVisible();
  await cleanSebContext.close();

  // Isolamento: outro aluno não acessa as instruções da tentativa alheia.
  const otherContext = await browser.newContext();
  const otherPage = await otherContext.newPage();
  await signUp(otherPage, 'Intruso');
  const forbiddenRes = await otherPage.goto(`/tentativas/${attemptId}/instrucoes`);
  expect(forbiddenRes?.status()).toBe(404);
  const foreignLaunch = await otherPage.request.post('/seb/launch', {
    form: { attemptId }, headers: { origin: new URL(otherPage.url()).origin }, maxRedirects: 0,
  });
  expect(foreignLaunch.status()).toBe(403);
  await otherContext.close();

  // Simula visualização dentro do DataProof Exam / SEB (User-Agent com SEB/).
  const sebContext = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 SEB/3.10.0',
  });
  await sebContext.addCookies(await page.context().cookies());
  const sebPage = await sebContext.newPage();
  await sebPage.goto(`/tentativas/${attemptId}/instrucoes`);
  await expect(sebPage.getByRole('heading', { name: 'Ambiente DataProof Exam detectado' })).toBeVisible();
  await expect(sebPage.getByRole('link', { name: 'Iniciar prova' })).toHaveAttribute(
    'href',
    `/tentativas/${attemptId}/desafio`,
  );
  await expect(sebPage.getByRole('link', { name: 'Encerrar aplicativo de prova' })).toHaveAttribute(
    'href',
    '/sair-prova',
  );
  await shot(sebPage, '17b-instrucoes-dentro-do-app');
  await sebContext.close();

  // Verifica download e paridade da blacklist de 73 processos em /dataproof.seb.
  const sebResponse = await page.request.get('/dataproof.seb');
  expect(sebResponse.status()).toBe(200);
  expect(sebResponse.headers()['content-type']).toBe('application/seb');
  expect(sebResponse.headers()['content-disposition']).toContain('filename="dataproof.seb"');
  expect(sebResponse.headers()['cache-control']).toContain('no-store');
  const sebXml = await sebResponse.text();
  expect(sebXml).toContain(`<key>quitURL</key>\n  <string>http://127.0.0.1:${testPort}/sair-prova</string>`);
  const attemptSebResponse = await page.request.get(`/dataproof.seb?attemptId=${attemptId}`);
  expect(attemptSebResponse.status()).toBe(200);
  expect(await attemptSebResponse.text()).toContain(
    `<key>startURL</key>\n  <string>http://127.0.0.1:${testPort}/tentativas/${attemptId}/instrucoes</string>`,
  );
  expect(sebXml).toContain('<key>sendBrowserExamKey</key>\n  <true />');
  expect(sebXml).toContain('<key>browserMediaCaptureCamera</key>\n  <true />');
  expect(sebXml).toContain('<key>browserMediaCaptureMicrophone</key>\n  <true />');
  for (const executable of PROHIBITED_EXECUTABLE_NAMES) {
    expect(sebXml).toContain(`<string>${executable}</string>`);
  }

  // Verifica rota pública /sair-prova (QuitUrl do executável).
  const quitRes = await page.goto('/sair-prova');
  expect(quitRes?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'Encerrar sessão de prova' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Fechar DataProof Exam' })).toHaveCount(0);
  await shot(page, '18-sair-prova');
});

test('Data Engineer continua a entrevista na mesma sessão do SEB após enviar a prova', async ({ page, browser }) => {
  test.setTimeout(180_000);
  await signUp(page, 'CandidatoSebDefesa');
  await page.locator('[data-track="data-engineer"]').getByRole('button', { name: 'Iniciar tentativa' }).click();
  await expect(page).toHaveURL(/\/tentativas\/[a-f0-9]{24}$/);
  const attemptId = new URL(page.url()).pathname.split('/').pop()!;
  const launchResponse = await page.request.post('/seb/launch', {
    form: { attemptId }, headers: { origin: new URL(page.url()).origin }, maxRedirects: 0,
  });
  expect(launchResponse.status(), await launchResponse.text()).toBe(303);
  const configUrl = launchResponse.headers().location.replace(/^seb:/, 'http:');
  const config = await (await page.request.get(configUrl)).text();
  const claimUrl = config.match(/<key>startURL<\/key>\s*<string>([^<]+)<\/string>/)?.[1]?.replaceAll('&amp;', '&');
  expect(claimUrl).toBeTruthy();
  const sebContext = await browser.newContext({ userAgent: 'SEB/3.10.0', permissions: ['camera', 'microphone'] });
  const sebPage = await sebContext.newPage();
  await sebPage.goto(claimUrl!);
  await expect(sebPage).toHaveURL(`/tentativas/${attemptId}/desafio`);
  await sebPage.getByLabel(/Li e aceito/).check();
  await sebPage.getByRole('button', { name: 'Aceitar e continuar' }).click();
  await sebPage.getByRole('button', { name: 'Iniciar prova (tela cheia)' }).click();
  const exam = sebPage.getByRole('region', { name: 'Questões da prova Data Engineer' });
  for (let index = 0; index < 7; index++) {
    if (index === 1 || index === 2) await exam.getByRole('textbox', { name: /Justificativa da questão/ }).fill('Expliquei a deduplicação por identificador e a receita por loja.');
    await exam.getByRole('button', { name: 'Próxima questão' }).click();
  }
  await exam.getByRole('button', { name: 'Enviar prova final' }).click();
  await expect(sebPage).toHaveURL(`/tentativas/${attemptId}/defesa`, { timeout: 30_000 });
  await expect(sebPage.getByRole('button', { name: 'Começar resposta 1' })).toBeVisible();
  await shot(sebPage, '17d-entrevista-na-mesma-sessao-seb');
  await sebContext.close();
});
