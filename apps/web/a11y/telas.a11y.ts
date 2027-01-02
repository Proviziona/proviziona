import { expect, test, type Page } from '@playwright/test';

// Verificações que valem para toda tela. Uma tela ou estado novo entra em TELAS.

const botao = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });

/** Espera a tela ficar parada: só uma, sem animação em andamento. */
async function telaPronta(page: Page, titulo: string | RegExp): Promise<void> {
  await expect(page.locator('main')).toHaveCount(1);
  await expect(
    page.getByRole('heading', { level: 1, name: titulo }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.getAnimations().length))
    .toBe(0);
}

async function abrirInicial(page: Page): Promise<void> {
  await page.goto('/');
  await telaPronta(page, /Planeje hoje/);
}

async function abrirDashboard(page: Page): Promise<void> {
  await abrirInicial(page);
  await botao(page, 'Começar').click();
  await telaPronta(page, 'Dashboard');
}

async function abrirNovoPlano(page: Page): Promise<void> {
  await abrirDashboard(page);
  await botao(page, 'Criar meu primeiro plano').click();
  await telaPronta(page, 'Novo plano');
}

async function criarPlano(page: Page, nome: string): Promise<void> {
  await page.getByLabel('Nome').fill(nome);
  await page.getByLabel('Valor alvo').fill('1500,00');
  await page.getByLabel('Data alvo').fill('2027-01-15');
  await botao(page, 'Criar plano').click();
}

async function abrirErroNoNovoPlano(page: Page): Promise<void> {
  await abrirNovoPlano(page);
  await criarPlano(page, ' ');
  await expect(page.getByRole('status')).toHaveText('Informe o nome do plano.');
}

async function abrirDashboardComPlanos(page: Page): Promise<void> {
  await abrirNovoPlano(page);
  await criarPlano(page, 'IPVA');
  await telaPronta(page, 'Dashboard');
  await botao(page, 'Novo plano').click();
  await telaPronta(page, 'Novo plano');
  await criarPlano(page, 'x'.repeat(80));
  await telaPronta(page, 'Dashboard');
  await expect(page.getByRole('listitem')).toHaveCount(2);
}

async function abrirComFalhaDeLeitura(page: Page): Promise<void> {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new Error('falha de leitura simulada');
    };
  });
  await page.goto('/');
  await telaPronta(page, 'Dashboard');
  await expect(page.getByRole('alert')).toBeVisible();
}

// Cada tela e quantas paradas de Tab ela tem. A data tem uma por parte: dia,
// mês, ano e calendário.
const TELAS = [
  { nome: 'tela inicial', abrir: abrirInicial, paradas: 1 },
  { nome: 'dashboard sem planos', abrir: abrirDashboard, paradas: 1 },
  { nome: 'novo plano', abrir: abrirNovoPlano, paradas: 8 },
  { nome: 'novo plano com erro', abrir: abrirErroNoNovoPlano, paradas: 8 },
  {
    nome: 'dashboard com planos',
    abrir: abrirDashboardComPlanos,
    paradas: 1,
  },
  {
    nome: 'dashboard com falha de leitura',
    abrir: abrirComFalhaDeLeitura,
    paradas: 1,
  },
];

/** Registra o que a página tenta buscar fora do endereço do próprio app. */
function observarSaidas(page: Page, origem: string): string[] {
  const saidas: string[] = [];
  const conferir = (endereco: string) => {
    const url = new URL(endereco);
    const local = ['data:', 'blob:'].includes(url.protocol);
    if (!local && url.host !== new URL(origem).host) saidas.push(endereco);
  };
  page.context().on('request', (pedido) => conferir(pedido.url()));
  page.on('websocket', (conexao) => conferir(conexao.url()));
  return saidas;
}

