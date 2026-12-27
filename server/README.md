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
- A imagem usa o servidor embutido do PHP, próprio para desenvolvimento. A imagem de produção é da [#55](https://github.com/Proviziona/proviziona/issues/55).

## Configurar

A configuração vem de variáveis de ambiente. Para mudar um valor, copie `.env.example` para `.env`, que fica fora do Git e da imagem.

| Variável | Padrão no Compose de desenvolvimento | Uso |
|---|---|---|
| `APP_PORT` | `8080` | Porta da API no computador |
| `APP_DEBUG` | `false` | Mostra o motivo dos erros 500 na resposta. Não ligar em produção |
| `LOG_DRIVER` | `stdout` | Destino do log. Sem ele, um erro 500 não deixa rastro |
| `DB_DRIVER` | `postgresql` | Banco do servidor |
| `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` | Banco de desenvolvimento | Conexão com o PostgreSQL |

O arquivo `core/compose/postgresql.yml` define as variáveis `DB_*` do banco de desenvolvimento, e elas valem mais que as do `.env`. A senha dele serve só para uso local. Nunca coloque uma senha real no repositório.

## Verificar

Na raiz do repositório:

```bash
docker run --rm --user "$(id -u):$(id -g)" -e COMPOSER_HOME=/tmp/composer -v "$PWD/server:/app" -w /app composer:2 \
  sh -c 'composer install --ignore-platform-req=ext-pdo_pgsql && composer check'
```

`composer check` executa lint, testes e análise com o PHPStan. A opção `--ignore-platform-req` é necessária porque a imagem do Composer não tem a extensão PostgreSQL do PHP; a imagem da API tem.

## O que veio do Elavora

- A base é o [Elavora API Skeleton](https://github.com/Elavora/api-skeleton). O commit que o incorporou traz os arquivos sem alteração e informa a versão; as adaptações estão nos commits seguintes. O skeleton não envia atualizações.
- O comportamento da API vem do [Elavora API Framework](https://github.com/Elavora/api-framework), atualizado pelo Composer.
- O acesso ao banco usa a extensão [Elavora API Database PostgreSQL](https://github.com/Elavora/api-database-postgresql).
- Workflows, Dependabot e Dev Container do skeleton não foram mantidos: o repositório tem os próprios.

## Licença

O servidor segue a [licença do repositório](../LICENSE). O código do Elavora usa a licença MIT, e os avisos dele são mantidos.
