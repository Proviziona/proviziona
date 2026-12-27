import { expect, test, type Page } from '@playwright/test';

const campo = (page: Page) => page.getByLabel('Valor alvo');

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

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Criar meu primeiro plano' }).click();
  await expect(
    page.getByText('Você ainda não criou nenhum provisionamento.'),
  ).toBeVisible();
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
  await page.getByRole('button', { name: 'Criar provisionamento' }).click();

  await expect(page.getByRole('listitem')).toContainText(/R\$\s1\.234,56/);
  await expect(campo(page)).toHaveValue('');
});