/** Textos e campos cortados ou que passam da largura da janela. */
function problemasDeEncaixe(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problemas: string[] = [];
    const { scrollWidth, clientWidth } = document.documentElement;
    if (scrollWidth > clientWidth) {
      problemas.push(`rolagem lateral: ${scrollWidth} > ${clientWidth}`);
    }
    for (const item of document.querySelectorAll<HTMLElement>('main *')) {
      const estilo = getComputedStyle(item);
      const { left, right, width } = item.getBoundingClientRect();
      const nome = `${item.tagName.toLowerCase()}.${item.className}`;
      if (width > 0 && (left < -1 || right > clientWidth + 1)) {
        problemas.push(`fora da janela: ${nome}`);
      }
      const corta =
        item.tagName !== 'INPUT' &&
        (estilo.overflowX !== 'visible' || estilo.overflowY !== 'visible');
      if (
        corta &&
        (item.scrollWidth > item.clientWidth + 1 ||
          item.scrollHeight > item.clientHeight + 1)
      ) {
        problemas.push(`texto cortado: ${nome}`);
      }
    }
    return problemas;
  });
}

interface Foco {
  elemento: string;
  posicao: number;
  problemas: string[];
}

/** O elemento com foco, a posição dele no documento e o que impede de vê-lo. */
function lerFoco(page: Page): Promise<Foco | null> {
  return page.evaluate(() => {
    const item = document.activeElement;
    if (!item || item === document.body) return null;
    const estilo = getComputedStyle(item);
    const { top, bottom, left, right } = item.getBoundingClientRect();
    const problemas: string[] = [];
    const transparente = /^(transparent|rgba\(.*, 0\))$/;
    if (
      estilo.outlineStyle === 'none' ||
      parseFloat(estilo.outlineWidth) < 2 ||
      transparente.test(estilo.outlineColor)
    ) {
      problemas.push('sem contorno de foco');
    }
    if (
      top < -1 ||
      left < -1 ||
      bottom > window.innerHeight + 1 ||
      right > window.innerWidth + 1
    ) {
      problemas.push('fora da área visível');
    }
    const noCentro = document.elementFromPoint(
      (left + right) / 2,
      (top + bottom) / 2,
    );
    if (!item.contains(noCentro)) {
      problemas.push('coberto por outro elemento');
    }
    return {
      elemento:
        item.getAttribute('name') ?? item.textContent?.trim() ?? item.tagName,
      posicao: [...document.querySelectorAll('*')].indexOf(item),
      problemas,
    };
  });
}

/** Percorre a tela com Tab, do começo do documento, e confere cada parada. */
async function conferirFoco(page: Page, paradas: number): Promise<void> {
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.scrollTo(0, 0);
    // Faz o próximo Tab partir do começo do documento.
    document.body.tabIndex = -1;
    document.body.focus();
    document.body.removeAttribute('tabindex');
  });
  const vistos: Foco[] = [];
  for (let parada = 0; parada < paradas; parada++) {
    await page.keyboard.press('Tab');
    const foco = await lerFoco(page);
    expect(foco, `a parada ${parada + 1} deve ter foco`).not.toBeNull();
    vistos.push(foco!);
  }
  expect(vistos.filter(({ problemas }) => problemas.length)).toEqual([]);
  const posicoes = vistos.map(({ posicao }) => posicao);
  expect(posicoes, 'o foco segue a ordem da tela').toEqual(
    [...posicoes].sort((a, b) => a - b),
  );
  const alcancados = new Set(posicoes).size;
  const interativos = await page
    .locator('main')
    .locator('a[href], button, input, select, textarea')
    .count();
  expect(alcancados, 'o Tab alcança todos os controles').toBe(interativos);
}

/** Em alto contraste, controles sem borda e colunas do gráfico sem cor. */
function problemasDeAltoContraste(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const fundo = getComputedStyle(document.body).backgroundColor;
    const tela = document.createElement('div');
    tela.style.backgroundColor = 'Canvas';
    document.body.append(tela);
    const canvas = getComputedStyle(tela).backgroundColor;
    tela.remove();
    const invisivel = (cor: string) =>
      [canvas, fundo, 'transparent', 'rgba(0, 0, 0, 0)'].includes(cor);

    const problemas: string[] = [];
    for (const item of document.querySelectorAll('button, input')) {
      const { borderTopStyle, borderTopWidth, borderTopColor } =
        getComputedStyle(item);
      if (
        borderTopStyle === 'none' ||
        parseFloat(borderTopWidth) < 1 ||
        invisivel(borderTopColor)
      ) {
        problemas.push(`sem borda: ${item.textContent?.trim()}`);
      }
    }
    for (const item of document.querySelectorAll('[role="img"] > *')) {
      if (invisivel(getComputedStyle(item).backgroundColor)) {
        problemas.push('parte da ilustração invisível');
      }
    }
    return problemas;
  });
}

