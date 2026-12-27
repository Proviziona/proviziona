import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createPublicKey, createVerify, generateKeyPairSync } from 'node:crypto';
import { chmodSync, existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { criarServidor } from '../src/criar.mjs';
import { gerarJwt, gerarToken, situacao } from '../src/github.mjs';
import { lerManifesto, PAPEIS } from '../src/papeis.mjs';

const { privateKey: pem, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const pasta = () => mkdtempSync(join(tmpdir(), 'agentes-'));
const resposta = (status, corpo) => new Response(JSON.stringify(corpo), { status });

function github({ papel = 'docs', selecao = 'selected', repos = ['proviziona'], permissoes, dono = 'Proviziona', conversao = 201, instalado = true } = {}) {
  const chamadas = [];
  const fetch = async (url, { method = 'GET', headers = {}, body } = {}) => {
    const caminho = new URL(url).pathname;
    chamadas.push({ caminho, method, headers, body: body && JSON.parse(body) });
    const permissions = permissoes ?? lerManifesto(papel).default_permissions;
    if (caminho.endsWith('/conversions'))
      return resposta(conversao, { id: 7, slug: `proviziona-${papel}`, owner: { login: dono }, permissions, pem, client_secret: 'segredo-cliente', webhook_secret: 'segredo-webhook' });
    if (caminho === '/repos/Proviziona/proviziona/installation')
      return instalado ? resposta(200, { id: 9, repository_selection: selecao, permissions }) : resposta(404, {});
    if (caminho === '/app/installations/9/access_tokens') return resposta(201, { token: 'ghs_teste' });
    if (caminho === '/installation/repositories') return resposta(200, { total_count: repos.length, repositories: repos.map((name) => ({ name })) });
    if (caminho.startsWith('/users/')) return resposta(200, { id: 55, login: `proviziona-${papel}[bot]` });
    return resposta(500, {});
  };
  return { fetch, chamadas };
}

function comApp(papel = 'docs') {
  const dir = pasta();
  writeFileSync(join(dir, `${papel}.pem`), pem, { mode: 0o600 });
  writeFileSync(join(dir, 'apps.json'), JSON.stringify({ [papel]: { id: 7, slug: `proviziona-${papel}` } }));
  return dir;
}

async function comServidor(opcoes, usar) {
  const servidor = criarServidor(opcoes);
  await new Promise((pronto) => servidor.listen(0, '127.0.0.1', pronto));
  const { port } = servidor.address();
  const { request } = await import('node:http');
  const abrir = (path, host = 'localhost:8765') =>
    new Promise((ok, erro) => {
      request({ port, path, headers: { host } }, (r) => {
        let texto = '';
        r.on('data', (d) => (texto += d)).on('end', () => ok({ status: r.statusCode, headers: r.headers, texto }));
      }).on('error', erro).end();
    });
  try {
    await usar(abrir);
  } finally {
    servidor.close();
  }
}
const estadoDe = (html, papel) => html.match(new RegExp(`data-papel="${papel}"[^]*?state=([0-9a-f]+)`))[1];

test('há sete papéis, com apps privados, sem webhook e com as permissões mínimas', () => {
  assert.deepEqual(PAPEIS, ['docs', 'testes', 'dev', 'revisao', 'acessibilidade', 'seguranca', 'manutenibilidade']);
  for (const papel of PAPEIS) {
    const m = lerManifesto(papel);
    assert.equal(m.name, `proviziona-${papel}`);
    assert.ok(m.name.length <= 34);
    assert.equal(m.public, false);
    assert.equal(m.hook_attributes.active, false);
    const p = m.default_permissions;
    for (const proibida of ['administration', 'secrets', 'workflows', 'actions']) assert.equal(p[proibida], undefined);
    assert.equal(p.contents, ['docs', 'testes', 'dev'].includes(papel) ? 'write' : 'read');
    assert.equal(p.pull_requests, ['docs', 'testes'].includes(papel) ? 'read' : 'write');
    const escritas = Object.keys(p).filter((k) => p[k] !== 'read');
    assert.ok(escritas.every((k) => ['contents', 'pull_requests'].includes(k)));
  }
  assert.throws(() => lerManifesto('../docs'), /Papel desconhecido/);
});

test('manutenibilidade tem as mesmas permissões de revisao', () => {
  assert.deepEqual(lerManifesto('manutenibilidade').default_permissions, lerManifesto('revisao').default_permissions);
});

test('todo papel tem um nome de exibição próprio na página', async () => {
  await comServidor({ dir: pasta(), porta: 8765, fetch: github().fetch }, async (abrir) => {
    const { texto } = await abrir('/');
    assert.doesNotMatch(texto, /undefined/);
    const nomes = [...texto.matchAll(/<li data-papel="([^"]+)"><p><strong>([^<]+)<\/strong>/g)];
    assert.deepEqual(nomes.map(([, papel]) => papel), PAPEIS);
    assert.equal(new Set(nomes.map(([, , nome]) => nome)).size, PAPEIS.length);
  });
});

test('agente.sh aceita os mesmos papéis de papeis.mjs', () => {
  const script = new URL('../agente.sh', import.meta.url).pathname;
  const { status, stderr } = spawnSync('bash', [script, 'inexistente', 'true'], { encoding: 'utf8' });
  assert.equal(status, 2);
  assert.deepEqual(stderr.trim().split('Use um destes: ')[1]?.split(' '), PAPEIS);
});

test('o JWT é assinado pela chave do app e expira em menos de dez minutos', () => {
  const [c, d, a] = gerarJwt(7, pem, 1_000_000).split('.');
  assert.ok(createVerify('RSA-SHA256').update(`${c}.${d}`).verify(createPublicKey(publicKey), a, 'base64url'));
  const dados = JSON.parse(Buffer.from(d, 'base64url'));
  assert.equal(dados.iss, '7');
  assert.ok(dados.iat < 1000 && dados.exp - 1000 < 600);
});

test('o token vale só para o repositório proviziona e traz a identidade do app', async () => {
  const { fetch, chamadas } = github();
  assert.deepEqual(await gerarToken('docs', comApp(), fetch), { token: 'ghs_teste', login: 'proviziona-docs[bot]', id: 55 });
  assert.deepEqual(chamadas.find((c) => c.caminho.endsWith('/access_tokens')).body, { repositories: ['proviziona'] });
});

test('explica quando o app não foi criado ou instalado', async () => {
  await assert.rejects(gerarToken('docs', pasta(), github().fetch), /ainda não foi criado/);
  await assert.rejects(gerarToken('docs', comApp(), github({ instalado: false }).fetch), /não está instalado/);
});

test('a situação acusa repositórios a mais e permissões diferentes', async () => {
  assert.equal((await situacao('docs', pasta(), github().fetch)).estado, 'criar');
  assert.equal((await situacao('docs', comApp(), github({ instalado: false }).fetch)).estado, 'instalar');
  assert.equal((await situacao('docs', comApp(), github().fetch)).estado, 'pronto');
  assert.match((await situacao('docs', comApp(), github({ selecao: 'all' }).fetch)).detalhe, /todos os repositórios/);
  assert.match((await situacao('docs', comApp(), github({ repos: ['proviziona', 'site'] }).fetch)).detalhe, /site/);
  assert.match((await situacao('docs', comApp(), github({ permissoes: { metadata: 'read', contents: 'write' } }).fetch)).detalhe, /permissões/i);
});

test('cria o app e guarda só o necessário, com acesso restrito', async () => {
  const dir = pasta();
  const { fetch, chamadas } = github();
  await comServidor({ dir, porta: 8765, fetch }, async (abrir) => {
    const pagina = await abrir('/');
    assert.match(pagina.texto, /organizations\/Proviziona\/settings\/apps\/new\?state=/);
    assert.match(pagina.texto, /http:\/\/localhost:8765\/callback/);
    const state = estadoDe(pagina.texto, 'docs');
    const volta = await abrir(`/callback?code=abc123&state=${state}`);
    assert.equal(volta.status, 303);
    assert.equal(chamadas[0].caminho, '/app-manifests/abc123/conversions');
    assert.equal(readFileSync(join(dir, 'docs.pem'), 'utf8'), pem);
    assert.equal(statSync(join(dir, 'docs.pem')).mode & 0o777, 0o600);
    const apps = readFileSync(join(dir, 'apps.json'), 'utf8');
    assert.deepEqual(JSON.parse(apps), { docs: { id: 7, slug: 'proviziona-docs' } });
    assert.doesNotMatch(apps + (await abrir('/')).texto, /segredo-|PRIVATE KEY|ghs_/);
    assert.equal((await abrir(`/callback?code=abc123&state=${state}`)).status, 400);
  });
});

test('recusa retorno forjado, outro endereço e app de outro dono', async () => {
  const dir = pasta();
  await comServidor({ dir, porta: 8765, fetch: github({ dono: 'outra' }).fetch }, async (abrir) => {
    assert.equal((await abrir('/callback?code=abc&state=errado')).status, 400);
    assert.equal((await abrir('/', 'malicioso.example')).status, 403);
    const state = estadoDe((await abrir('/')).texto, 'docs');
    assert.equal((await abrir(`/callback?code=../x&state=${state}`)).status, 400);
    assert.equal((await abrir(`/callback?code=abc&state=${state}`)).status, 502);
    assert.ok(!existsSync(join(dir, 'docs.pem')));
  });
});

test('uma falha do GitHub permite tentar de novo', async () => {
  const dir = pasta();
  let falhar = true;
  const fetch = (...a) => github({ conversao: falhar ? 500 : 201 }).fetch(...a);
  await comServidor({ dir, porta: 8765, fetch }, async (abrir) => {
    const state = estadoDe((await abrir('/')).texto, 'docs');
    assert.equal((await abrir(`/callback?code=abc&state=${state}`)).status, 502);
    falhar = false;
    assert.equal((await abrir(`/callback?code=abc&state=${state}`)).status, 303);
  });
});

test('agente.sh usa a identidade só no comando e recusa aprovar, mergear e enviar à main', () => {
  const bin = pasta();
  writeFileSync(join(bin, 'docker'), "#!/bin/sh\nprintf 'ghs_teste\\nproviziona-docs[bot]\\n55\\n'\n");
  chmodSync(join(bin, 'docker'), 0o755);
  const script = new URL('../agente.sh', import.meta.url).pathname;
  const rodar = (...args) =>
    execFileSync('bash', [script, ...args], { encoding: 'utf8', stdio: 'pipe', env: { PATH: `${bin}:${process.env.PATH}`, HOME: bin } });
  assert.equal(
    rodar('docs', 'sh', '-c', 'echo "$GH_TOKEN|$GIT_AUTHOR_NAME|$GIT_COMMITTER_EMAIL"').trim(),
    'ghs_teste|proviziona-docs[bot]|55+proviziona-docs[bot]@users.noreply.github.com',
  );
  for (const args of [
    ['gh', 'pr', 'merge', '1'],
    ['gh', 'pr', 'review', '1', '--approve'],
    ['gh', 'pr', 'review', '1', '-a'],
    ['git', 'push', 'origin', 'main'],
    ['git', 'push', 'origin', 'HEAD:main'],
    ['git', 'push', 'origin', '+x:refs/heads/main'],
  ])
    assert.throws(() => rodar('docs', ...args), /Recusado/, args.join(' '));
  assert.throws(() => rodar('inexistente', 'true'), /Papel desconhecido/);
});
