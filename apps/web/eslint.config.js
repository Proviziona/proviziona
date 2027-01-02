import eslint from '@eslint/js';
import vue from 'eslint-plugin-vue';
import tseslint from 'typescript-eslint';

const message =
  'Não use HTML em string. Monte a tela no <template> e mostre textos com {{ }}.';
const nomes =
  '/^(innerHTML|outerHTML|insertAdjacentHTML|setHTMLUnsafe|parseHTMLUnsafe|createContextualFragment|DOMParser|srcdoc)$/';
const escrita = '/^write(ln)?$/';
// O nome pode vir direto, entre aspas ou entre crases: x.nome, x['nome'], x[`nome`].
const formas = (nome, campo = '') => [
  `Identifier${campo}[name=${nome}]`,
  `Literal${campo}[value=${nome}]`,
  `TemplateLiteral${campo}[expressions.length=0] > TemplateElement[value.cooked=${nome}]`,
];
// "write" é um nome comum: só conta quando vem de um document.
const documento = '/^(document|ownerDocument|contentDocument)$/';
const donos = [
  'object.name',
  'object.property.name',
  // Com "!" ou "as", o TypeScript põe um nível a mais: x.contentDocument!.write.
  'object.expression.name',
  'object.expression.property.name',
];
const htmlNoCodigo = [
  ...formas(nomes),
  `JSXIdentifier[name=${nomes}]`,
  ...donos.flatMap((dono) =>
    formas(escrita, '.property').map(
      (forma) => `MemberExpression[${dono}=${documento}] > ${forma}`,
    ),
  ),
].map((selector) => ({ selector, message }));
const htmlEmAtributo = {
  selector: 'VIdentifier[rawName=/^(innerHTML|outerHTML|srcdoc)$/i]',
  message,
};

export default tseslint.config(
  { ignores: ['dist', 'coverage'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  ...vue.configs['flat/essential'],
  {
    files: ['**/*.vue'],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
    // O vue-tsc já acusa nomes inexistentes e conhece os tipos do navegador.
    rules: { 'no-undef': 'off' },
  },
  {
    files: ['**/*.ts', '**/*.vue'],
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    files: ['src/**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx,vue}'],
    rules: {
      'no-restricted-syntax': ['error', ...htmlNoCodigo],
      'vue/no-restricted-syntax': ['error', ...htmlNoCodigo, htmlEmAtributo],
      'vue/no-v-html': 'error',
    },
  },
);
