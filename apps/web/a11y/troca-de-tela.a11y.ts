import { expect, test, type Page } from '@playwright/test';

// Os testes não dependem de tempo real. Toda animação é pausada assim que surge
// e só avança por `avancarPara`; os temporizadores do app usam o relógio do
// Playwright, parado antes do toque.
declare global {
  interface Window {
    animacoes: Set<Animation>;
    pausarAnimacoes: boolean;
  }
}

const BOTAO = 'Começar';
const HORA = new Date('2026-12-27T12:00:00Z').getTime();
const DURACAO = 280;
const DISTANCIA = 64;

const telas = (page: Page) => page.locator('main');
const telaInicial = (page: Page) => telas(page).filter({ hasText: BOTAO });
const dashboard = (page: Page) =>
  telas(page).filter({ hasText: 'Nenhum plano ainda' });
const titulo = (page: Page) => page.locator('h1', { hasText: 'Dashboard' });
const botao = (page: Page) => page.locator('button', { hasText: BOTAO });

test.beforeEach(async ({ page }) => {
  // Registrado antes do relógio, para usar o requestAnimationFrame real.
  await page.addInitScript(() => {
    window.animacoes = new Set();
    window.pausarAnimacoes = true;
    const quadro = window.requestAnimationFrame.bind(window);
    const observar = () => {
      for (const animacao of document.getAnimations()) {
        window.animacoes.add(animacao);
        if (window.pausarAnimacoes) animacao.pause();
      }
      quadro(observar);
    };
    observar();
  });
  await page.clock.install({ time: HORA });
  await page.goto('/');
  await expect(botao(page)).toBeVisible();
});

const pararRelogio = (page: Page) => page.clock.pauseAt(HORA + 3_600_000);

/** Deixa o app processar alguns quadros, bem menos que a duração da troca. */
const passarQuadros = (page: Page) => page.clock.runFor(50);

/** Depois do toque, confirma que a troca está em andamento e parada. */
async function congelarTroca(page: Page): Promise<void> {
  await passarQuadros(page);
  await expect
    .poll(() => page.evaluate(() => window.animacoes.size), {
      message: 'a troca de tela deve ter animação',
      timeout: 2_000,
    })
    .toBeGreaterThan(0);
  await expect(telaInicial(page)).toHaveCount(1);
  await expect(dashboard(page)).toHaveCount(1);
}

async function tocarECongelar(page: Page): Promise<void> {
  await pararRelogio(page);
  await botao(page).click();
  await congelarTroca(page);
}

async function terminarTroca(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.pausarAnimacoes = false;
    for (const animacao of document.getAnimations()) animacao.finish();
  });
  await page.clock.runFor(1_000);
  await expect(telas(page)).toHaveCount(1);
}

interface Medida {
  x: number;
  opacidade: number;
}

/** Leva as animações ao instante dado e mede as telas no mesmo quadro. */
async function avancarPara(
  page: Page,
  instante: number,
): Promise<{ inicial: Medida; dashboard: Medida }> {
  return page.evaluate((tempo) => {
    for (const animacao of document.getAnimations()) {
      animacao.pause();
      animacao.currentTime = tempo;
    }
    const medir = (seletor: string) => {
      const elemento = document.querySelector(seletor)!;
      let opacidade = 1;
      for (let no: Element | null = elemento; no; no = no.parentElement) {
        opacidade *= Number(getComputedStyle(no).opacity);
      }
      return { x: elemento.getBoundingClientRect().x, opacidade };
    };
    return { inicial: medir('main.inicial'), dashboard: medir('main.tela') };
  }, instante);
}

const posicaoX = async (page: Page, seletor: string) =>
  page
    .locator(seletor)
    .evaluate((elemento) => elemento.getBoundingClientRect().x);

/** Títulos e botões que um leitor de tela encontra, segundo o navegador. */
async function acessiveis(page: Page, papel: string): Promise<string[]> {
  const sessao = await page.context().newCDPSession(page);
  const { nodes } = await sessao.send('Accessibility.getFullAXTree');
  await sessao.detach();
  return nodes
    .filter((no) => !no.ignored && no.role?.value === papel)
    .map((no) => String(no.name?.value));
}

async function semRolagemLateral(page: Page): Promise<void> {
  const { excesso, scrollX } = await page.evaluate(() => {
    const { documentElement: html, body } = document;
    const cortada = [html, body].some((elemento) =>
      ['hidden', 'clip'].includes(getComputedStyle(elemento).overflowX),
    );
    return {
      excesso: cortada ? 0 : html.scrollWidth - html.clientWidth,
      scrollX: window.scrollX,
    };
  });
  expect({ excesso, scrollX }).toEqual({ excesso: 0, scrollX: 0 });
}

