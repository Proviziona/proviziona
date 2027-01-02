// @vitest-environment node
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

// Os trechos são analisados com a configuração do projeto, sem criar arquivos.
const eslint = new ESLint();

async function erros(filePath: string, codigo: string) {
  const [resultado] = await eslint.lintText(codigo, { filePath });
  const { messages } = resultado!;
  // Um arquivo ignorado não passa pelo lint e só gera um aviso.
  expect(messages.map(({ message }) => message)).not.toContainEqual(
    expect.stringContaining('File ignored'),
  );
  return messages
    .filter(({ severity }) => severity === 2)
    .map(({ ruleId, line }) => ({ ruleId, line }));
}

// O uso avaliado fica sempre na linha 2 do .ts e na linha 3 do .vue.
const emTs = (uso: string) =>
  `export function mostrar(elemento: HTMLElement, valor: string) {
  ${uso}
}
`;

const emScriptVue = (uso: string) =>
  `<script setup lang="ts">
function mostrar(elemento: HTMLElement, valor: string) {
  ${uso}
}

defineExpose({ mostrar });
</script>

<template>
  <p>Texto</p>
</template>
`;

// O uso avaliado fica na linha 6.
const emTemplateVue = (paragrafo: string) =>
  `<script setup lang="ts">
defineProps<{ nome: string }>();
</script>

<template>
  ${paragrafo}
</template>
`;

const umErroNaLinha = (line: number) => [{ ruleId: expect.any(String), line }];

describe('lint de HTML em string', { timeout: 30_000 }, () => {
  const proibidos = [
    'elemento.innerHTML = valor;',
    'elemento.outerHTML = valor;',
    "elemento.insertAdjacentHTML('beforeend', valor);",
    'elemento[`innerHTML`] = valor;',
    'elemento.setHTMLUnsafe(valor);',
    'Document.parseHTMLUnsafe(valor);',
    'document.createRange().createContextualFragment(valor);',
    "new DOMParser().parseFromString(valor, 'text/html');",
    'document.write(valor);',
    "document['write'](valor);",
    'document[`write`](valor);',
    'window.document.writeln(valor);',
    '(document as Document).write(valor);',
    'elemento.ownerDocument.write(valor);',
    "elemento.querySelector('iframe')!.contentDocument!.write(valor);",
    "elemento.setAttribute('srcdoc', valor);",
  ];

  it.each(proibidos)('reprova no .ts: %s', async (uso) => {
    expect(await erros('src/ui/exemplo.ts', emTs(uso))).toEqual(
      umErroNaLinha(2),
    );
  });

  it.each(proibidos)('reprova no <script setup> do .vue: %s', async (uso) => {
    expect(await erros('src/ui/ExemploTela.vue', emScriptVue(uso))).toEqual(
      umErroNaLinha(3),
    );
  });

  it.each([
    '<p v-html="nome"></p>',
    '<p :innerHTML="nome"></p>',
    '<p :[`innerHTML`]="nome"></p>',
    '<p v-bind="{ innerHTML: nome }"></p>',
    '<iframe title="x" :srcdoc="nome"></iframe>',
    '<iframe title="x" srcdoc="<p>x</p>"></iframe>',
  ])('reprova no <template> do .vue: %s', async (paragrafo) => {
    expect(
      await erros('src/ui/ExemploTela.vue', emTemplateVue(paragrafo)),
    ).toEqual(umErroNaLinha(6));
  });

  it.each(['js', 'mjs', 'mts', 'tsx'])(
    'reprova em src/ no arquivo .%s',
    async (extensao) => {
      const codigo = `export function mostrar(elemento, valor) {
  elemento.innerHTML = valor;
}
`;
      expect(await erros(`src/ui/exemplo.${extensao}`, codigo)).toEqual(
        umErroNaLinha(2),
      );
    },
  );

  it('reprova o atributo em .tsx', async () => {
    const codigo = `export function Exemplo(valor: string) {
  return <p innerHTML={valor}></p>;
}
`;
    expect(await erros('src/ui/exemplo.tsx', codigo)).toEqual(umErroNaLinha(2));
  });

  it.each([
    ['src/ui/exemplo.ts', emTs('elemento.textContent = valor;')],
    [
      'src/ui/exemplo.ts',
      emTs('navigator.clipboard.writeText(valor + elemento.id);'),
    ],
    ['src/ui/ExemploTela.vue', emScriptVue('elemento.textContent = valor;')],
    ['src/ui/ExemploTela.vue', emTemplateVue('<p>{{ nome }}</p>')],
  ])('aceita texto sem HTML em %s', async (arquivo, codigo) => {
    expect(await erros(arquivo, codigo)).toEqual([]);
  });
});
