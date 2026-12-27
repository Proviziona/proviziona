import { createSign } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lerManifesto, ORG, REPO } from './papeis.mjs';

export async function api(caminho, { token, method = 'GET', body } = {}, fetch = globalThis.fetch) {
  const resposta = await fetch(`https://api.github.com${caminho}`, {
    method,
    headers: {
      accept: 'application/vnd.github+json',
      'user-agent': 'proviziona-agentes',
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  if (!resposta.ok) {
    const erro = new Error(`O GitHub respondeu ${resposta.status} em ${method} ${caminho.replace(/manifests\/[^/]+/, 'manifests/…')}.`);
    erro.status = resposta.status;
    throw erro;
  }
  return resposta.json();
}

export function gerarJwt(appId, pem, agora = Date.now()) {
  const segundos = Math.floor(agora / 1000);
  const codificar = (dados) => Buffer.from(JSON.stringify(dados)).toString('base64url');
  // O início no passado tolera relógios um pouco adiantados.
  const conteudo = `${codificar({ alg: 'RS256', typ: 'JWT' })}.${codificar({
    iat: segundos - 60,
    exp: segundos + 480,
    iss: String(appId),
  })}`;
  return `${conteudo}.${createSign('RSA-SHA256').update(conteudo).sign(pem, 'base64url')}`;
}

export function lerApps(dir) {
  const arquivo = join(dir, 'apps.json');
  return existsSync(arquivo) ? JSON.parse(readFileSync(arquivo, 'utf8')) : {};
}

async function lerInstalacao(papel, dir, fetch) {
  lerManifesto(papel);
  const app = lerApps(dir)[papel];
  const chave = join(dir, `${papel}.pem`);
  if (!app || !existsSync(chave)) return {};
  const jwt = gerarJwt(app.id, readFileSync(chave, 'utf8'));
  try {
    return { app, jwt, instalacao: await api(`/repos/${ORG}/${REPO}/installation`, { token: jwt }, fetch) };
  } catch (erro) {
    if (erro.status === 404) return { app, jwt };
    throw erro;
  }
}

const pedirToken = (jwt, instalacao, body, fetch) =>
  api(`/app/installations/${instalacao.id}/access_tokens`, { token: jwt, method: 'POST', body }, fetch);

export async function gerarToken(papel, dir, fetch) {
  const { app, jwt, instalacao } = await lerInstalacao(papel, dir, fetch);
  if (!app) throw new Error(`O app do papel ${papel} ainda não foi criado. Veja tools/agentes/README.md.`);
  if (!instalacao) throw new Error(`O app ${app.slug} não está instalado em ${ORG}/${REPO}.`);
  const { token } = await pedirToken(jwt, instalacao, { repositories: [REPO] }, fetch);
  const { login, id } = await api(`/users/${encodeURIComponent(`${app.slug}[bot]`)}`, { token }, fetch);
  return { token, login, id };
}

export async function situacao(papel, dir, fetch) {
  const { app, jwt, instalacao } = await lerInstalacao(papel, dir, fetch);
  if (!app) return { estado: 'criar' };
  if (!instalacao) return { estado: 'instalar', slug: app.slug };

  const problemas = [];
  if (instalacao.repository_selection === 'all') {
    problemas.push('está instalado em todos os repositórios; restrinja a proviziona');
  } else {
    const { token } = await pedirToken(jwt, instalacao, undefined, fetch);
    const { repositories } = await api('/installation/repositories?per_page=100', { token }, fetch);
    const extras = repositories.map((r) => r.name).filter((nome) => nome !== REPO);
    if (extras.length) problemas.push(`tem acesso a repositórios a mais: ${extras.join(', ')}`);
  }
  const ordenar = (p) => JSON.stringify(Object.entries({ metadata: 'read', ...p }).sort());
  if (ordenar(instalacao.permissions) !== ordenar(lerManifesto(papel).default_permissions)) {
    problemas.push('tem permissões diferentes das do manifesto');
  }
  return problemas.length
    ? { estado: 'corrigir', slug: app.slug, detalhe: problemas.join('; ') }
    : { estado: 'pronto', slug: app.slug };
}
