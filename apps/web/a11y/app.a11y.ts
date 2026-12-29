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

async function criarPlano(
  page: Page,
  nome: string,
  data = '2027-01-15',
): Promise<void> {
  await page.getByLabel('Nome').fill(nome);
  await page.getByLabel('Valor alvo').fill('1500,00');
  await page.getByLabel('Data alvo').fill(data);
  await botao(page, 'Criar plano').click();
}

function botao(page: Page, name: string): Locator {
  return page.getByRole('button', { name, exact: true });
}

/** Abre o dashboard e espera o fim da troca, que muda o contraste medido. */
async function comecar(page: Page): Promise<void> {
  await botao(page, 'Começar').click();
  await expect(page.locator('main')).toHaveCount(1);
  await expect
    .poll(() => page.evaluate(() => document.getAnimations().length))
    .toBe(0);
}

function titulo(page: Page, name: string): Locator {
  return page.getByRole('heading', { level: 1, name });
}

/** Reprova rolagem lateral e botões menores que o alvo de toque. */
async function conferirLayout(page: Page): Promise<void> {
  const { largura, janela } = await page.evaluate(() => ({
    largura: document.documentElement.scrollWidth,
    janela: window.innerWidth,
  }));
  expect(largura).toBeLessThanOrEqual(janela);
  for (const item of await page.getByRole('button').all()) {
    expect((await item.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
}

const TAMANHOS = [
  { nome: 'tamanho normal', width: 1280, height: 720 },
  { nome: 'tela estreita', width: 320, height: 640 },
  { nome: 'tela larga', width: 1920, height: 1080 },
];

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-10T12:00:00'));
  await page.goto('/');
  await expect(botao(page, 'Começar')).toBeVisible();
});

for (const { nome, width, height } of TAMANHOS) {
  test.describe(nome, () => {
    test.beforeEach(({ page }) => page.setViewportSize({ width, height }));

    test('tela inicial', async ({ page }) => {
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await expect(
        page.getByRole('img', { name: /R\$\s*1\.200/ }),
      ).toBeVisible();
      expect(await violacoes(page)).toEqual([]);
      await conferirLayout(page);
    });

    test('dashboard sem planos', async ({ page }) => {
      await comecar(page);
      await expect(titulo(page, 'Dashboard')).toBeVisible();
      expect(await violacoes(page)).toEqual([]);
      await conferirLayout(page);
    });

    test('novo plano', async ({ page }) => {
      await comecar(page);
      await botao(page, 'Criar meu primeiro plano').click();
      await expect(titulo(page, 'Novo plano')).toBeVisible();
      expect(await violacoes(page)).toEqual([]);
      await conferirLayout(page);
    });

    test('dashboard com planos, inclusive de nome longo', async ({ page }) => {
      await comecar(page);
      await botao(page, 'Criar meu primeiro plano').click();
      await criarPlano(page, 'IPVA');
      await botao(page, 'Novo plano').click();
      await criarPlano(page, 'x'.repeat(80), '2027-01-12');
      await expect(page.getByRole('listitem')).toHaveCount(2);
      expect(await violacoes(page)).toEqual([]);
      await conferirLayout(page);
    });
  });
}

test('o teclado percorre as telas, e o foco acompanha', async ({ page }) => {
  await page.keyboard.press('Tab');
  await expect(botao(page, 'Começar')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(titulo(page, 'Dashboard')).toBeFocused();

  await page.keyboard.press('Tab');
  await expect(botao(page, 'Criar meu primeiro plano')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Nome')).toBeFocused();

  await botao(page, 'Voltar ao dashboard').press('Enter');
  await expect(titulo(page, 'Dashboard')).toBeFocused();
});

test('criar volta ao dashboard, com o foco no título', async ({ page }) => {
  await comecar(page);
  await botao(page, 'Criar meu primeiro plano').click();
  await criarPlano(page, 'IPVA');
  await expect(titulo(page, 'Dashboard')).toBeFocused();
  await expect(page.getByRole('listitem')).toHaveCount(1);
});

test('erro de validação', async ({ page }) => {
  await comecar(page);
  await botao(page, 'Criar meu primeiro plano').click();
  await criarPlano(page, ' ');
  await expect(page.getByRole('status')).toHaveText('Informe o nome do plano.');
  expect(await violacoes(page)).toEqual([]);
});

test('recarregar abre o dashboard, com e sem planos', async ({ page }) => {
  await comecar(page);
  await page.reload();
  await expect(titulo(page, 'Dashboard')).toBeVisible();
  await botao(page, 'Criar meu primeiro plano').click();
  await criarPlano(page, 'IPVA');
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await page.reload();
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await expect(botao(page, 'Começar')).toHaveCount(0);
});

test('a verificação detecta uma violação', async ({ page }) => {
  await page.evaluate(() =>
    document.querySelector('main')?.append(document.createElement('button')),
  );
  expect(await violacoes(page)).toContainEqual(
    expect.stringContaining('button-name'),
  );
});
