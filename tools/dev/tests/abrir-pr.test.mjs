import assert from 'node:assert/strict';
import { chmodSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { CORPO, criarAmbiente, ISSUE } from './apoio.mjs';

/** Uma mudança só de documentação não tem o que verificar. */
function comDocumentacao(t) {
  const ambiente = criarAmbiente(t);
  ambiente.commitar('docs/guia.md');
  return ambiente;
}

function conferirNadaFeito(ambiente, contexto) {
  assert.deepEqual(ambiente.prs(), [], `abriu PR: ${contexto}`);
  assert.equal(ambiente.enviado(), '', `enviou a branch: ${contexto}`);
}

test('abre o PR em rascunho, completo, e repetir não duplica nem muda nada', (t) => {
  const ambiente = comDocumentacao(t);
  const opcoes = ['--label', 'type: test'];
  const primeira = ambiente.abrirPr({ opcoes });

  assert.equal(primeira.status, 0, primeira.saida);
  assert.equal(ambiente.enviado(), ambiente.git('rev-parse', 'HEAD'));
  const [pr, ...outros] = ambiente.prs();
  assert.deepEqual(outros, []);
  assert.partialDeepStrictEqual(pr, {
    title: 'feat: adiciona algo',
    headRefName: 'feat/teste',
    baseRefName: 'main',
    isDraft: true,
    labels: ['area: app', 'enhancement', 'type: test'],
    assignees: ['ScriptPlayerAgent'],
    reviewers: ['Felipe-Cavalca'],
    milestone: 'v0.1',
  });
  // O corpo já cita "Closes #1421", que é outra issue.
  assert.equal(pr.body.match(/^Closes #142$/gm)?.length, 1, pr.body);
  assert.ok(pr.body.includes(CORPO.trim()));
  assert.match(primeira.saida, /In progress/);
  assert.doesNotMatch(primeira.saida, /ghs_segredo/);

  assert.equal(ambiente.abrirPr({ opcoes }).status, 0);
  assert.deepEqual(ambiente.prs(), [pr]);
});

test('atualiza o PR da branch sem voltar para rascunho', (t) => {
  const ambiente = comDocumentacao(t);
  assert.equal(ambiente.abrirPr({ opcoes: ['--pronto'] }).status, 0);
  ambiente.commitar('docs/guia.md');
  const segunda = ambiente.abrirPr({ args: ['142', '--titulo', 'fix(app): corrige algo'] });

  assert.equal(segunda.status, 0, segunda.saida);
  assert.equal(ambiente.prs().length, 1);
  assert.partialDeepStrictEqual(ambiente.prs()[0], { title: 'fix(app): corrige algo', isDraft: false });
  assert.equal(ambiente.enviado(), ambiente.git('rev-parse', 'HEAD'));
  assert.match(segunda.saida, /In review/);
});

test('ignora o PR de um fork com o mesmo nome de branch', (t) => {
  const ambiente = comDocumentacao(t);
  const fork = {
    number: 800,
    url: 'https://github.com/Proviziona/proviziona/pull/800',
    state: 'OPEN',
    headRefName: 'feat/teste',
    isCrossRepository: true,
    title: 'feat: vem de um fork',
    body: 'Texto do fork',
    isDraft: true,
    labels: [],
    assignees: [],
    reviewers: [],
    reviews: [],
    pedidos: [],
    milestone: null,
  };
  ambiente.gravarGithub({ issues: [ISSUE], prs: [fork] });

  // Na segunda vez, o PR próprio já existe e é atualizado.
  for (const vez of ['abre', 'atualiza']) {
    const { status, saida } = ambiente.abrirPr();
    assert.equal(status, 0, `${vez}: ${saida}`);
    const [primeiro, ...proprios] = ambiente.prs();
    assert.deepEqual(primeiro, fork, `${vez}: mudou o PR do fork`);
    assert.deepEqual(proprios.map(({ title }) => title), ['feat: adiciona algo'], vez);
  }
});

test('só pede a revisão do Felipe se ele não foi chamado nem já revisou', (t) => {
  const casos = {
    'já pedido': { reviewers: ['Felipe-Cavalca'] },
    'já revisou': { reviews: ['outra-pessoa', 'Felipe-Cavalca'] },
    'só outros pedidos': { reviewers: ['Felipe-Cavalca-2'] },
    'só outras revisões': { reviews: ['Felipe-Cavalca-2'] },
  };
  const pedidos = {};
  for (const [nome, dados] of Object.entries(casos)) {
    const ambiente = comDocumentacao(t);
    assert.equal(ambiente.abrirPr().status, 0);
    ambiente.gravarGithub({ issues: [ISSUE], prs: [{ ...ambiente.prs()[0], reviewers: [], reviews: [], pedidos: [], ...dados }] });
    const { status, saida } = ambiente.abrirPr();

    assert.equal(status, 0, `${nome}: ${saida}`);
    pedidos[nome] = ambiente.prs()[0].pedidos;
  }
  assert.deepEqual(pedidos, {
    'já pedido': [],
    'já revisou': [],
    'só outros pedidos': ['Felipe-Cavalca'],
    'só outras revisões': ['Felipe-Cavalca'],
  });
});

test('--refs liga a issue sem fechá-la', (t) => {
  const ambiente = comDocumentacao(t);
  const { status, saida } = ambiente.abrirPr({ opcoes: ['--refs'] });

  assert.equal(status, 0, saida);
  assert.match(ambiente.prs()[0].body, /^Refs #142$/m);
  assert.doesNotMatch(ambiente.prs()[0].body, /Closes #142\b/);
});

test('recusa sem enviar a branch nem abrir o PR', (t) => {
  const titulo = (texto) => ({ args: ['142', '--titulo', texto] });
  const casos = {
    'título sem tipo': titulo('adiciona algo'),
    'tipo desconhecido': titulo('feature: adiciona algo'),
    'título sem descrição': titulo('feat: '),
    'seção ausente': { corpo: CORPO.replace('## Riscos\n\nNenhum.\n\n', '') },
    'seção vazia': { corpo: CORPO.replace('Nenhum.', '') },
    'assinatura no corpo': { corpo: `${CORPO}\nGenerated with [Claude Code](https://example.com)\n` },
    'coautoria no corpo': { corpo: `${CORPO}\nco-authored-by: Alguém <a@example.com>\n` },
    'Closes da issue com --refs': { corpo: `${CORPO}\nCloses #142\n`, opcoes: ['--refs'] },
    'issue inexistente': { args: ['7', '--titulo', 'feat: adiciona algo'] },
    'issue fechada': { github: { issues: [{ ...ISSUE, state: 'CLOSED' }], prs: [] } },
    'alteração não commitada': { preparar: (a) => a.escrever('docs/novo.md', 'Novo\n') },
    'branch main': { preparar: (a) => a.git('switch', '--quiet', 'main') },
    'workflow alterado': { preparar: (a) => a.commitar('.github/workflows/outro.yml') },
  };
  for (const [nome, { github, preparar, ...entrada }] of Object.entries(casos)) {
    const ambiente = comDocumentacao(t);
    if (github) ambiente.gravarGithub(github);
    preparar?.(ambiente);
    const main = ambiente.enviado('main');
    const { status, saida } = ambiente.abrirPr(entrada);

    assert.equal(status, 1, `${nome}: ${saida}`);
    conferirNadaFeito(ambiente, nome);
    assert.equal(ambiente.enviado('main'), main, nome);
  }
});

test('aceita o workflow que a ScriptPlayerAgent já enviou', (t) => {
  const ambiente = comDocumentacao(t);
  ambiente.commitar('.github/workflows/outro.yml');
  ambiente.git('push', '--quiet', 'origin', 'feat/teste');
  ambiente.commitar('docs/guia.md');

  const { status, saida } = ambiente.abrirPr();
  assert.equal(status, 0, saida);
  assert.equal(ambiente.prs().length, 1);
});

test('aceita o workflow que veio da main por merge', (t) => {
  const ambiente = comDocumentacao(t);
  ambiente.git('switch', '--quiet', 'main');
  ambiente.commitar('.github/workflows/outro.yml');
  ambiente.git('push', '--quiet', 'origin', 'main');
  ambiente.git('switch', '--quiet', 'feat/teste');
  ambiente.git('merge', '--quiet', '--no-edit', 'main');

  const { status, saida } = ambiente.abrirPr();
  assert.equal(status, 0, saida);
  assert.equal(ambiente.prs().length, 1);
});

test('não abre o PR se a verificação falhar', (t) => {
  const ambiente = criarAmbiente(t);
  ambiente.commitar('tools/agentes/novo.mjs');
  const { status, saida } = ambiente.abrirPr({ extra: { DOCKER_FALHAR: 'node --test' } });

  assert.equal(status, 1, saida);
  conferirNadaFeito(ambiente, 'verificação falhou');
});

test('aproveita a verificação só do mesmo conteúdo e de todas as partes que mudaram', (t) => {
  const falhando = { extra: { DOCKER_FALHAR: '.' } };
  const verificado = (ambiente, args = [], extra = {}) => {
    const { status, saida } = ambiente.verificar(args, extra);
    assert.equal(status, 0, saida);
  };
  const casos = {
    'mesmo conteúdo': { aproveita: true, passos: (a) => verificado(a) },
    'conteúdo verificado antes do commit': {
      aproveita: true,
      passos: (a) => {
        a.escrever('server/novo.php', '<?php\n');
        verificado(a);
        a.commitar('server/novo.php', '<?php\n');
      },
    },
    'commit depois da verificação': {
      passos: (a) => {
        verificado(a);
        a.commitar('tools/agentes/novo.mjs');
      },
    },
    'verificado com um arquivo que foi descartado': {
      passos: (a) => {
        a.escrever('tools/agentes/correcao.mjs', '');
        verificado(a);
        rmSync(join(a.repo, 'tools/agentes/correcao.mjs'));
      },
    },
    'commit durante a verificação': {
      passos: (a) => verificado(a, [], { DOCKER_GANCHO: `cd ${a.repo} && echo x > server/novo.php && git add -A && git commit -qm "test: x"` }),
    },
    'verificação que falhou': {
      passos: (a) => assert.equal(a.verificar([], { DOCKER_FALHAR: 'node --test' }).status, 1),
    },
    'só uma das partes': {
      passos: (a) => {
        a.commitar('server/novo.php');
        verificado(a, ['agentes']);
      },
    },
  };
  for (const [nome, { aproveita = false, passos }] of Object.entries(casos)) {
    const ambiente = criarAmbiente(t);
    ambiente.commitar('tools/agentes/novo.mjs');
    passos(ambiente);
    // Se o registro não for aproveitado, a nova verificação falha.
    const { status, saida } = ambiente.abrirPr(falhando);

    assert.equal(status, aproveita ? 0 : 1, `${nome}: ${saida}`);
    assert.equal(ambiente.prs().length, aproveita ? 1 : 0, nome);
  }
});

test('uma falha do GitHub ou do envio não vira sucesso nem PR repetido', (t) => {
  const comPr = comDocumentacao(t);
  assert.equal(comPr.abrirPr().status, 0);
  const antes = comPr.prs();
  const consulta = comPr.abrirPr({ extra: { GH_FALHAR: '^pr (list|view)' } });
  assert.notEqual(consulta.status, 0, consulta.saida);
  assert.deepEqual(comPr.prs(), antes);

  const semPr = comDocumentacao(t);
  assert.notEqual(semPr.abrirPr({ extra: { GH_FALHAR: '^pr create' } }).status, 0);

  const recusado = comDocumentacao(t);
  const gancho = join(recusado.base, 'origin.git/hooks/pre-receive');
  writeFileSync(gancho, '#!/bin/sh\nexit 1\n');
  chmodSync(gancho, 0o755);
  const envio = recusado.abrirPr();
  assert.notEqual(envio.status, 0, envio.saida);
  conferirNadaFeito(recusado, 'envio recusado');
});

test('--simular não escreve nada nem roda a verificação', (t) => {
  const ambiente = criarAmbiente(t);
  ambiente.commitar('tools/agentes/novo.mjs');
  const { status, saida } = ambiente.abrirPr({ opcoes: ['--simular'] });

  assert.equal(status, 0, saida);
  conferirNadaFeito(ambiente, '--simular');
  assert.deepEqual(ambiente.registros(), []);
});

test('uso errado sai com 2', (t) => {
  const ambiente = comDocumentacao(t);
  for (const entrada of [{ args: ['142'] }, { args: ['--titulo', 'feat: adiciona algo'] }, { opcoes: ['--pronta'] }]) {
    assert.equal(ambiente.abrirPr(entrada).status, 2, JSON.stringify(entrada));
  }
  conferirNadaFeito(ambiente, 'uso errado');
});

test('--base abre o PR sobre outra branch, e sem a opção a base não muda', (t) => {
  const ambiente = comDocumentacao(t);
  ambiente.git('push', '--quiet', 'origin', 'main:refs/heads/feat/anterior');

  assert.equal(ambiente.abrirPr({ opcoes: ['--base', 'feat/anterior'] }).status, 0);
  assert.equal(ambiente.prs()[0].baseRefName, 'feat/anterior');
  assert.equal(ambiente.abrirPr().status, 0);
  assert.equal(ambiente.prs()[0].baseRefName, 'feat/anterior');
  assert.equal(ambiente.abrirPr({ opcoes: ['--base', 'main'] }).status, 0);
  assert.equal(ambiente.prs()[0].baseRefName, 'main');
});

test('recusa uma base que não está no GitHub, antes de verificar ou enviar', (t) => {
  const ambiente = comDocumentacao(t);
  const { status, saida } = ambiente.abrirPr({ opcoes: ['--base', 'nada', '--simular'] });

  assert.equal(status, 1, saida);
  assert.match(saida, /base nada/);
});
