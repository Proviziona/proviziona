import { expect, test, type Page } from '@playwright/test';

const AVISO =
  'Valor alvo: o texto colado não é um valor válido. Exemplo: 1.500,00.';

// Passa do maior inteiro seguro mesmo sem o último dígito.
const GRANDE_DEMAIS = '98765432109876543';

const campo = (page: Page) => page.getByLabel('Valor alvo');

// O app volta ao dashboard quando o plano é gravado.
const tituloDoDashboard = (page: Page) =>
  page.getByRole('heading', { level: 1, name: 'Dashboard' });

async function colar(page: Page, texto: string): Promise<void> {
  await page.evaluate((valor) => navigator.clipboard.writeText(valor), texto);
  await campo(page).press('ControlOrMeta+V');
}

async function posicionarCursor(page: Page, posicao: number): Promise<void> {
  await campo(page).evaluate(
    (input: HTMLInputElement, p) => input.setSelectionRange(p, p),
    posicao,
  );
}

/** Mostra o valor com `|` na posição do cursor. */
async function valorComCursor(page: Page): Promise<string> {
  return campo(page).evaluate((input: HTMLInputElement) => {
    const { value, selectionStart, selectionEnd } = input;
    if (selectionStart === null || selectionStart !== selectionEnd) {
      return `${value} (sem cursor único)`;
    }
    return `${value.slice(0, selectionStart)}|${value.slice(selectionStart)}`;
  });
}

/** Registra cada texto escrito na área de mensagens; '' é uma limpeza. */
async function observarMensagem(page: Page): Promise<() => Promise<string[]>> {
  const textos = await page.getByRole('status').evaluateHandle((status) => {
    const registrados: string[] = [];
    new MutationObserver((mudancas) => {
      for (const { type, target, addedNodes } of mudancas) {
        const no = type === 'characterData' ? target : addedNodes[0];
        registrados.push(no?.textContent ?? '');
      }
    }).observe(status, { childList: true, characterData: true, subtree: true });
    return registrados;
  });
  return () => textos.jsonValue();
}

/** Arrasta com o mouse um texto selecionado na página até o campo. */
async function arrastar(page: Page, texto: string): Promise<void> {
  await page.evaluate((conteudo) => {
    const origem = document.createElement('span');
    origem.id = 'origem-do-arraste';
    origem.textContent = conteudo;
    document.body.prepend(origem);
    getSelection()?.selectAllChildren(origem);
  }, texto);
  await page.locator('#origem-do-arraste').dragTo(campo(page));
}

/** Abre uma composição, como a de alguns teclados. O texto vazio a cancela. */
async function iniciarComposicao(
  page: Page,
): Promise<(texto: string) => Promise<void>> {
  const cdp = await page.context().newCDPSession(page);
  return async (text) => {
    await cdp.send('Input.imeSetComposition', {
      text,
      selectionStart: text.length,
      selectionEnd: text.length,
    });
  };
}

async function preencherNomeEData(page: Page): Promise<void> {
  await page.getByLabel('Nome').fill('IPVA');
  await page.getByLabel('Data alvo').fill('2027-01-15');
  await campo(page).focus();
}

async function selecionar(
  page: Page,
  inicio: number,
  fim: number,
): Promise<void> {
  await campo(page).evaluate(
    (input: HTMLInputElement, [i, f]) => input.setSelectionRange(i, f),
    [inicio, fim] as const,
  );
}

async function clicarEmCriar(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Criar plano' }).click();
}

/** Indica se o navegador barrou o envio e avisou que falta o valor. */
async function observarBloqueio(page: Page): Promise<() => Promise<boolean>> {
  const estado = await campo(page).evaluateHandle((input: HTMLInputElement) => {
    const registro = { bloqueado: false };
    input.addEventListener('invalid', () => (registro.bloqueado = true));
    return registro;
  });
  return () => estado.evaluate(({ bloqueado }) => bloqueado);
}

const centavos = (texto = '') => Number(texto.replace(/\D/g, ''));

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Começar' }).click();
  await page.getByRole('button', { name: 'Criar meu primeiro plano' }).click();
  // Durante a troca de tela, o navegador não inicia o arraste de um texto.
  await expect(page.locator('main')).toHaveCount(1);
  await expect
    .poll(() => page.evaluate(() => document.getAnimations().length))
    .toBe(0);
  await campo(page).focus();
});