const ESPACAMENTO = `* {
  line-height: 1.5 !important;
  letter-spacing: 0.12em !important;
  word-spacing: 0.16em !important;
}
p { margin-bottom: 2em !important; }`;

test.beforeEach(({ page }) =>
  page.clock.setFixedTime(new Date('2027-01-10T12:00:00')),
);

for (const { nome, abrir, paradas } of TELAS) {
  test.describe(nome, () => {
    test('não busca nada fora do app', async ({ page, baseURL }) => {
      const saidas = observarSaidas(page, baseURL!);
      await abrir(page);
      await page.waitForLoadState('networkidle');
      expect(saidas).toEqual([]);
    });

    // 1280x1024 com zoom de 400%, e 1280x720 com zoom de 200%.
    for (const { zoom, width, height } of [
      { zoom: '400%', width: 320, height: 256 },
      { zoom: '200%', width: 640, height: 360 },
    ]) {
      test(`com zoom de ${zoom}, tudo cabe e o foco aparece`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height });
        await abrir(page);
        expect(await problemasDeEncaixe(page)).toEqual([]);
        await conferirFoco(page, paradas);
      });
    }

    test('com o texto em 200%, tudo cabe', async ({ page }) => {
      await page.setViewportSize({ width: 640, height: 720 });
      await abrir(page);
      await page.addStyleTag({ content: 'html { font-size: 200%; }' });
      expect(await problemasDeEncaixe(page)).toEqual([]);
    });

    test('com o texto mais espaçado, tudo cabe', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await abrir(page);
      await page.addStyleTag({ content: ESPACAMENTO });
      expect(await problemasDeEncaixe(page)).toEqual([]);
    });

    test('em alto contraste, os controles e o foco aparecem', async ({
      page,
    }) => {
      await page.emulateMedia({ forcedColors: 'active' });
      await abrir(page);
      expect(await problemasDeAltoContraste(page)).toEqual([]);
      await conferirFoco(page, paradas);
    });
  });
}

// Cada verificação precisa falhar quando o problema existe.
test.describe('as verificações detectam', () => {
  test('uma busca fora do app', async ({ page, baseURL }) => {
    const saidas = observarSaidas(page, baseURL!);
    await abrirInicial(page);
    await page.evaluate(async () => {
      new WebSocket('wss://fora.example/canal');
      await fetch('https://fora.example/dados').catch(() => undefined);
    });
    await expect
      .poll(() => [...saidas].sort())
      .toEqual(['https://fora.example/dados', 'wss://fora.example/canal']);
  });

  test('conteúdo largo demais e texto cortado', async ({ page }) => {
    await abrirInicial(page);
    await page.addStyleTag({
      content: `.inicial-botao { width: 3000px; }
        .inicial-texto { height: 10px; overflow: hidden; }`,
    });
    const problemas = (await problemasDeEncaixe(page)).join('\n');
    expect(problemas).toContain('rolagem lateral');
    expect(problemas).toContain('fora da janela: button');
    expect(problemas).toContain('texto cortado: p.inicial-texto');
  });

  test('foco sem contorno e foco coberto', async ({ page }) => {
    await abrirInicial(page);
    await page.addStyleTag({
      content: `button:focus-visible { outline: none; }
        body::after { content: ''; position: fixed; inset: 0; }`,
    });
    await page.keyboard.press('Tab');
    expect((await lerFoco(page))?.problemas).toEqual([
      'sem contorno de foco',
      'coberto por outro elemento',
    ]);
  });

  test('controle sem borda e gráfico invisível em alto contraste', async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await abrirInicial(page);
    await page.addStyleTag({
      content: `.botao { border: 0; }
        .inicial-grafico span { background: Canvas !important; }`,
    });
    const problemas = await problemasDeAltoContraste(page);
    expect(problemas).toContain('sem borda: Começar');
    expect(problemas).toContain('parte da ilustração invisível');
  });
});
