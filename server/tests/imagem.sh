#!/usr/bin/env bash
# Verifica a imagem da API e as portas do Compose. Uso: server/tests/imagem.sh
# Precisa de Docker com Compose 2.24 ou mais recente e de jq. Mostra todas as
# falhas antes de sair e apaga o container e a imagem que criou.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

nome="proviziona-imagem-$$"
falhas=0

limpar() {
  docker rm --force --volumes "$nome" "$nome-falha" >/dev/null 2>&1 || true
  docker image rm "$nome" >/dev/null 2>&1 || true
}
trap limpar EXIT

conferir() { # DESCRICAO ESPERADO RECEBIDO
  if [ "$2" = "$3" ]; then
    echo "ok: $1"
  else
    echo "FALHOU: $1. Esperado: '$2'. Recebido: '$3'." >&2
    falhas=$((falhas + 1))
  fi
}

# Ignora o .env de quem executa.
compose() { ELAVORA_ENV_FILE=/dev/null docker compose --env-file /dev/null "$@"; }

conferir_portas() { # DESCRICAO ARQUIVOS_DO_COMPOSE...
  local descricao=$1 argumentos=() arquivo configuracao
  shift
  for arquivo in "$@"; do argumentos+=(-f "$arquivo"); done
  configuracao=$(compose "${argumentos[@]}" config --format json)
  conferir "$descricao publica a porta da API" 8080 \
    "$(jq -r '[.services.api.ports[]?.target] | unique | join(" ")' <<<"$configuracao")"
  conferir "$descricao só publica portas em 127.0.0.1" '' \
    "$(jq -r '[.services | to_entries[] | .key as $servico | .value
      | if .network_mode == "host" then "\($servico) na rede do host"
        else .ports[]? | select(.host_ip != "127.0.0.1")
          | "\($servico) em \(.host_ip // "todas as interfaces"):\(.published // "aleatória")"
        end] | join(", ")' <<<"$configuracao")"
}

conferir_portas 'docker-compose.yml' docker-compose.yml
for modulo in core/compose/*.yml; do
  conferir_portas "docker-compose.yml com $modulo" docker-compose.yml "$modulo"
done

# A rede do host só vale durante o build, para não criar outra.
docker build --quiet --network host --build-arg INSTALL_POSTGRESQL=1 --tag "$nome" . >/dev/null

iniciar() { # CONTAINER OPCOES_DO_DOCKER_RUN...
  local container=$1
  shift
  # Sem rede, nenhum banco fica acessível.
  docker run --detach --name "$container" --network none "$@" "$nome" >/dev/null
}

consultar_health() { # CONTAINER. Mostra o status e o corpo da resposta.
  for _ in $(seq 1 20); do
    if docker exec "$1" php -r '
      $corpo = @file_get_contents("http://127.0.0.1:8080/health", context: stream_context_create(["http" => ["ignore_errors" => true, "timeout" => 5]]));
      $corpo === false and exit(1);
      echo explode(" ", http_get_last_response_headers()[0])[1], " ", $corpo;' 2>/dev/null; then
      return
    fi
    sleep 1
  done
  echo 'sem resposta'
}

iniciar "$nome" --env DB_DRIVER=postgresql --env DB_HOST=banco.invalid
conferir '/health responde sem o banco' '200 {"status":"ok"}' "$(consultar_health "$nome")"
usuario=$(docker exec "$nome" stat -c %u /proc/1 2>/dev/null || echo desconhecido)
conferir 'a API não roda como root' sim \
  "$(case $usuario in 0) echo 'não, UID 0' ;; *[!0-9]*) echo "$usuario" ;; *) echo sim ;; esac)"
conferir 'a imagem tem a extensão pdo_pgsql' pdo_pgsql \
  "$(docker exec "$nome" php -m 2>/dev/null | grep -x pdo_pgsql || true)"
conferir 'a imagem não leva os testes' '' \
  "$(docker exec "$nome" sh -c 'ls -d tests 2>/dev/null' || true)"
conferir 'a resposta não informa a versão do PHP' '' \
  "$(docker exec "$nome" php -r '
    echo implode(PHP_EOL, preg_grep("/^X-Powered-By:/i", get_headers("http://127.0.0.1:8080/health")));' 2>&1 || true)"

# Uma configuração inválida impede a API de iniciar, antes do tratamento de erros dela.
iniciar "$nome-falha" --env DB_DRIVER=invalido
resposta=$(consultar_health "$nome-falha")
conferir 'uma falha ao iniciar responde 500' 500 "${resposta%% *}"
conferir 'uma falha ao iniciar não expõe detalhes' '' "$(grep -E 'DB_DRIVER|\.php' <<<"$resposta" || true)"
conferir 'uma falha ao iniciar aparece no log' sim \
  "$(docker logs "$nome-falha" 2>&1 | grep DB_DRIVER >/dev/null && echo sim || echo não)"

if [ "$falhas" -gt 0 ]; then
  echo "$falhas falha(s). Log da API:" >&2
  docker logs --tail 20 "$nome" >&2 || true
  exit 1
fi