test('abre o teclado numérico', async ({ page }) => {
  await expect(campo(page)).toHaveAttribute('inputmode', 'numeric');
});

test('digitar faz os centavos entrarem pela direita', async ({ page }) => {
  const mostrados: string[] = [];
  for (const digito of '150000') {
    await page.keyboard.press(digito);
    mostrados.push(await valorComCursor(page));
  }

  expect(mostrados).toEqual([
    '0,01|',
    '0,15|',
    '1,50|',
    '15,00|',
    '150,00|',
    '1.500,00|',
  ]);
});

test('letras e sinais digitados não entram', async ({ page }) => {
  await page.keyboard.type('a-b');
  await expect(campo(page)).toHaveValue('');

  await page.keyboard.type('1x5,.0e');
  await expect(campo(page)).toHaveValue('1,50');
});

for (const [texto, mostrado] of [
  ['1500', '1.500,00'],
  ['1500,00', '1.500,00'],
  ['1.500,00', '1.500,00'],
  ['R$ 1.500,00', '1.500,00'],
  ['R$\u00a01.500,00', '1.500,00'],
  ['10.50', '10,50'],
  ['90.071.992.547.409,91', '90.071.992.547.409,91'],
] as const) {
  test(`colar ${JSON.stringify(texto)} mostra ${mostrado}`, async ({
    page,
  }) => {
    await colar(page, texto);
    await expect(campo(page)).toHaveValue(mostrado);
  });
}

for (const texto of ['abc', 'abc 12', '-5', '1.50.0', '90071992547409,92']) {
  test(`colar ${texto} não altera o campo`, async ({ page }) => {
    await colar(page, texto);
    await expect(campo(page)).toHaveValue('');

    await page.keyboard.type('150000');
    await colar(page, texto);
    await expect(campo(page)).toHaveValue('1.500,00');
  });
}

test('digitar e apagar no meio mantém o cursor no lugar', async ({ page }) => {
  await page.keyboard.type('123456');
  await posicionarCursor(page, 3);
  expect(await valorComCursor(page)).toBe('1.2|34,56');

  await page.keyboard.press('9');
  expect(await valorComCursor(page)).toBe('12.9|34,56');

  await page.keyboard.press('Backspace');
  expect(await valorComCursor(page)).toBe('1.2|34,56');

  await page.keyboard.press('Delete');
  expect(await valorComCursor(page)).toBe('12|4,56');
});

test('letra digitada no meio não move o cursor', async ({ page }) => {
  await page.keyboard.type('123456');
  await posicionarCursor(page, 3);

  await page.keyboard.press('a');

  expect(await valorComCursor(page)).toBe('1.2|34,56');
});

test('apagar tudo deixa o campo vazio', async ({ page }) => {
  await page.keyboard.type('150');
  await page.keyboard.press('Backspace');
  await expect(campo(page)).toHaveValue('0,15');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await expect(campo(page)).toHaveValue('');

  await page.keyboard.type('150000');
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Backspace');
  await expect(campo(page)).toHaveValue('');
});

test('colar substitui o valor inteiro e leva o cursor ao fim', async ({
  page,
}) => {
  await page.keyboard.type('123456');
  await posicionarCursor(page, 3);

  await colar(page, '1500');

  expect(await valorComCursor(page)).toBe('1.500,00|');
});

// Digitar de novo o dígito apagado confirma que o cursor ficou no lugar dele.
for (const { tecla, onde, posicao, apagado, resultado } of [
  {
    tecla: 'Backspace',
    onde: 'depois do ponto',
    posicao: 3,
    apagado: '2',
    resultado: '1.345,67',
  },
  {
    tecla: 'Backspace',
    onde: 'depois da vírgula',
    posicao: 7,
    apagado: '5',
    resultado: '1.234,67',
  },
  {
    tecla: 'Delete',
    onde: 'antes do ponto',
    posicao: 2,
    apagado: '3',
    resultado: '1.245,67',
  },
  {
    tecla: 'Delete',
    onde: 'antes da vírgula',
    posicao: 6,
    apagado: '6',
    resultado: '1.234,57',
  },
]) {
  test(`${tecla} ${onde} apaga o dígito vizinho`, async ({ page }) => {
    await page.keyboard.type('1234567');
    await expect(campo(page)).toHaveValue('12.345,67');
    await posicionarCursor(page, posicao);

    await page.keyboard.press(tecla);
    await expect(campo(page)).toHaveValue(resultado);

    await page.keyboard.press(apagado);
    await expect(campo(page)).toHaveValue('12.345,67');
  });
}

