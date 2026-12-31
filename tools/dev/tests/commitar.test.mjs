import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { criarAmbiente } from './apoio.mjs';

const TITULOS = { docs: 'docs: descreve algo', testes: 'test: cobre algo', dev: 'feat: adiciona algo' };
const TESTES_FALHAM = { DOCKER_FALHAR: 'npm test|npm run test$|node --test' };

const commitar = (ambiente, papel, { args = ['142', TITULOS[papel]], extra } = {}) =>
  ambiente.executar('commitar.sh', args, { GIT_AUTHOR_NAME: `proviziona-${papel}[bot]`, ...extra });
const noCommit = (ambiente) => ambiente.git('-c', 'core.quotePath=false', 'show', '--no-renames', '--name-only', '--format=', 'HEAD').split('\n').sort();
const total = (ambiente) => Number(ambiente.git('rev-list', '--count', 'HEAD'));

test('cada papel commita só os próprios arquivos e lista os outros', (t) => {
  const arquivos = {
    docs: ['README.md', 'apps/web/README.md', 'docs/com espaço.md'],
    testes: ['apps/web/a11y/tela.a11y.ts', 'apps/web/tests/tela.test.ts', 'tools/agentes/tests/novo.test.mjs'],
    dev: ['apps/web/src/tela.ts', 'apps/web/src/testes-a.ts', 'tools/agentes/novo.sh'],
  };
  for (const papel of Object.keys(arquivos)) {
    const ambiente = criarAmbiente(t);
    for (const arquivo of Object.values(arquivos).flat()) ambiente.escrever(arquivo, 'Novo\n');
    // O que já estava preparado para commit também não pode entrar.
    ambiente.git('add', '--all');
    const { status, saida } = commitar(ambiente, papel, { extra: papel === 'testes' ? TESTES_FALHAM : {} });

    assert.equal(status, 0, `${papel}: ${saida}`);
    assert.deepEqual(noCommit(ambiente), arquivos[papel], papel);
    for (const outro of Object.keys(arquivos).filter((p) => p !== papel)) {
      for (const arquivo of arquivos[outro]) assert.ok(saida.includes(arquivo), `${papel} não listou ${arquivo}`);
    }
    assert.equal(ambiente.git('log', '-1', '--format=%B'), `${TITULOS[papel]}\n\nRefs #142`);
  }
});

test('inclui arquivo apagado e movido', (t) => {
  const ambiente = criarAmbiente(t);
  ambiente.commitar('apps/web/src/velho.ts', 'Velho\n');
  ambiente.git('mv', 'apps/web/src/velho.ts', 'apps/web/src/novo.ts');
  rmSync(join(ambiente.repo, 'server/composer.json'));

  assert.equal(commitar(ambiente, 'dev').status, 0);
  assert.deepEqual(noCommit(ambiente), ['apps/web/src/novo.ts', 'apps/web/src/velho.ts', 'server/composer.json']);
  assert.equal(ambiente.git('status', '--porcelain'), '');
});

test('na etapa de testes, só commita se eles falharem', (t) => {
  const ambiente = criarAmbiente(t);
  ambiente.escrever('apps/web/tests/tela.test.ts', 'Novo\n');
  const antes = total(ambiente);

  const passaram = commitar(ambiente, 'testes');
  assert.equal(passaram.status, 1, passaram.saida);
  assert.match(passaram.saida, /--passam/);
  const semInstalar = commitar(ambiente, 'testes', { extra: { DOCKER_FALHAR: 'npm ci' } });
  assert.equal(semInstalar.status, 1, semInstalar.saida);
  // 125 é o código do docker run quando o próprio Docker falha.
  const semDocker = commitar(ambiente, 'testes', { extra: { ...TESTES_FALHAM, DOCKER_CODIGO: '125' } });
  assert.equal(semDocker.status, 1, semDocker.saida);
  assert.match(semDocker.saida, /não chegaram ao fim/);
  assert.equal(total(ambiente), antes);

  const falharam = commitar(ambiente, 'testes', { extra: TESTES_FALHAM });
  assert.equal(falharam.status, 0, falharam.saida);
  assert.equal(total(ambiente), antes + 1);
  assert.ok(ambiente.execucoes().every(({ comToken }) => !comToken), 'os testes receberam o token');
});

test('--passam exige que os testes passem', (t) => {
  const ambiente = criarAmbiente(t);
  ambiente.escrever('apps/web/tests/tela.test.ts', 'Novo\n');
  const args = ['142', TITULOS.testes, '--passam'];

  assert.equal(commitar(ambiente, 'testes', { args, extra: TESTES_FALHAM }).status, 1);
  assert.equal(commitar(ambiente, 'testes', { args }).status, 0);
});

test('com testes só de a11y, avisa que não conferiu', (t) => {
  const ambiente = criarAmbiente(t);
  ambiente.escrever('apps/web/a11y/tela.a11y.ts', 'Novo\n');
  const { status, saida } = commitar(ambiente, 'testes');

  assert.equal(status, 0, saida);
  assert.match(saida, /a11y/);
  assert.deepEqual(ambiente.execucoes(), []);
});

test('recusa sem commitar', (t) => {
  const casos = {
    'sem papel': { motivo: /agente\.sh/, papel: 'dev', extra: { GIT_AUTHOR_NAME: 'Felipe' } },
    'papel que não commita': { motivo: /agente\.sh/, papel: 'dev', extra: { GIT_AUTHOR_NAME: 'proviziona-revisao[bot]' } },
    'tipo de outro papel': { motivo: /título/, papel: 'dev', args: ['142', 'docs: descreve algo'] },
    'título fora do formato': { motivo: /título/, papel: 'dev', args: ['142', 'adiciona algo'] },
    'nada do papel': { motivo: /nenhum arquivo/, papel: 'docs' },
    'repositório solto na pasta': { motivo: /solto/, papel: 'dev', preparar: (a) => a.git('init', '--quiet', 'solto') },
    'branch main': { motivo: /main/, papel: 'dev', preparar: (a) => a.git('switch', '--quiet', 'main') },
  };
  for (const [nome, { motivo, papel, preparar, ...entrada }] of Object.entries(casos)) {
    const ambiente = criarAmbiente(t);
    preparar?.(ambiente);
    ambiente.escrever('apps/web/src/tela.ts', 'Novo\n');
    const antes = total(ambiente);
    const { status, saida } = commitar(ambiente, papel, entrada);

    assert.equal(status, 1, `${nome}: ${saida}`);
    assert.match(saida, motivo, nome);
    assert.equal(total(ambiente), antes, nome);
  }
});