test('a tela inicial sai pela esquerda e o dashboard entra pela direita', async ({
  page,
}) => {
  const inicialParada = await posicaoX(page, 'main');
  await tocarECongelar(page);

  const comeco = await avancarPara(page, 0);
  const meio = await avancarPara(page, 100);
  const opacidadePronta = await avancarPara(page, 200);
  const fim = await avancarPara(page, DURACAO - 1);
  await terminarTroca(page);
  const dashboardParado = await posicaoX(page, 'main.tela');

  expect(comeco.inicial.x).toBeCloseTo(inicialParada, 0);
  expect(comeco.inicial.opacidade).toBe(1);
  expect(comeco.dashboard.x).toBeCloseTo(dashboardParado + DISTANCIA, 0);
  expect(comeco.dashboard.opacidade).toBe(0);

  for (const [medida, de, ate] of [
    [meio.inicial, inicialParada - DISTANCIA, inicialParada],
    [meio.dashboard, dashboardParado, dashboardParado + DISTANCIA],
  ] as const) {
    expect(medida.x).toBeGreaterThan(de);
    expect(medida.x).toBeLessThan(ate);
    expect(medida.opacidade).toBeGreaterThan(0);
    expect(medida.opacidade).toBeLessThan(1);
  }

  expect(opacidadePronta.inicial.opacidade).toBe(0);
  expect(opacidadePronta.dashboard.opacidade).toBe(1);

  expect(fim.inicial.x).toBeCloseTo(inicialParada - DISTANCIA, 0);
  expect(fim.dashboard.x).toBeCloseTo(dashboardParado, 0);
});

test('no fim da troca só resta o dashboard', async ({ page }) => {
  await tocarECongelar(page);
  await terminarTroca(page);

  await expect(dashboard(page)).toHaveCount(1);
  await expect(botao(page)).toHaveCount(0);
  await expect(titulo(page)).toBeFocused();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('o foco vai para o título logo no toque', async ({ page }) => {
  await pararRelogio(page);
  await botao(page).click();

  // O relógio continua parado: nenhum quadro nem temporizador do app rodou.
  await expect(titulo(page)).toBeFocused();
});

test('a tela que sai não recebe foco nem é lida', async ({ page }) => {
  await tocarECongelar(page);

  expect(await acessiveis(page, 'heading')).toEqual([
    'Dashboard',
    'Nenhum plano ainda',
  ]);
  expect(await acessiveis(page, 'button')).not.toContain(BOTAO);

  await expect(titulo(page)).toBeFocused();
  const focados: (string | undefined)[] = [];
  for (const tecla of [
    ...Array<string>(3).fill('Shift+Tab'),
    ...Array<string>(12).fill('Tab'),
  ]) {
    await page.keyboard.press(tecla);
    focados.push(
      await page.evaluate(() => document.activeElement?.textContent?.trim()),
    );
  }
  expect(focados).toContain('Criar meu primeiro plano');
  expect(focados).not.toContain(BOTAO);
});

for (const { width, height } of [
  { width: 320, height: 640 },
  { width: 1280, height: 720 },
]) {
  test(`não há rolagem lateral durante a troca em ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await tocarECongelar(page);

    for (const instante of [0, 100, DURACAO - 1]) {
      await avancarPara(page, instante);
      await semRolagemLateral(page);
    }
    await terminarTroca(page);
    await semRolagemLateral(page);
  });
}

const rolagem = (page: Page) => page.evaluate(() => window.scrollY);

async function rolarAteOFim(page: Page): Promise<void> {
  await page.evaluate(() =>
    window.scrollTo(0, document.documentElement.scrollHeight),
  );
  expect(await rolagem(page)).toBeGreaterThan(0);
}

/** Quanto do título fica fora da área visível, na vertical. */
const tituloEscondido = (page: Page) =>
  titulo(page).evaluate((campo) => {
    const { top, bottom } = campo.getBoundingClientRect();
    return Math.max(0, -top, bottom - window.innerHeight);
  });

// Celular deitado e 1280x720 com zoom de 200%.
for (const { width, height } of [
  { width: 640, height: 240 },
  { width: 640, height: 360 },
]) {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    test(`em ${width}x${height} o título focado fica visível (${reducedMotion})`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion });
      await page.setViewportSize({ width, height });
      await rolarAteOFim(page);
      await pararRelogio(page);
      await botao(page).click();

      await expect(titulo(page)).toBeFocused();
      expect(await tituloEscondido(page)).toBe(0);

      await passarQuadros(page);
      await terminarTroca(page);
      await expect(titulo(page)).toBeFocused();
      expect(await tituloEscondido(page)).toBe(0);
    });
  }
}

for (const { width, height } of [
  { width: 390, height: 844 },
  { width: 1280, height: 720 },
]) {
  test(`em ${width}x${height} o dashboard abre no topo, com o título visível`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await tocarECongelar(page);
    expect(await rolagem(page)).toBe(0);
    expect(await tituloEscondido(page)).toBe(0);

    await terminarTroca(page);
    expect(await rolagem(page)).toBe(0);
  });
}

test('com a tela inicial rolada até o fim, o dashboard abre no topo', async ({
  page,
}) => {
  // A tela inicial não cabe nesta altura, mas o título cabe.
  await page.setViewportSize({ width: 390, height: 600 });
  await rolarAteOFim(page);
  await tocarECongelar(page);
  expect(await rolagem(page)).toBe(0);
  expect(await tituloEscondido(page)).toBe(0);

  await terminarTroca(page);
  expect(await rolagem(page)).toBe(0);
});

for (const { width, height } of [
  { width: 320, height: 480 },
  { width: 640, height: 240 },
]) {
  test(`a rolagem não salta no fim da troca em ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await tocarECongelar(page);
    const medir = () =>
      titulo(page).evaluate((campo) => ({
        scrollY: window.scrollY,
        titulo: Math.round(campo.getBoundingClientRect().y),
      }));

    await avancarPara(page, DURACAO - 1);
    const antes = await medir();
    await terminarTroca(page);

    expect(await medir()).toEqual(antes);
  });
}

test('com movimento reduzido a troca é imediata', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await pararRelogio(page);
  await botao(page).click();
  await passarQuadros(page);

  await expect(telas(page)).toHaveCount(1);
  await expect(dashboard(page)).toHaveCount(1);
  await expect(titulo(page)).toBeFocused();
  expect(await page.evaluate(() => window.animacoes.size)).toBe(0);
});