test('digitar zero mostra 0,00 e apagá-lo esvazia o campo', async ({
  page,
}) => {
  await page.keyboard.press('0');
  expect(await valorComCursor(page)).toBe('0,00|');

  await page.keyboard.press('Backspace');
  await expect(campo(page)).toHaveValue('');

  await page.keyboard.type('05');
  await expect(campo(page)).toHaveValue('0,05');
});

test('apagar o último dígito diferente de zero esvazia o campo', async ({
  page,
}) => {
  await page.keyboard.type('100');
  await expect(campo(page)).toHaveValue('1,00');
  await posicionarCursor(page, 1);

  await page.keyboard.press('Backspace');

  await expect(campo(page)).toHaveValue('');
});

test('dígito que passa do inteiro seguro é ignorado', async ({ page }) => {
  await page.keyboard.type('900719925474099');
  await page.keyboard.press('2');
  await expect(campo(page)).toHaveValue('9.007.199.254.740,99');

  await page.keyboard.press('1');
  await page.keyboard.press('0');
  await expect(campo(page)).toHaveValue('90.071.992.547.409,91');
});

test('o provisionamento criado tem o valor mostrado', async ({ page }) => {
  await page.keyboard.type('123456');
  await expect(campo(page)).toHaveValue('1.234,56');
  await page.getByLabel('Nome').fill('IPVA');
  await page.getByLabel('Data alvo').fill('2027-01-15');
  await page.getByRole('button', { name: 'Criar plano' }).click();

  await expect(page.getByRole('listitem')).toContainText(/R\$\s1\.234,56/);
});

for (const texto of ['abc', '2.50.0']) {
  test(`colar ${texto} avisa e mantém o campo e o foco`, async ({ page }) => {
    await colar(page, texto);
    await expect(page.getByRole('status')).toHaveText(AVISO);
    await expect(campo(page)).toHaveValue('');
    await expect(campo(page)).toBeFocused();
  });

  test(`colar ${texto} sobre um valor avisa e mantém o campo e o foco`, async ({
    page,
  }) => {
    await page.keyboard.type('150000');
    await page.keyboard.press('ControlOrMeta+A');
    await colar(page, texto);
    await expect(page.getByRole('status')).toHaveText(AVISO);
    await expect(campo(page)).toHaveValue('1.500,00');
    await expect(campo(page)).toBeFocused();
  });
}

test('nova colagem recusada limpa e reescreve o aviso', async ({ page }) => {
  await colar(page, 'abc');
  await expect(page.getByRole('status')).toHaveText(AVISO);

  const textos = await observarMensagem(page);
  await colar(page, 'abc');

  await expect.poll(textos).toEqual(['', AVISO]);
});

for (const { edicao, editar, resultado } of [
  {
    edicao: 'digitar um número',
    editar: (page: Page) => page.keyboard.press('1'),
    resultado: '15.000,01',
  },
  {
    edicao: 'apagar',
    editar: (page: Page) => page.keyboard.press('Backspace'),
    resultado: '150,00',
  },
  {
    edicao: 'colar um valor válido',
    editar: (page: Page) => colar(page, '20'),
    resultado: '20,00',
  },
]) {
  test(`o aviso some ao ${edicao}`, async ({ page }) => {
    await page.keyboard.type('150000');
    await colar(page, 'abc');
    await expect(page.getByRole('status')).toHaveText(AVISO);

    await editar(page);

    await expect(campo(page)).toHaveValue(resultado);
    await expect(page.getByRole('status')).toHaveText('');
  });
}

test('o aviso continua depois de uma letra, que não é aceita', async ({
  page,
}) => {
  await colar(page, 'abc');
  await expect(page.getByRole('status')).toHaveText(AVISO);

  await page.keyboard.press('a');

  await expect(campo(page)).toHaveValue('');
  await expect(page.getByRole('status')).toHaveText(AVISO);
});

