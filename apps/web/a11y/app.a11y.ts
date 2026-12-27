import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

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

function botaoInicial(page: Page): Locator {
  return page.getByRole('button', { name: 'Criar meu primeiro plano' });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(botaoInicial(page)).toBeVisible();
});

test.describe('tela inicial', () => {
  for (const { nome, width, height } of [
    { nome: 'tamanho normal', width: 1280, height: 720 },
    { nome: 'tela estreita', width: 320, height: 640 },
    { nome: 'tela larga', width: 1920, height: 1080 },
  ]) {
    test(nome, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await expect(
        page.getByRole('img', { name: /R\$\s*1\.200/ }),
      ).toBeVisible();
      expect(await violacoes(page)).toEqual([]);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      const alvo = await botaoInicial(page).boundingBox();
      expect(alvo?.height).toBeGreaterThanOrEqual(44);
    });
  }

  test('o teclado leva ao campo Nome', async ({ page }) => {
    await page.keyboard.press('Tab');
    await expect(botaoInicial(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Nome')).toBeFocused();
  });
});

test.describe('cadastro e lista', () => {
  test.beforeEach(async ({ page }) => {
    await botaoInicial(page).click();
    await expect(
      page.getByText('Você ainda não criou nenhum provisionamento.'),
    ).toBeVisible();
    // Durante a troca de tela, a opacidade altera o contraste medido pelo axe.
    await expect(page.locator('main')).toHaveCount(1);
    await expect
      .poll(() => page.evaluate(() => document.getAnimations().length))
      .toBe(0);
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

  test('recarregar depois de cadastrar abre direto na lista', async ({
    page,
  }) => {
    await criarProvisionamento(page, 'IPVA');
    await expect(page.getByRole('listitem')).toHaveCount(1);
    await page.reload();
    await expect(page.getByRole('listitem')).toHaveCount(1);
    await expect(botaoInicial(page)).toHaveCount(0);
    expect(await violacoes(page)).toEqual([]);
  });
});
