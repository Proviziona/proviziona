// @vitest-environment node
/// <reference types="node" />
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const projeto = resolve(import.meta.dirname, '..');
const lerJson = (nome: string) =>
  JSON.parse(readFileSync(join(projeto, nome), 'utf8'));

const foraDoPadrao =
  'export function dobro(n: number) {\r\n\treturn n*2\r\n}\r\n';
const formatado = 'export function dobro(n: number) {\n  return n * 2;\n}\n';

describe('formatação do código', () => {
  it('é a primeira etapa do check', () => {
    expect(lerJson('package.json').scripts.check.split(' && ')).toEqual([
      'npm run format:check',
      'npm run lint',
      'npm run typecheck',
      'npm run test',
      'npm run build',
    ]);
  });

  it('declara as opções equivalentes ao .editorconfig', () => {
    expect(lerJson('.prettierrc.json')).toMatchObject({
      tabWidth: 2,
      useTabs: false,
      endOfLine: 'lf',
    });
  });

  // Os scripts reais rodam em uma pasta temporária, sem tocar no projeto.
  describe('scripts', { timeout: 30_000 }, () => {
    let pasta: string;
    let arquivo: string;

    const executar = (script: string) => {
      const { status, stdout, stderr } = spawnSync('npm', ['run', script], {
        cwd: pasta,
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: `${join(projeto, 'node_modules/.bin')}${delimiter}${process.env.PATH}`,
        },
      });
      return { status, saida: stdout + stderr };
    };

    beforeEach(() => {
      pasta = mkdtempSync(join(tmpdir(), 'formatacao-'));
      for (const nome of [
        'package.json',
        '.prettierrc.json',
        '.prettierignore',
      ]) {
        copyFileSync(join(projeto, nome), join(pasta, nome));
      }
      mkdirSync(join(pasta, 'src'));
      arquivo = join(pasta, 'src/exemplo.ts');
      writeFileSync(arquivo, foraDoPadrao);
    });

    afterEach(() => rmSync(pasta, { recursive: true, force: true }));

    it('format:check reprova o arquivo fora do padrão sem alterá-lo', () => {
      const { status, saida } = executar('format:check');

      expect(saida).toContain('[warn] src/exemplo.ts');
      expect(status).toBe(1);
      expect(readFileSync(arquivo, 'utf8')).toBe(foraDoPadrao);
    });

    it('format corrige o arquivo e, repetido, não muda mais nada', () => {
      expect(executar('format')).toMatchObject({ status: 0 });
      expect(readFileSync(arquivo, 'utf8')).toBe(formatado);
      expect(executar('format:check')).toMatchObject({ status: 0 });

      expect(executar('format')).toMatchObject({ status: 0 });
      expect(readFileSync(arquivo, 'utf8')).toBe(formatado);
    });
  });
});