test('o aviso some no envio', async ({ page }) => {
  await page.getByLabel('Nome').fill('IPVA');
  await page.getByLabel('Data alvo').fill('2027-01-15');
  await campo(page).focus();
  await page.keyboard.type('150000');
  await colar(page, 'abc');
  await expect(page.getByRole('status')).toHaveText(AVISO);

  const textos = await observarMensagem(page);
  await page.getByRole('button', { name: 'Criar plano' }).click();

  await expect(tituloDoDashboard(page)).toBeVisible();
  expect(await textos()).toEqual(['']);
});

for (const inicial of ['', '20,00']) {
  const onde = inicial ? `sobre ${inicial}` : 'no campo vazio';

  test(`arrastar 1500 ${onde} mostra 1.500,00`, async ({ page }) => {
    await page.keyboard.type(inicial);
    await arrastar(page, '1500');
    await expect(campo(page)).toHaveValue('1.500,00');
    await expect(page.getByRole('status')).toHaveText('');
  });

  test(`arrastar 2.50.0 ${onde} avisa e não altera`, async ({ page }) => {
    await page.keyboard.type(inicial);
    await arrastar(page, '2.50.0');
    await expect(page.getByRole('status')).toHaveText(AVISO);
    await expect(campo(page)).toHaveValue(inicial);
  });

  test(`inserir 1500 de uma vez ${onde} mostra 1.500,00`, async ({ page }) => {
    await page.keyboard.type(inicial);
    await page.keyboard.insertText('1500');
    expect(await valorComCursor(page)).toBe('1.500,00|');
    await expect(campo(page)).toBeFocused();
  });

  test(`inserir abc de uma vez ${onde} avisa e não altera`, async ({
    page,
  }) => {
    await page.keyboard.type(inicial);
    await page.keyboard.insertText('abc');
    await expect(page.getByRole('status')).toHaveText(AVISO);
    await expect(campo(page)).toHaveValue(inicial);
    await expect(campo(page)).toBeFocused();
  });
}

for (const { trecho, fim } of [
  { trecho: 'todo o valor', fim: 8 },
  { trecho: 'parte do valor', fim: 3 },
]) {
  test(`letra digitada sobre ${trecho} não altera o campo`, async ({
    page,
  }) => {
    await page.keyboard.type('150000');
    await campo(page).evaluate(
      (input: HTMLInputElement, f) => input.setSelectionRange(0, f),
      fim,
    );

    await page.keyboard.press('a');

    await expect(campo(page)).toHaveValue('1.500,00');
    await expect(page.getByRole('status')).toHaveText('');
    await expect(campo(page)).toBeFocused();
  });
}

for (const { envio, enviar } of [
  { envio: 'Enter', enviar: (page: Page) => page.keyboard.press('Enter') },
  {
    envio: 'requestSubmit()',
    enviar: (page: Page) =>
      page
        .locator('#form-provisionamento')
        .evaluate((form: HTMLFormElement) => form.requestSubmit()),
  },
]) {
  for (const { onde, inicial, selecionar, composto, mostrado, gravado } of [
    {
      onde: 'no campo vazio',
      inicial: '',
      selecionar: false,
      composto: '15',
      mostrado: '15',
      gravado: /R\$\s0,15$/,
    },
    {
      onde: 'depois de um valor',
      inicial: '150000',
      selecionar: false,
      composto: '7',
      mostrado: '1.500,007',
      gravado: /R\$\s15\.000,07$/,
    },
    {
      onde: 'sobre um valor selecionado',
      inicial: '150000',
      selecionar: true,
      composto: '2500',
      mostrado: '2500',
      gravado: /R\$\s25,00$/,
    },
  ]) {
    test(`${envio} com composição ${onde} grava o valor da máscara`, async ({
      page,
    }) => {
      await page.getByLabel('Nome').fill('IPVA');
      await page.getByLabel('Data alvo').fill('2027-01-15');
      await campo(page).focus();
      await page.keyboard.type(inicial);
      if (selecionar) await campo(page).selectText();
      const compor = await iniciarComposicao(page);
      await compor(composto);
      await expect(campo(page)).toHaveValue(mostrado);

      await enviar(page);

      await expect(tituloDoDashboard(page)).toBeVisible();
      await expect(page.getByRole('listitem')).toHaveText(gravado);
    });
  }
}

