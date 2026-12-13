import { randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('candidato inicia a prova no navegador comum com consentimento e tela cheia', async ({ page }) => {
  await page.goto('/cadastro');
  await page.getByLabel('Nome').fill('Candidato Navegador');
  await page.getByLabel('E-mail').fill(`navegador-${randomBytes(4).toString('hex')}@example.test`);
  await page.getByLabel('Senha').fill('senha-de-teste-123');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page).toHaveURL(/\/trilhas$/);

  await page.locator('[data-track="data-engineer"]').getByRole('button', { name: 'Iniciar tentativa' }).click();
  await expect(page).toHaveURL(/\/tentativas\/[a-f0-9]{24}$/);
  const attemptUrl = new URL(page.url()).pathname;
  await page.getByRole('link', { name: 'Abrir desafio' }).click();
  await expect(page).toHaveURL(`${attemptUrl}/instrucoes`);
  await page.screenshot({ path: `e2e/screenshots/${test.info().project.name}-browser-instrucoes.png`, fullPage: true });

  await page.getByRole('link', { name: 'Iniciar prova no navegador' }).click();
  await expect(page).toHaveURL(`${attemptUrl}/desafio`);
  await expect(page.getByRole('region', { name: 'Consentimento' })).toBeVisible();
  await page.screenshot({ path: `e2e/screenshots/${test.info().project.name}-browser-consentimento.png`, fullPage: true });
  await page.getByLabel(/Li e aceito/).check();
  await page.getByRole('button', { name: 'Aceitar e continuar' }).click();
  await page.getByRole('button', { name: 'Iniciar prova (tela cheia)' }).click();
  await expect(page.getByRole('region', { name: 'Questões da prova Data Engineer' })).toBeVisible();
  expect(await page.evaluate(() => document.fullscreenElement !== null)).toBe(true);
  await page.getByRole('radio').nth(1).check();
  await expect(page.getByRole('status').filter({ hasText: 'Respostas salvas automaticamente.' })).toBeVisible();
  await page.screenshot({ path: `e2e/screenshots/${test.info().project.name}-browser-prova.png`, fullPage: true });
});
