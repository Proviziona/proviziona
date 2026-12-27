import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const REGRAS = [
  'wcag2a',
  'wcag2aa',
  'wcag21a',
  'wcag21aa',
  'wcag22a',
  'wcag22aa',
];

async function violacoes(page: Page): Promise<string[]> {
  const resultado = await new AxeBuilder({ page }).withTags(REGRAS).analyze();
  return resultado.violations.flatMap(({ id, help, nodes }) =>
    nodes.map((no) => `${id}: ${help} → ${no.target.join(' ')}`),
  );
}

async function criarProvisionamento(page: Page, nome: string): Promise<void> {
  await page.getByLabel('Nome').fill(nome);
  await page.getByLabel('Valor alvo').fill('1500,00');
  await page.getByLabel('Data alvo').fill('2027-01-15');
  await page.getByRole('button', { name: 'Criar provisionamento' }).click();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByText('Você ainda não criou nenhum provisionamento.'),
  ).toBeVisible();
});

test('lista vazia', async ({ page }) => {
  expect(await violacoes(page)).toEqual([]);
});

test('provisionamento criado', async ({ page }) => {
  await criarProvisionamento(page, 'IPVA');
  await expect(page.getByRole('listitem')).toHaveCount(1);
  expect(await violacoes(page)).toEqual([]);
});

test('erro de validação', async ({ page }) => {
  await criarProvisionamento(page, ' ');
  await expect(page.getByRole('status')).toHaveText(
    'Informe o nome do provisionamento.',
  );
  expect(await violacoes(page)).toEqual([]);
});

test('tela estreita', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await criarProvisionamento(page, 'IPVA');
  await expect(page.getByRole('listitem')).toHaveCount(1);
  expect(await violacoes(page)).toEqual([]);
});

test('a verificação detecta uma violação', async ({ page }) => {
  await page.evaluate(() =>
    document.querySelector('main')?.append(document.createElement('button')),
  );
  expect(await violacoes(page)).toContainEqual(
    expect.stringContaining('button-name'),
  );
});
