import type { Page } from '@playwright/test';

/** Simula a passagem para o SEB no mesmo contexto de teste, sem depender do app nativo. */
export async function enterExam(page: Page, attemptPath: string): Promise<void> {
  const attemptId = attemptPath.match(/\/tentativas\/([a-f0-9]{24})/i)?.[1];
  if (!attemptId) throw new Error(`Tentativa inválida: ${attemptPath}`);
  const origin = new URL(page.url()).origin;
  const launch = await page.request.post('/seb/launch', {
    form: { attemptId }, headers: { origin }, maxRedirects: 0,
  });
  if (launch.status() !== 303) throw new Error(`Handoff recusado: ${launch.status()} ${await launch.text()}`);
  const location = launch.headers().location;
  if (!location?.startsWith('seb://')) throw new Error(`URL do SEB inválida: ${location}`);
  const config = await page.request.get(location.replace(/^seb:/, 'http:'));
  if (!config.ok()) throw new Error(`Configuração SEB recusada: ${config.status()}`);
  const xml = await config.text();
  const claim = xml.match(/<key>startURL<\/key>\s*<string>([^<]+)<\/string>/)?.[1]?.replaceAll('&amp;', '&');
  if (!claim) throw new Error('Configuração SEB sem startURL.');
  await page.goto(claim);
}
