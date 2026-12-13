import { randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('instruções conservam visual claro no sistema escuro', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/cadastro');
  await page.getByLabel('Nome').fill('Candidato Visual');
  await page.getByLabel('E-mail').fill(`visual-${randomBytes(4).toString('hex')}@example.test`);
  await page.getByLabel('Senha').fill('senha-de-teste-123');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await page.locator('[data-track="ai-engineer"]').getByRole('button', { name: 'Iniciar tentativa' }).click();
  await page.getByRole('link', { name: 'Abrir desafio' }).click();
  await expect(page.getByRole('heading', { name: 'Antes de começar a prova' })).toBeVisible();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(246, 247, 249)');
  await expect(page.getByRole('region', { name: 'Regras da prova' })).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.screenshot({ path: `e2e/screenshots/${test.info().project.name}-instrucoes-tema-claro.png`, fullPage: true });
});
