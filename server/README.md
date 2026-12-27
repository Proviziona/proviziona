# Servidor

API do Proviziona, em PHP com o framework Elavora. É a mesma na Proviziona Cloud e no self-host. O app não precisa dela para as funções locais.

Hoje existe só a fundação: a API sobe em container e responde em `/health`. Contas ([#17](https://github.com/Proviziona/proviziona/issues/17)), schema do banco ([#48](https://github.com/Proviziona/proviziona/issues/48)) e sincronização vêm depois.

## Subir

É preciso ter o Docker com Compose 2.24 ou mais recente. Dentro de `server/`:

```bash
docker compose -f docker-compose.yml -f core/compose/postgresql.yml up --build
```

O comando sobe a API e um PostgreSQL de desenvolvimento. Em outro terminal:

```bash
curl http://localhost:8080/health
```

A resposta é `{"status":"ok"}`. Ela mostra que a API está no ar, não que o banco funciona.

- As portas ficam acessíveis só no próprio computador (`127.0.0.1`).
- O log sai em stdout. Para ler: `docker compose logs api`.
- Um erro 500 responde só `Internal Server Error` e um `request_id`. O log traz o mesmo `request_id`, a classe da exceção, o arquivo e a linha. A mensagem da exceção fica fora, porque pode conter dado pessoal.
- A API não roda como root e só grava em `storage/`. O conteúdo dessa pasta some com o container.
- A imagem usa o servidor embutido do PHP, próprio para desenvolvimento. A imagem de produção é da [#55](https://github.com/Proviziona/proviziona/issues/55).

## Configurar

A configuração vem de variáveis de ambiente. Para mudar um valor, copie `.env.example` para `.env`, que fica fora do Git e da imagem.

| Variável | Padrão no Compose de desenvolvimento | Uso |
|---|---|---|
| `APP_PORT` | `8080` | Porta da API no computador |
| `APP_DEBUG` | `false` | Mostra o motivo dos erros 500 na resposta. Não ligar em produção |
| `LOG_DRIVER` | `stdout` | Destino do log. Vazio também vale `stdout`; outro destino exige instalar o pacote dele |
| `DB_DRIVER` | `postgresql` | Liga a conexão com o banco. Vazio, a API sobe sem banco |
| `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` | Banco de desenvolvimento | Conexão com o PostgreSQL |

O arquivo `core/compose/postgresql.yml` define as variáveis `DB_*` do banco de desenvolvimento, e elas valem mais que as do `.env`. A senha dele serve só para uso local. Nunca coloque uma senha real no repositório.

## Verificar

Na raiz do repositório:

```bash
docker build --target dependencies --tag proviziona-servidor server
docker run --rm --user "$(id -u):$(id -g)" -e COMPOSER_HOME=/tmp/composer -v "$PWD/server:/app" proviziona-servidor \
  sh -c 'composer install && composer check'
server/tests/imagem.sh
```

- `composer check` executa lint, testes e análise com o PHPStan, no mesmo PHP da imagem da API.
- `imagem.sh` confere a imagem e as portas do Compose: `/health` sem banco, API sem root, extensão PostgreSQL, falha ao iniciar e portas só em `127.0.0.1`. Precisa de `jq`.
- Na CI, o job `Verificar servidor` de [`ci.yml`](../.github/workflows/ci.yml) executa as mesmas verificações em todo PR.

## Desenvolver

- As rotas seguem a convenção `/controller/action`: `/health/show` chega a `HealthController::show`. Outros endereços, como `/health`, são registrados em `app/Http/HttpRoutes.php`.
- Extensões próprias entram na lista `extensions` de `core/bootstrap/app.php`. As escolhidas por variável de ambiente, como banco e log, são registradas pelo framework.
- `worker.php` e `app/Worker/` são a base para filas e ainda não são usados: dependem do pacote `elavora/api-queue-worker`, que não está instalado.
- As versões das dependências ficam no `composer.lock`. Para mudá-las, use `composer require` ou `composer update` e revise o arquivo.

O restante está na documentação do Elavora: [inicialização e variáveis de ambiente](https://github.com/Elavora/api-framework/blob/main/docs/BOOTSTRAP.md), [rotas](https://github.com/Elavora/api-framework/blob/main/docs/ROTEAMENTO.md), [serviços em controllers](https://github.com/Elavora/api-framework/blob/main/docs/INJECAO-EM-CONTROLLERS.md) e [guia do skeleton](https://github.com/Elavora/api-skeleton/blob/main/docs/USO.md).

## O que veio do Elavora

- A base é o [Elavora API Skeleton](https://github.com/Elavora/api-skeleton). O commit que o incorporou traz os arquivos sem alteração e informa a versão; as adaptações estão nos commits seguintes. O skeleton não envia atualizações.
- O comportamento da API vem do [Elavora API Framework](https://github.com/Elavora/api-framework), atualizado pelo Composer.
- O acesso ao banco usa a extensão [Elavora API Database PostgreSQL](https://github.com/Elavora/api-database-postgresql).
- Não foram mantidos os workflows, o Dependabot, o Dev Container, os guias e os arquivos de MySQL, Redis e APCu do skeleton. A CI e o Dependabot do repositório já cobrem o servidor.

## Licença

O servidor segue a [licença do repositório](../LICENSE). O código do Elavora usa a licença MIT; os pacotes instalados pelo Composer trazem o próprio aviso.
