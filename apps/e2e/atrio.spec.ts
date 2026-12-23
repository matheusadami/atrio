import { expect, test } from '@playwright/test';

/** Zod testa `eval` dentro de um try, que a CSP barra; a sessão apagada responde 404 ao ser relida. */
const EXPECTED_ERRORS = /script-src|status of 404/;

test('add a folder, list, filter, search, read, copy, rename, summarize and delete', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  const detail = page.getByRole('main', { name: 'Detalhe da sessão' });
  const cards = page.getByRole('region', { name: 'Sessões', exact: true }).getByRole('listitem');
  await page.goto('/');
  await expect(cards).toHaveCount(1);

  await page.getByRole('button', { name: 'Gerenciar contas' }).click();
  const accounts = page.getByRole('dialog');
  await accounts.getByRole('button', { name: 'Adicionar pasta' }).click();
  await accounts.getByRole('textbox', { name: 'Caminho da pasta' }).fill('~/.claude-work');
  await accounts.getByRole('textbox', { name: 'Nome da conta' }).fill('Work');
  await accounts.getByRole('button', { name: 'Adicionar', exact: true }).click();
  await expect(accounts.getByText('Work', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(cards).toHaveCount(2);
  await expect(page.getByRole('contentinfo')).toContainText('1 vazia escondida');
  await expect(cards.first()).toContainText('feat/e2e');

  await page.getByRole('group', { name: 'Contas' }).getByRole('button', { name: 'Work' }).click();
  await expect(cards).toHaveCount(1);
  await page.getByRole('button', { name: 'Limpar filtros' }).click();

  await page.getByRole('searchbox').fill('PINEAPPLE');
  await expect(cards).toHaveCount(1);
  await page.getByRole('button', { name: /pineapple/ }).click();
  await expect(detail.getByText('Let me check the flow.')).toBeVisible();
  await expect(detail.getByText('the error mentions pineapple').last()).toBeInViewport();
  await expect(detail.getByRole('link', { name: 'app #1' })).toBeVisible();

  await page.goBack();
  await expect(detail).toHaveCount(0);
  await page.getByRole('button', { name: 'Fix login', exact: true }).click();

  await detail.getByRole('button', { name: 'Copiar ID' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('000000000001');

  await detail.getByRole('button', { name: 'Renomear' }).click();
  await detail.getByRole('textbox', { name: 'Nome da sessão' }).fill('Login fixed');
  await detail.getByRole('textbox', { name: 'Nome da sessão' }).press('Enter');
  await expect(detail.getByRole('heading', { name: 'Login fixed' })).toBeVisible();

  await detail.getByRole('button', { name: 'Gerar resumo' }).click();
  await expect(detail.getByText('Nothing is pending.')).toBeVisible();

  await detail.getByRole('button', { name: 'Apagar' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Apagar 1 sessão' }).click();
  await expect(dialog.getByText('Apagada')).toBeVisible();
  await dialog.getByRole('button', { name: 'Fechar' }).click();
  await expect(detail).toHaveCount(0);
  await page.getByRole('searchbox').fill('');
  await expect(cards).toHaveCount(1);
  expect(errors.filter((error) => !EXPECTED_ERRORS.test(error))).toEqual([]);
});
