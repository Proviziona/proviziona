import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as esperar } from 'node:timers/promises';
import { criarAmbiente, resultados } from './apoio.mjs';

const partes = ({ saida }) => Object.keys(resultados(saida)).sort();
const TODAS = ['agentes', 'app', 'dev', 'segredos', 'servidor'];

/** Nada instalado sobra no repositório, na área temporária nem nas pastas montadas. */
function conferirLimpeza(ambiente) {
  const montadas = ambiente.registros().flatMap(({ pastas = [] }) => pastas);
  for (const pasta of new Set([ambiente.base, ...montadas].filter(existsSync))) {
    const sobras = readdirSync(pasta, { recursive: true }).filter((nome) => /(^|\/)node_modules$/.test(nome));
    assert.deepEqual(sobras, [], `sobrou em ${pasta}`);
  }
  assert.deepEqual(ambiente.criados(), [], 'volumes ou contêineres não removidos');
  assert.equal(ambiente.git('status', '--porcelain', '--ignored'), '');
}

test('--tudo executa todas as verificações da CI, sem rede e sem deixar nada para trás', (t) => {
  const ambiente = criarAmbiente(t);
  const execucao = ambiente.verificar(['--tudo']);

  assert.equal(execucao.status, 0, execucao.saida);
  assert.deepEqual(partes(execucao), TODAS);
  const linhas = ambiente.execucoes().map(({ linha }) => linha);
  const executou = (padrao) => linhas.some((linha) => padrao.test(linha));
  for (const etapa of ['format:check', 'lint', 'typecheck', 'test', 'build']) {
    assert.ok(executou(/npm run check\b/) || executou(new RegExp(`npm (run )?${etapa}(?![:\\w])`)), `app: ${etapa}`);
  }
  assert.ok(executou(/test:a11y/), 'app: acessibilidade');
  for (const etapa of ['lint', 'test', 'analyse']) {
    assert.ok(executou(/composer (run )?check\b/) || executou(new RegExp(`composer (run )?${etapa}\\b`)), `servidor: ${etapa}`);
  }
  assert.ok(executou(/imagem\.sh/), 'servidor: imagem.sh');
  assert.ok(linhas.filter((linha) => /node --test/.test(linha)).length >= 2, 'testes de agentes e de dev');

  for (const { args, linha, pastas } of ambiente.execucoes()) {
    if (args[0] !== 'run') continue;
    if (/npm (run|test)|composer (run |check|lint|test|analyse)|node --test/.test(linha)) assert.match(linha, /--network[ =]none/);
    if (pastas.length > 0) assert.match(linha, /(--user|-u)[ =]/, 'sem --user, os arquivos ficam do root');
  }
  conferirLimpeza(ambiente);
});

test('sem argumento, roda só o que mudou, inclusive o que não foi commitado', (t) => {
  const ambiente = criarAmbiente(t);
  const nada = ambiente.verificar();
  assert.equal(nada.status, 0, nada.saida);
  assert.deepEqual(ambiente.execucoes(), []);

  ambiente.commitar('docs/guia.md');
  assert.deepEqual(partes(ambiente.verificar()), ['segredos']);

  ambiente.commitar('tools/agentes/novo.mjs');
  ambiente.escrever('server/novo.php', '<?php\n');
  const algumas = ambiente.verificar();
  assert.equal(algumas.status, 0, algumas.saida);
  assert.deepEqual(partes(algumas), ['agentes', 'segredos', 'servidor']);
});

test('mudar a CI ou os scripts verifica todas as partes', (t) => {
  for (const arquivo of ['.github/workflows/ci.yml', 'tools/dev/novo.sh']) {
    const ambiente = criarAmbiente(t);
    ambiente.commitar(arquivo);
    assert.deepEqual(partes(ambiente.verificar()), TODAS, arquivo);
  }
});

test('não aprova quando não sabe o que verificar', (t) => {
  const ambiente = criarAmbiente(t);
  ambiente.commitar('tools/agentes/novo.mjs');
  for (const args of [['agente'], ['--todo'], ['agentes', 'servico']]) assert.equal(ambiente.verificar(args).status, 2, args.join(' '));
  assert.deepEqual(ambiente.execucoes(), []);

  ambiente.git('update-ref', '-d', 'refs/remotes/origin/main');
  assert.notEqual(ambiente.verificar().status, 0, 'sem a origin/main');
});

test('nenhuma falha é engolida', (t) => {
  for (const [parte, padrao] of [
    ['app', 'npm'],
    ['app', 'test:a11y'],
    ['servidor', 'composer'],
    ['servidor', 'imagem\\.sh'],
    ['agentes', 'node --test'],
    ['segredos', 'gitleaks'],
    ['app', 'npm audit --audit-level=high'],
    ['app', 'npm audit signatures'],
    ['servidor', 'composer audit'],
  ]) {
    const ambiente = criarAmbiente(t);
    const { status, saida } = ambiente.verificar(['--tudo'], { DOCKER_FALHAR: padrao });
    assert.equal(status, 1, `${padrao}: ${saida}`);
    assert.ok(resultados(saida)[parte]?.includes('falhou'), `${padrao}: ${saida}`);
  }
});

