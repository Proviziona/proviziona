import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const pastaDosScripts = join(import.meta.dirname, '..');

export const ISSUE = {
  id: 'I_142',
  number: 142,
  title: 'Issue de teste',
  state: 'OPEN',
  url: 'https://github.com/Proviziona/proviziona/issues/142',
  labels: ['enhancement', 'area: app', 'priority: next', 'epic'].map((name) => ({ name })),
  milestone: { title: 'v0.1' },
};

// "Riscos" não existe no modelo real: as seções têm de vir do arquivo.
const MODELO = '## Problema\n\nDescreva.\n\n## Riscos\n\nListe.\n\n## Checklist\n\n- [ ] Item.\n';
export const CORPO = '## Problema\n\nFalta algo. Closes #1421\n\n## Riscos\n\nNenhum.\n\n## Checklist\n\n- [ ] Item.\n';

/**
 * Cria um repositório com `origin`, na branch feat/teste, e os scripts reais.
 * O Git é de verdade; o Docker e o GitHub são falsos. O PATH não tem o Node,
 * porque ele não faz parte do que os scripts podem usar no computador.
 */
export function criarAmbiente(t) {
  const base = mkdtempSync(join(tmpdir(), 'scripts-dev-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const repo = join(base, 'repo');
  const falso = join(base, 'falso');
  for (const pasta of ['repo', 'falso/criados', 'home', 'tmp', 'run']) mkdirSync(join(base, pasta), { recursive: true });
  const env = {
    PATH: `${join(import.meta.dirname, 'falsos')}:/usr/bin:/bin`,
    HOME: join(base, 'home'),
    TMPDIR: join(base, 'tmp'),
    XDG_RUNTIME_DIR: join(base, 'run'),
    LANG: 'C.UTF-8',
    GH_TOKEN: 'ghs_segredo',
    GIT_AUTHOR_NAME: 'Teste',
    GIT_AUTHOR_EMAIL: 'teste@example.com',
    GIT_COMMITTER_NAME: 'Teste',
    GIT_COMMITTER_EMAIL: 'teste@example.com',
    FALSO: falso,
  };

  const git = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8', stdio: 'pipe' }).trim();
  const escrever = (arquivo, texto) => {
    mkdirSync(dirname(join(repo, arquivo)), { recursive: true });
    writeFileSync(join(repo, arquivo), texto);
  };
  const commitar = (arquivo, texto = `${Math.random()}\n`) => {
    escrever(arquivo, texto);
    git('add', '--all');
    git('commit', '--quiet', '--message', 'test: muda um arquivo');
  };
  const gravarGithub = (dados) => writeFileSync(join(falso, 'github.json'), JSON.stringify(dados));

  cpSync(pastaDosScripts, join(repo, 'tools/dev'), { recursive: true });
  escrever('.gitignore', 'node_modules/\nvendor/\ndist/\n');
  escrever('.github/PULL_REQUEST_TEMPLATE.md', MODELO);
  escrever('.github/workflows/ci.yml', 'name: CI\n');
  escrever('apps/web/package.json', '{"devDependencies":{"@playwright/test":"1.66.1"}}\n');
  escrever('apps/web/package-lock.json', '{}\n');
  escrever('server/composer.json', '{}\n');
  escrever('server/Dockerfile', 'FROM scratch\n');
  escrever('server/tests/imagem.sh', '#!/bin/sh\nexec docker build imagem.sh\n');
  chmodSync(join(repo, 'server/tests/imagem.sh'), 0o755);
  escrever('tools/agentes/tests/agentes.test.mjs', '');
  escrever('docs/guia.md', 'Guia\n');
  gravarGithub({ issues: [ISSUE], prs: [] });

  git('init', '--quiet', '--initial-branch', 'main');
  git('init', '--quiet', '--bare', join(base, 'origin.git'));
  git('remote', 'add', 'origin', join(base, 'origin.git'));
  git('add', '--all');
  git('commit', '--quiet', '--message', 'chore: cria o repositório');
  git('push', '--quiet', 'origin', 'main');
  git('switch', '--quiet', '--create', 'feat/teste');

  const caminho = (script) => join(repo, 'tools/dev', script);
  const resultado = ({ status, stdout, stderr }) => ({ status, saida: stdout + stderr });
  const verificar = (args = [], extra = {}) =>
    resultado(spawnSync('bash', [caminho('verificar.sh'), ...args], { cwd: repo, env: { ...env, ...extra }, encoding: 'utf8', timeout: 60_000 }));
  const abrirPr = ({ corpo = CORPO, args = ['142', '--titulo', 'feat: adiciona algo'], opcoes = [], extra = {} } = {}) => {
    const arquivo = join(base, 'pr.md');
    writeFileSync(arquivo, corpo);
    return resultado(
      spawnSync('bash', [caminho('abrir-pr.sh'), ...args, '--corpo', arquivo, ...opcoes], { cwd: repo, env: { ...env, ...extra }, encoding: 'utf8', timeout: 60_000 }),
    );
  };
  const executar = (script, args, extra = {}) =>
    resultado(spawnSync('bash', [caminho(script), ...args], { cwd: repo, env: { ...env, ...extra }, encoding: 'utf8', timeout: 60_000 }));
  /** Inicia o verificar.sh em um grupo de processos próprio, como em um terminal. */
  const iniciarVerificar = (args = [], extra = {}) => {
    const processo = spawn('bash', [caminho('verificar.sh'), ...args], { cwd: repo, env: { ...env, ...extra }, detached: true, stdio: 'ignore' });
    const fim = new Promise((ok) => processo.on('exit', (codigo, sinal) => ok(sinal ?? codigo)));
    // Um processo que sobrasse impediria o node --test de terminar.
    t.after(() => processo.exitCode ?? processo.signalCode ?? process.kill(-processo.pid, 'SIGKILL'));
    return { fim, interromper: () => process.kill(-processo.pid, 'SIGINT') };
  };

  const registros = () => {
    const arquivo = join(falso, 'docker.jsonl');
    return existsSync(arquivo) ? readFileSync(arquivo, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
  };
  return {
    base,
    repo,
    env,
    git,
    escrever,
    commitar,
    gravarGithub,
    verificar,
    abrirPr,
    executar,
    iniciarVerificar,
    registros,
    /** Chamadas do Docker que executam algo. */
    execucoes: () => registros().filter(({ args }) => ['run', 'exec', 'build'].includes(args?.[0])),
    criados: () => readdirSync(join(falso, 'criados')),
    prs: () => JSON.parse(readFileSync(join(falso, 'github.json'), 'utf8')).prs,
    issue: () => JSON.parse(readFileSync(join(falso, 'github.json'), 'utf8')).issues[0],
    enviado: (branch = 'feat/teste') => git('ls-remote', 'origin', `refs/heads/${branch}`).split('\t')[0],
  };
}

/** Partes com resultado na saída do verificar.sh, por exemplo { agentes: ['passou'] }. */
export function resultados(saida) {
  const partes = {};
  for (const [, resultado, parte] of saida.matchAll(/^(passou|falhou)\s+(segredos|app|servidor|agentes|dev)\b/gm)) (partes[parte] ??= []).push(resultado);
  return partes;
}
