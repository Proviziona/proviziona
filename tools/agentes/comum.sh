# Configuração compartilhada pelos scripts dos agentes.
agentes_app="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
agentes_chaves="${PROVIZIONA_AGENTES_DIR:-$HOME/.config/proviziona/agentes}"

# Uso: agentes_docker ro|rw [opções do docker] -- arquivo.mjs [argumentos]
agentes_docker() {
  local acesso=$1 opcoes=()
  shift
  while [ "$1" != -- ]; do opcoes+=("$1"); shift; done
  shift
  docker run --rm --init --read-only --cap-drop ALL --security-opt no-new-privileges --security-opt label=disable \
    --user "$(id -u):$(id -g)" -v "$agentes_app:/app:ro" -v "$agentes_chaves:/chaves:$acesso" "${opcoes[@]}" \
    node:22-bookworm-slim node "/app/src/$1" "${@:2}"
}