for (const { trecho, fim } of [
  { trecho: 'todo o valor', fim: 8 },
  { trecho: 'parte do valor', fim: 3 },
]) {
  test(`composição cancelada sobre ${trecho} não altera o campo`, async ({
    page,
  }) => {
    await page.keyboard.type('150000');
    await campo(page).evaluate(
      (input: HTMLInputElement, f) => input.setSelectionRange(0, f),
      fim,
    );
    const compor = await iniciarComposicao(page);
    await compor('7');
    await expect(campo(page)).not.toHaveValue('1.500,00');

    await compor('');

    await expect(campo(page)).toHaveValue('1.500,00');
    await expect(page.getByRole('status')).toHaveText('');
  });
}

for (const { onde, inicial } of [
  { onde: 'sobre 10,00 selecionado', inicial: '1000' },
  { onde: 'no campo vazio', inicial: '' },
]) {
  test(`apagar dentro da composição ${onde} e enviar grava o que restou`, async ({
    page,
  }) => {
    await page.getByLabel('Nome').fill('IPVA');
    await page.getByLabel('Data alvo').fill('2027-01-15');
    await campo(page).focus();
    await page.keyboard.type(inicial);
    await campo(page).selectText();
    const compor = await iniciarComposicao(page);
    await compor('250');
    await page.keyboard.press('Backspace');
    await expect(campo(page)).toHaveValue('25');

    await page.keyboard.press('Enter');

    await expect(tituloDoDashboard(page)).toBeVisible();
    await expect(page.getByRole('listitem')).toHaveText(/R\$\s0,25$/);
  });
}

for (const { envio, enviar } of [
  { envio: 'Enter', enviar: (page: Page) => page.keyboard.press('Enter') },
  { envio: 'clique', enviar: clicarEmCriar },
]) {
  test(`apagar a letra composta sobre 1.5 e enviar por ${envio} não grava o valor antigo`, async ({
    page,
  }) => {
    await preencherNomeEData(page);
    await page.keyboard.type('150000');
    await selecionar(page, 0, 3);
    const compor = await iniciarComposicao(page);
    await compor('a');
    await page.keyboard.press('Backspace');
    await expect(campo(page)).toHaveValue('00,00');

    await enviar(page);

    await expect(page.getByRole('status')).toHaveText(
      'Informe um valor maior que zero.',
    );
    await expect(page.getByRole('listitem')).toHaveCount(0);
  });
}

// No Firefox, o compositionend vem antes do último input. Como o Playwright não
// compõe texto nele, o teste repete essa ordem no Chromium.
for (const { trecho, fim } of [
  { trecho: 'todo o valor', fim: 8 },
  { trecho: 'parte do valor', fim: 3 },
]) {
  for (const { acao, inputType, centavosNoFim } of [
    {
      acao: 'cancelar a composição devolve o valor',
      inputType: 'insertCompositionText',
      centavosNoFim: 150_000,
    },
    {
      acao: 'apagar com Backspace não devolve o valor',
      inputType: 'deleteContentBackward',
      centavosNoFim: 0,
    },
  ]) {
    test(`na ordem do Firefox, sobre ${trecho}, ${acao}`, async ({ page }) => {
      await page.keyboard.type('150000');
      await selecionar(page, 0, fim);

      await campo(page).evaluate(
        (input: HTMLInputElement, { inputType, fim }) => {
          const compor = (tipo: string, data: string) =>
            input.dispatchEvent(
              new CompositionEvent(tipo, { data, bubbles: true }),
            );
          const editar = (
            tipo: string,
            inputType: string,
            data: string | null,
          ) =>
            input.dispatchEvent(
              new InputEvent(tipo, { inputType, data, bubbles: true }),
            );

          compor('compositionstart', input.value.slice(0, fim));
          editar('beforeinput', 'insertCompositionText', '7');
          compor('compositionupdate', '7');
          input.setRangeText('7', 0, fim, 'end');
          editar('input', 'insertCompositionText', '7');

          editar('beforeinput', inputType, null);
          compor('compositionupdate', '');
          input.setRangeText('', 0, 1, 'end');
          compor('compositionend', '');
          editar('input', inputType, null);
        },
        { inputType, fim },
      );

      await expect
        .poll(async () => centavos(await campo(page).inputValue()))
        .toBe(centavosNoFim);
      if (centavosNoFim) await expect(campo(page)).toHaveValue('1.500,00');
      await expect(page.getByRole('status')).toHaveText('');
    });
  }
}

