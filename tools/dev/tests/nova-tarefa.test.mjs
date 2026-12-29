import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { criarAmbiente, ISSUE } from './apoio.mjs';

const nova = (ambiente, args = ['142', 'feat/algo-novo'], extra) => ambiente.executar('nova-tarefa.sh', args, extra);

test('cria a worktree a partir da main do GitHub e atualiza a issue', (t) => {
  const ambiente = criarAmbiente(t);
  // A main do GitHub está à frente da local, e a pasta principal tem alteração pendente.
  ambiente.commitar('docs/novo.md');
  ambiente.git('push', '--quiet', 'origin', 'HEAD:main');
  ambiente.escrever('docs/pendente.md', 'Pendente\n');
  const antes = ambiente.git('rev-parse', 'main');
  const { status, saida } = nova(ambiente);

  assert.equal(status, 0, saida);
  const pasta = join(ambiente.base, 'worktrees/algo-novo');
  assert.ok(saida.includes(pasta), saida);
  assert.equal(ambiente.git('-C', pasta, 'branch', '--show-current'), 'feat/algo-novo');
  assert.equal(ambiente.git('-C', pasta, 'rev-parse', 'HEAD'), ambiente.enviado('main'));
  // Sem isso, um git push enviaria a branch nova para a main.
  assert.equal(ambiente.git('-C', pasta, 'for-each-ref', '--format=%(upstream)', 'refs/heads/feat/algo-novo'), '');
  assert.equal(ambiente.git('rev-parse', 'main'), antes);
  assert.ok(existsSync(join(ambiente.repo, 'docs/pendente.md')));
  assert.partialDeepStrictEqual(ambiente.issue(), { status: 'IS_kgAE', assignees: ['ScriptPlayerAgent'] });
});

test('--base parte de outra branch, e PROVIZIONA_WORKTREES muda a pasta', (t) => {
  const ambiente = criarAmbiente(t);
  ambiente.commitar('docs/novo.md');
  ambiente.git('push', '--quiet', 'origin', 'feat/teste');
  const PROVIZIONA_WORKTREES = join(ambiente.base, 'outra');
  const { status, saida } = nova(ambiente, ['142', 'fix/algo', '--base', 'feat/teste'], { PROVIZIONA_WORKTREES });

  assert.equal(status, 0, saida);
  assert.equal(ambiente.git('-C', join(PROVIZIONA_WORKTREES, 'algo'), 'rev-parse', 'HEAD'), ambiente.enviado());
});

test('recusa sem criar nada nem mudar a issue', (t) => {
  const casos = {
    'issue fechada': { motivo: /aberta/, github: { issues: [{ ...ISSUE, state: 'CLOSED' }], prs: [] } },
    'issue inexistente': { motivo: /#7/, args: ['7', 'feat/algo-novo'] },
    'branch sem tipo': { motivo: /formato/, args: ['142', 'algo-novo'] },
    'nome com barra a mais': { motivo: /formato/, args: ['142', 'feat/../fora'] },
    'pasta relativa': { motivo: /PROVIZIONA_WORKTREES/, extra: { PROVIZIONA_WORKTREES: 'aqui' } },
    'base inexistente': { motivo: /base nada/, args: ['142', 'feat/algo-novo', '--base', 'nada'] },
    'branch local': { motivo: /existe aqui/, preparar: (a) => a.git('branch', 'feat/algo-novo') },
    'branch no GitHub': { motivo: /existe no GitHub/, preparar: (a) => a.git('push', '--quiet', 'origin', 'main:refs/heads/feat/algo-novo') },
    'pasta existente': { motivo: /já existe/, preparar: (a) => mkdirSync(join(a.base, 'worktrees/algo-novo'), { recursive: true }) },
  };
  for (const [nome, { motivo, args, extra, github, preparar }] of Object.entries(casos)) {
    const ambiente = criarAmbiente(t);
    if (github) ambiente.gravarGithub(github);
    preparar?.(ambiente);
    const { status, saida } = nova(ambiente, args, extra);

    assert.equal(status, 1, `${nome}: ${saida}`);
    assert.match(saida, motivo, nome);
    assert.equal(ambiente.git('worktree', 'list').split('\n').length, 1, nome);
    assert.equal(ambiente.issue().status, undefined, nome);
  }
});

test('se o status falhar, mantém a worktree e avisa', (t) => {
  const ambiente = criarAmbiente(t);
  const { status, saida } = nova(ambiente, undefined, { GH_FALHAR: '^api graphql' });

  assert.equal(status, 1);
  assert.match(saida, /In progress/);
  assert.ok(existsSync(join(ambiente.base, 'worktrees/algo-novo')));
});

test('uso errado sai com 2', (t) => {
  const ambiente = criarAmbiente(t);
  for (const args of [[], ['142'], ['142', 'feat/a', '--base'], ['142', 'feat/a', 'sobra'], ['x', 'feat/a']]) {
    assert.equal(nova(ambiente, args).status, 2, args.join(' '));
  }
});
