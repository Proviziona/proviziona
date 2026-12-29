import { randomBytes } from 'node:crypto';
import { existsSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { api, lerApps, situacao } from './github.mjs';
import { lerManifesto, ORG, PAPEIS } from './papeis.mjs';

const NOMES = {
  docs: 'Documentação',
  testes: 'Testes',
  dev: 'Desenvolvimento',
  revisao: 'Revisão de código',
  acessibilidade: 'Acessibilidade',
  seguranca: 'Segurança',
  manutenibilidade: 'Manutenibilidade',
};
const escapar = (texto) =>
  String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function pagina(conteudo) {
  return `<!doctype html>
<html lang="pt-BR">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Agentes do Proviziona</title>
<style>
  body { max-width: 720px; margin: 0 auto; padding: 32px 16px; font: 1rem/1.5 system-ui, sans-serif; color: #17211b; background: #f4f1e9; }
  ul { padding: 0; list-style: none; }
  li { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; justify-content: space-between; padding: 16px; margin: 8px 0; border: 1px solid #bdc4bf; border-radius: 12px; background: #fff; }
  p { margin: 0 0 12px; } li p { margin: 0; flex: 1 1 320px; }
  button, .botao { padding: 10px 16px; border: 0; border-radius: 8px; font: inherit; font-weight: 700; color: #fff; background: #17784c; text-decoration: none; cursor: pointer; }
  :focus-visible { outline: 3px solid #17211b; outline-offset: 2px; }
</style>
<main>${conteudo}</main>
</html>`;
}

function linha(papel, atual, state, porta) {
  const manifesto = lerManifesto(papel);
  const slug = escapar(atual.slug ?? manifesto.name);
  let acao;
  if (atual.estado === 'criar') {
    const dados = JSON.stringify({ ...manifesto, redirect_url: `http://localhost:${porta}/callback` });
    acao = `<form method="post" action="https://github.com/organizations/${ORG}/settings/apps/new?state=${state}">
      <input type="hidden" name="manifest" value="${escapar(dados)}">
      <button aria-label="Criar app de ${NOMES[papel]}">Criar app</button></form>`;
  } else if (atual.estado === 'instalar') {
    acao = `<a class="botao" href="https://github.com/apps/${slug}/installations/new" aria-label="Instalar ${slug}">Instalar</a>`;
  } else if (atual.estado === 'corrigir') {
    acao = `<a class="botao" href="https://github.com/organizations/${ORG}/settings/apps/${slug}/installations">Corrigir</a>`;
  } else {
    acao = atual.estado === 'pronto' ? '<strong>Pronto</strong>' : '<strong>Não verificado</strong>';
  }
  const detalhe = atual.detalhe ? `<br><strong>Atenção:</strong> ${escapar(atual.detalhe)}.` : '';
  return `<li data-papel="${papel}"><p><strong>${NOMES[papel]}</strong> (${slug})${detalhe}</p>${acao}</li>`;
}

export function criarServidor({ dir, porta, fetch = globalThis.fetch }) {
  const estados = new Map(PAPEIS.map((papel) => [randomBytes(24).toString('hex'), papel]));
  const stateDe = (papel) => [...estados].find(([, p]) => p === papel)?.[0];
  const gravar = (nome, texto, flag) => writeFileSync(join(dir, nome), texto, { mode: 0o600, flag });

  async function inicio() {
    const linhas = await Promise.all(
      PAPEIS.map(async (papel) => {
        const atual = await situacao(papel, dir, fetch).catch((erro) => ({ estado: 'erro', detalhe: erro.message.replace(/\.$/, '') }));
        return linha(papel, atual, stateDe(papel), porta);
      }),
    );
    return pagina(`<h1>Agentes do Proviziona</h1>
      <p>Em cada papel: crie o app, instale-o somente no repositório <strong>proviziona</strong> e atualize esta página.</p>
      <ul>${linhas.join('')}</ul>`);
  }

  async function concluir(busca) {
    const state = busca.get('state');
    const code = busca.get('code') ?? '';
    const papel = estados.get(state);
    if (!papel || !/^[\w-]+$/.test(code)) return [400, 'Retorno inválido ou já usado.'];
    if (existsSync(join(dir, `${papel}.pem`))) return [409, `Já existe uma chave salva para ${papel}.`];
    let app;
    try {
      app = await api(`/app-manifests/${code}/conversions`, { method: 'POST' }, fetch);
    } catch (erro) {
      return [502, `${erro.message} Recarregue esta página para tentar de novo.`];
    }
    if (app.owner?.login !== ORG) return [502, `O app foi criado fora da organização ${ORG}. Apague-o e crie de novo.`];

    // A chave só pode ser obtida uma vez: ela é gravada antes de tudo.
    gravar(`${papel}.pem`, app.pem, 'wx');
    gravar('apps.json.novo', `${JSON.stringify({ ...lerApps(dir), [papel]: { id: app.id, slug: app.slug } }, null, 2)}\n`);
    renameSync(join(dir, 'apps.json.novo'), join(dir, 'apps.json'));
    estados.delete(state);
    return [303];
  }

  return createServer(async (req, res) => {
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.setHeader('referrer-policy', 'no-referrer');
    res.setHeader('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; form-action https://github.com; frame-ancestors 'none'; base-uri 'none'");
    const responder = (status, texto) => {
      res.statusCode = status;
      res.end(pagina(`<h1>Agentes do Proviziona</h1><p>${escapar(texto)}</p><p><a href="/">Voltar</a></p>`));
    };
    try {
      if (![`localhost:${porta}`, `127.0.0.1:${porta}`].includes(req.headers.host)) return responder(403, 'Endereço não permitido.');
      const url = new URL(req.url, `http://localhost:${porta}`);
      if (req.method !== 'GET') return responder(405, 'Método não permitido.');
      if (url.pathname === '/') return res.end(await inicio());
      if (url.pathname !== '/callback') return responder(404, 'Página não encontrada.');
      const [status, texto] = await concluir(url.searchParams);
      if (status !== 303) return responder(status, texto);
      res.writeHead(303, { location: '/' }).end();
    } catch (erro) {
      console.error(erro.message);
      responder(500, 'Erro inesperado. Veja o terminal.');
    }
  });
}