for (const { onde, inicial } of [
  { onde: 'no campo vazio', inicial: '' },
  { onde: 'sobre o valor selecionado', inicial: '150000' },
]) {
  for (const composto of ['15 ', ' 15', '1 5']) {
    test(`compor "${composto}" ${onde} ignora o espaço`, async ({ page }) => {
      await preencherNomeEData(page);
      await page.keyboard.type(inicial);
      await campo(page).selectText();
      const compor = await iniciarComposicao(page);
      await compor(composto);

      await page.keyboard.press('Enter');

      await expect(tituloDoDashboard(page)).toBeVisible();
      await expect(page.getByRole('listitem')).toHaveText(/R\$\s0,15$/);
    });
  }
}

// O texto composto recusado continua no campo e precisa poder ser corrigido.
for (const { composto, casos } of [
  {
    composto: GRANDE_DEMAIS,
    casos: [
      {
        teclas: ['Backspace', 'Backspace'],
        inicio: 17,
        fim: 17,
        digitos: ['9876543210987654', '987654321098765'],
        mostrado: '9.876.543.210.987,65',
      },
      {
        teclas: ['Delete', 'Delete'],
        inicio: 8,
        fim: 8,
        digitos: ['9876543209876543', '987654329876543'],
        mostrado: '9.876.543.298.765,43',
      },
      {
        teclas: ['4', 'Backspace'],
        inicio: 15,
        fim: 17,
        digitos: ['9876543210987654', '987654321098765'],
        mostrado: '9.876.543.210.987,65',
      },
    ],
  },
  {
    composto: 'a12',
    casos: [
      {
        teclas: ['Backspace'],
        inicio: 1,
        fim: 1,
        digitos: ['012'],
        mostrado: '0,12',
      },
      {
        teclas: ['Delete'],
        inicio: 0,
        fim: 0,
        digitos: ['012'],
        mostrado: '0,12',
      },
      {
        teclas: ['4'],
        inicio: 0,
        fim: 1,
        digitos: ['412'],
        mostrado: '4,12',
      },
    ],
  },
]) {
  for (const { teclas, inicio, fim, digitos, mostrado } of casos) {
    test(`depois de compor ${composto} e sair do campo, ${teclas.join(' e ')} corrige o valor`, async ({
      page,
    }) => {
      await preencherNomeEData(page);
      await page.keyboard.type('150000');
      await campo(page).selectText();
      const compor = await iniciarComposicao(page);
      await compor(composto);
      await page.getByLabel('Nome').click();
      await expect(campo(page)).toHaveValue(composto);

      await campo(page).focus();
      await selecionar(page, inicio, fim);
      for (const [i, tecla] of teclas.entries()) {
        await page.keyboard.press(tecla);
        const valor = await campo(page).inputValue();
        expect(valor.replace(/\D/g, '')).toBe(digitos[i]);
      }
      await expect(campo(page)).toHaveValue(mostrado);

      await page.keyboard.press('Enter');

      await expect(tituloDoDashboard(page)).toBeVisible();
      await expect(page.getByRole('listitem')).toContainText(mostrado);
    });
  }
}

// Com uma composição aberta, o envio grava os dígitos que o campo mostrava ou
// não grava nada e avisa.
test.describe('envio com composição aberta não grava outro valor', () => {
  for (const { estado, inicial, inicio, fim } of [
    { estado: 'vazio', inicial: '', inicio: 0, fim: 0 },
    { estado: 'preenchido', inicial: '150000', inicio: 8, fim: 8 },
    { estado: 'com seleção parcial', inicial: '150000', inicio: 0, fim: 3 },
    { estado: 'com seleção total', inicial: '150000', inicio: 0, fim: 8 },
  ]) {
    for (const composto of ['2', 'a', '2a', '15 ', GRANDE_DEMAIS]) {
      for (const apagar of [false, true]) {
        for (const { envio, enviar } of [
          {
            envio: 'Enter',
            enviar: (page: Page) => page.keyboard.press('Enter'),
          },
          { envio: 'clique', enviar: clicarEmCriar },
        ]) {
          const passos = apagar ? `${composto}, Backspace` : composto;

          test(`campo ${estado}: ${passos}, ${envio}`, async ({ page }) => {
            await preencherNomeEData(page);
            await page.keyboard.type(inicial);
            await selecionar(page, inicio, fim);
            const compor = await iniciarComposicao(page);
            await compor(composto);
            if (apagar) await page.keyboard.press('Backspace');

            const mostrado = await campo(page).inputValue();
            const bloqueado = await observarBloqueio(page);
            await enviar(page);

            const criado = () => tituloDoDashboard(page).isVisible();
            const avisou = page.getByRole('status').filter({ hasText: /./ });
            await expect
              .poll(
                async () =>
                  (await bloqueado()) ||
                  (await criado()) ||
                  (await avisou.isVisible()),
              )
              .toBe(true);

            const itens = page.getByRole('listitem');
            if (await criado()) {
              const gravado = (await itens.textContent())?.split('R$')[1];
              expect(centavos(gravado), `o campo mostrava ${mostrado}`).toBe(
                centavos(mostrado),
              );
            } else {
              await expect(itens).toHaveCount(0);
            }
          });
        }
      }
    }
  }
});

