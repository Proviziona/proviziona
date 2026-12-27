import eslint from '@eslint/js';
import vue from 'eslint-plugin-vue';
import tseslint from 'typescript-eslint';

const message =
  'Não use HTML em string. Monte a tela no <template> e mostre textos com {{ }}.';
const htmlNoCodigo = [
  'Identifier[name=/^(innerHTML|outerHTML|insertAdjacentHTML)$/]',
  'Literal[value=/^(innerHTML|outerHTML|insertAdjacentHTML)$/]',
].map((selector) => ({ selector, message }));
const htmlEmAtributo = {
  selector: 'VIdentifier[rawName=/^(innerHTML|outerHTML)$/]',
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
    files: ['src/**/*.{ts,vue}'],
    rules: {
      'no-restricted-syntax': ['error', ...htmlNoCodigo],
      'vue/no-restricted-syntax': ['error', ...htmlNoCodigo, htmlEmAtributo],
      'vue/no-v-html': 'error',
    },
  },
);