test('só a saída da tela inicial é animada', async ({ page }) => {
  const animacoes = () => page.evaluate(() => window.animacoes.size);
  await page.clock.runFor(1_000);
  expect(await animacoes()).toBe(0);

  await page.evaluate(() => {
    window.pausarAnimacoes = false;
  });
  await botao(page).click();
  await expect(telas(page)).toHaveCount(1);
  await page.evaluate(() => window.animacoes.clear());

  await page.getByRole('button', { name: 'Criar meu primeiro plano' }).click();
  await page.locator('input[name="nome"]').fill('IPVA');
  await page.locator('input[name="valor"]').fill('1500,00');
  await page.locator('input[name="dataAlvo"]').fill('2027-01-15');
  await page.getByRole('button', { name: 'Criar plano' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await page.getByRole('button', { name: 'Novo plano' }).click();
  await page.getByRole('button', { name: 'Voltar ao dashboard' }).click();
  await expect(titulo(page)).toBeFocused();
  await page.clock.runFor(1_000);
  expect(await animacoes()).toBe(0);

  await page.reload();
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await page.clock.runFor(1_000);
  await expect(telas(page)).toHaveCount(1);
  expect(await animacoes()).toBe(0);
});

test('toques repetidos no botão não duplicam nada', async ({ page }) => {
  const erros: Error[] = [];
  page.on('pageerror', (erro) => erros.push(erro));
  await pararRelogio(page);
  const { x, y, width, height } = (await botao(page).boundingBox())!;

  await botao(page).dblclick();
  await passarQuadros(page);
  await page.mouse.click(x + width / 2, y + height / 2);
  await terminarTroca(page);

  await expect(dashboard(page)).toHaveCount(1);
  await expect(page.locator('h1')).toHaveCount(1);
  expect(erros).toEqual([]);
});

test('o novo plano e a volta abrem no topo, mesmo com a tela rolada', async ({
  page,
}) => {
  await page.evaluate(() => {
    window.pausarAnimacoes = false;
  });
  await page.setViewportSize({ width: 640, height: 300 });
  await botao(page).click();
  await expect(telas(page)).toHaveCount(1);
  await rolarAteOFim(page);

  await page.getByRole('button', { name: 'Criar meu primeiro plano' }).click();
  const nome = page.locator('input[name="nome"]');
  await expect(nome).toBeFocused();
  await expect(nome).toBeInViewport({ ratio: 1 });
  expect(await rolagem(page)).toBe(0);

  await rolarAteOFim(page);
  await page.getByRole('button', { name: 'Voltar ao dashboard' }).click();

  await expect(titulo(page)).toBeFocused();
  expect(await rolagem(page)).toBe(0);
});

test('com zoom de 400%, o novo plano mostra o campo Nome inteiro', async ({
  page,
}) => {
  await page.evaluate(() => {
    window.pausarAnimacoes = false;
  });
  await page.setViewportSize({ width: 320, height: 180 });
  await botao(page).click();
  await expect(telas(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Criar meu primeiro plano' }).click();

  const nome = page.locator('input[name="nome"]');
  await expect(nome).toBeFocused();
  await expect(nome).toBeInViewport({ ratio: 1 });
});