// Alguns teclados recompõem o texto que já está no campo. O Playwright não faz
// isso; o teste repete os eventos na ordem do Chromium. O compositionstart sem
// texto é a diferença para a composição sobre um trecho selecionado.
test('recompor o valor e apagar tudo deixa o campo vazio', async ({ page }) => {
  await page.keyboard.type('1000');
  await expect(campo(page)).toHaveValue('10,00');

  await campo(page).evaluate((input: HTMLInputElement) => {
    const compor = (tipo: string, data: string) =>
      input.dispatchEvent(new CompositionEvent(tipo, { data, bubbles: true }));

    compor('compositionstart', '');
    compor('compositionupdate', input.value);
    while (input.value) {
      const data = input.value.slice(0, -1);
      compor('compositionupdate', data);
      input.value = data;
      input.dispatchEvent(
        new InputEvent('input', {
          data,
          inputType: 'insertCompositionText',
          isComposing: true,
          bubbles: true,
        }),
      );
    }
    compor('compositionend', '');
  });

  await expect(campo(page)).toHaveValue('');
  await expect(page.getByRole('status')).toHaveText('');
});

test('compor 1, 15, 150 e 1500 não repete dígitos', async ({ page }) => {
  const compor = await iniciarComposicao(page);
  const mostrados: string[] = [];
  for (const texto of ['1', '15', '150', '1500']) {
    await compor(texto);
    mostrados.push(await campo(page).inputValue());
  }
  expect(mostrados).toEqual(['1', '15', '150', '1500']);

  // Confirma a composição.
  await page.keyboard.insertText('1500');
  await expect(campo(page)).toHaveValue('15,00');
});

test('arrastar um trecho de dentro do campo não altera o valor', async ({
  page,
}) => {
  await page.keyboard.type('123456789');
  await expect(campo(page)).toHaveValue('1.234.567,89');
  await campo(page).evaluate((input: HTMLInputElement) =>
    input.setSelectionRange(0, 5),
  );
  const caixa = await campo(page).boundingBox();
  if (!caixa) throw new Error('Campo sem posição na tela');
  const y = caixa.y + caixa.height / 2;

  await page.mouse.move(caixa.x + 25, y);
  await page.mouse.down();
  await page.mouse.move(caixa.x + caixa.width / 2, y, { steps: 5 });
  await page.mouse.move(caixa.x + caixa.width - 10, y, { steps: 5 });
  await page.mouse.up();

  await expect(campo(page)).toHaveValue('1.234.567,89');
  await expect(page.getByRole('status')).toHaveText('');
});

for (const { texto, mostrado, aviso } of [
  { texto: '1500', mostrado: '1.500,00', aviso: '' },
  { texto: 'abc', mostrado: '20,00', aviso: AVISO },
]) {
  // O Playwright não aciona a sugestão do teclado; o teste repete o evento dela.
  test(`trocar o valor pela sugestão ${texto} mostra ${mostrado}`, async ({
    page,
  }) => {
    await page.keyboard.type('2000');
    await campo(page).evaluate((input: HTMLInputElement, data) => {
      input.value = data;
      input.dispatchEvent(
        new InputEvent('input', {
          data,
          inputType: 'insertReplacementText',
          bubbles: true,
        }),
      );
    }, texto);

    await expect(page.getByRole('status')).toHaveText(aviso);
    await expect(campo(page)).toHaveValue(mostrado);
  });
}
