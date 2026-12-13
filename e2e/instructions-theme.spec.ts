import { randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';

for (const colorScheme of ['light', 'dark'] as const) test(`instruções seguem o visual Selo Noir com sistema ${colorScheme}`, async ({ page }) => {
  await page.emulateMedia({ colorScheme });
  await page.goto('/cadastro');
  await page.getByLabel('Nome').fill('Candidato Visual');
  await page.getByLabel('E-mail').fill(`visual-${randomBytes(4).toString('hex')}@example.test`);
  await page.getByLabel('Senha').fill('senha-de-teste-123');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await page.locator('[data-track="ai-engineer"]').getByRole('button', { name: 'Iniciar tentativa' }).click();
  await page.getByRole('link', { name: 'Abrir desafio' }).click();
  await expect(page.getByRole('heading', { name: 'Antes de começar a prova' })).toBeVisible();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(13, 11, 10)');
  await expect(page.getByRole('link', { name: 'Abrir no DataProof Exam' })).toHaveCSS('background-color', 'rgb(226, 96, 60)');
  await page.screenshot({ path: `e2e/screenshots/${test.info().project.name}-instrucoes-selo-noir-${colorScheme}.png`, fullPage: true });
});