test('uma falha não impede as outras verificações e mostra o trecho útil e o log', (t) => {
  const ambiente = criarAmbiente(t);
  const { status, saida } = ambiente.verificar(['app', 'agentes'], { DOCKER_FALHAR: 'npm' });

  assert.equal(status, 1);
  assert.deepEqual(resultados(saida).agentes, ['passou'], saida);
  assert.match(saida, /erro-simulado/);
  assert.doesNotMatch(saida, /saída 1 de 400/);
  const [log] = saida.match(/\/\S+\.log\b/) ?? [];
  assert.ok(log && !log.startsWith(ambiente.repo), saida);
  assert.match(readFileSync(log, 'utf8'), /saída 1 de 400[^]*erro-simulado/);
});

test('na CI, a falha mostra o log inteiro', (t) => {
  const ambiente = criarAmbiente(t);
  const { status, saida } = ambiente.verificar(['agentes'], { DOCKER_FALHAR: 'node --test', CI: 'true' });

  assert.equal(status, 1);
  assert.match(saida, /saída 1 de 400\b[^]*erro-simulado/);
});

test('segredos e pacotes são conferidos antes de rodar o código deles', (t) => {
  const ambiente = criarAmbiente(t);
  assert.equal(ambiente.verificar(['--tudo']).status, 0);
  const linhas = ambiente.execucoes().map(({ linha }) => linha);
  const posicao = (padrao) => {
    const indice = linhas.findIndex((linha) => padrao.test(linha));
    assert.ok(indice >= 0, String(padrao));
    return indice;
  };

  // Depois da instalação, a busca também leria os pacotes baixados.
  assert.ok(posicao(/gitleaks/) < posicao(/npm ci/));
  assert.match(linhas[posicao(/gitleaks/)], /--network none[^]*:ro\b[^]*--redact[^]*--ignore-gitleaks-allow/);
  assert.ok(posicao(/npm audit signatures/) < posicao(/npm run check/));
  assert.ok(posicao(/composer audit --locked/) < posicao(/composer install/));
});

test('imagem.sh roda antes de qualquer contêiner que possa alterá-lo', (t) => {
  const ambiente = criarAmbiente(t);
  assert.equal(ambiente.verificar(['servidor']).status, 0);
  const execucoes = ambiente.execucoes();
  const imagem = execucoes.findIndex(({ linha }) => /imagem\.sh/.test(linha));
  const escrita = execucoes.findIndex(({ pastas = [] }) => pastas.some((pasta) => pasta.endsWith('/server')));

  assert.ok(imagem >= 0 && escrita >= 0, 'faltou uma das etapas');
  assert.ok(imagem < escrita, 'imagem.sh rodou depois de um contêiner que escreve em server');
});

test('Ctrl+C limpa tudo e libera a próxima execução', async (t) => {
  const ambiente = criarAmbiente(t);
  ambiente.commitar('apps/web/novo.ts');
  const { fim, interromper } = ambiente.iniciarVerificar(['app', 'agentes'], { DOCKER_ESPERAR: '1' });
  const executando = () => ambiente.execucoes().some(({ args }) => args[0] === 'run');
  for (let i = 0; i < 100 && !executando(); i++) await esperar(100);
  assert.ok(executando(), 'nada foi executado');
  await esperar(200);
  interromper();

  assert.notEqual(await Promise.race([fim, esperar(15_000, 'não terminou')]), 0);
  conferirLimpeza(ambiente);
  const proxima = ambiente.verificar(['app']);
  assert.equal(proxima.status, 0, proxima.saida);
});

test('duas execuções do mesmo usuário não rodam ao mesmo tempo', async (t) => {
  const ambiente = criarAmbiente(t);
  const execucoes = [1, 2].map(() => ambiente.iniciarVerificar(['agentes', 'servidor']));

  assert.deepEqual(await Promise.all(execucoes.map(({ fim }) => fim)), [0, 0]);
  assert.deepEqual(ambiente.registros().filter(({ sobreposta }) => sobreposta), []);
});

test('limita a CPU no computador, mas não na CI', (t) => {
  const limites = (extra) => {
    const ambiente = criarAmbiente(t);
    assert.equal(ambiente.verificar(['agentes'], extra).status, 0);
    return new Set(ambiente.execucoes().filter(({ args }) => args[0] === 'run').map(({ linha }) => /--cpus[ =](\S+)/.exec(linha)?.[1]));
  };
  assert.deepEqual(limites({}), new Set(['3']));
  assert.deepEqual(limites({ VERIFICAR_CPUS: '1' }), new Set(['1']));
  assert.deepEqual(limites({ CI: 'true' }), new Set([undefined]));
});

test('--testes roda só a instalação e os testes, sem registrar o resultado', (t) => {
  const ambiente = criarAmbiente(t);
  ambiente.commitar('apps/web/novo.ts');
  const { status, saida } = ambiente.verificar(['--testes', 'app', 'agentes']);

  assert.equal(status, 0, saida);
  assert.deepEqual(resultados(saida), { app: ['passou', 'passou'], agentes: ['passou'] });
  assert.match(saida, /^passou app: testes/m);
  assert.ok(!ambiente.execucoes().some(({ linha }) => /npm run check|test:a11y|audit/.test(linha)));
  const completo = ambiente.abrirPr();
  assert.equal(completo.status, 0, completo.saida);
  assert.match(completo.saida, /passou app: check/);
});
