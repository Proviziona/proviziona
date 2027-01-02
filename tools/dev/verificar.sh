#!/usr/bin/env bash
# Roda as verificações da CI. Uso: verificar.sh [--testes] [--tudo | segredos|app|servidor|agentes|dev ...]. Veja README.md.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/comum.sh"

# Os segredos vêm antes: depois da instalação, a busca também leria os pacotes baixados.
todas=(segredos app servidor agentes dev)
uid=$(id -u)

uso() { echo "Uso: $0 [--testes] [--tudo | ${todas[*]}]" >&2; exit 2; }

pedidas=() testes=''
for argumento in "$@"; do
  case $argumento in
    --testes) testes=1 ;;
    --tudo) pedidas=("${todas[@]}") ;;
    segredos | app | servidor | agentes | dev) pedidas+=("$argumento") ;;
    *) uso ;;
  esac
done
[[ -z $testes || ${#pedidas[@]} -gt 0 ]] || uso

exec 9>"${XDG_RUNTIME_DIR:-/tmp}/proviziona-verificar-$uid.lock"
flock --nonblock 9 || { echo 'Esperando outra verificação terminar.'; flock 9; }

# A pasta padrão fica no disco: em muitos sistemas, /tmp usa a memória.
temporaria=$(mktemp -d -p "${TMPDIR:-/var/tmp}" proviziona-verificar-XXXXXX)
copia=$temporaria/copia
logs=$temporaria/logs
conteiner=proviziona-verificar-$uid
imagem=proviziona-verificar-$uid
falhas=0

limpar() {
  trap '' INT TERM
  docker rm --force "$conteiner" >/dev/null 2>&1 || true
  docker image rm "$imagem:servidor" "$imagem:dev" >/dev/null 2>&1 || true
  rm -rf "$copia" "$temporaria/indice"
  # Os logs só ficam quando algo falhou.
  [ "$falhas" -gt 0 ] || rm -rf "$temporaria"
}
trap limpar EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Verifica uma cópia do que está no repositório agora, inclusive o que não foi commitado.
mkdir "$copia" "$logs"
export GIT_INDEX_FILE=$temporaria/indice
git read-tree HEAD
git add --all
arvore=$(git write-tree)
git checkout-index --all --prefix="$copia/"
unset GIT_INDEX_FILE

mudadas=()
if base=$(git merge-base origin/main HEAD 2>/dev/null); then
  mudou() { ! git diff --quiet --no-renames "$base" "$arvore" -- "$@"; }
  for parte in "${todas[@]}"; do
    if mudou "${pastas[$parte]}" tools/dev .github/workflows/ci.yml; then mudadas+=("$parte"); fi
  done
elif [ $# -eq 0 ]; then
  parar 'Não foi possível comparar com a origin/main. Rode git fetch origin ou informe as partes.'
fi

if [ $# -gt 0 ]; then partes=("${pedidas[@]}"); else partes=("${mudadas[@]}"); fi
escolhida() { [[ " ${partes[*]} " == *" $1 "* ]]; }

etapa() { # PARTE DESCRICAO COMANDO [ARGUMENTOS]
  local parte=$1 descricao=$2 inicio=$SECONDS log codigo=0
  shift 2
  log="$logs/$parte-${descricao// /-}.log"
  "$@" >"$log" 2>&1 || codigo=$?
  # De 125 em diante, o Docker falhou ou o comando foi interrompido: não há resultado.
  [ "$codigo" -lt 125 ] || descricao+=' sem terminar'
  if [ "$codigo" -eq 0 ]; then
    echo "passou $parte: $descricao ($((SECONDS - inicio))s)"
  else
    falhas=$((falhas + 1))
    echo "falhou $parte: $descricao ($((SECONDS - inicio))s)"
    # Na CI não há como abrir o log depois. No computador, saem as linhas dos testes que passaram.
    if [ -n "${CI:-}" ]; then sed 's/^/    /' "$log"; else sed -E '/^ *(✔|✓|ℹ)/d; s/^/    /' "$log" | tail -n 40; fi
    echo "    Log completo: $log"
    return 1
  fi
}

limites=()
if [ -z "${CI:-}" ]; then
  cpus=$(nproc)
  limites=(--cpu-shares 128 --cpus "${VERIFICAR_CPUS:-$((cpus < 3 ? cpus : 3))}")
  renice -n 10 $$ >/dev/null 2>&1 || true
fi

conter() { # REDE PASTA[:ro] OPCOES_E_COMANDO...
  local rede=$1 pasta=$2
  shift 2
  docker run --rm --init --name "$conteiner" --network "$rede" "${limites[@]}" \
    --user "$uid:$(id -g)" --cap-drop ALL --security-opt no-new-privileges --security-opt label=disable \
    --env HOME=/tmp --env NO_COLOR=1 \
    --volume "$copia/$pasta" --workdir /app "$@"
}

verificar_segredos() {
  etapa segredos busca conter none .:/app:ro ghcr.io/gitleaks/gitleaks:v8.30.1 dir --no-banner --no-color --redact --ignore-gitleaks-allow --verbose . || true
}

# Os downloads usam a rede do computador para não criar outra: isso derruba conexões do navegador.
verificar_app() {
  local pasta=apps/web:/app node=node:22-bookworm-slim playwright
  playwright=$(jq --raw-output '.devDependencies["@playwright/test"]' "$copia/apps/web/package.json")
  etapa app instalação conter host "$pasta" "$node" npm ci --ignore-scripts || return 0
  if [ -n "$testes" ]; then
    etapa app testes conter none "$pasta" "$node" npm test || true
    return 0
  fi
  etapa app vulnerabilidades conter host "$pasta" "$node" npm audit --audit-level=high || true
  etapa app assinaturas conter host "$pasta" "$node" npm audit signatures || true
  etapa app check conter none "$pasta" "$node" npm run check || true
  etapa app acessibilidade conter none "$pasta" --ipc=host "mcr.microsoft.com/playwright:v$playwright-noble" npm run test:a11y || true
}

# O imagem.sh roda no computador: vem antes de qualquer contêiner que possa alterar a pasta dele.
# O estágio `dependencies` tem o Composer e o mesmo PHP da imagem final.
verificar_servidor() {
  local pasta=server:/app
  [ -n "$testes" ] || etapa servidor imagem.sh "$copia/server/tests/imagem.sh" || true
  etapa servidor imagem docker build --network host --target dependencies --tag "$imagem:servidor" "$copia/server" || return 0
  # Antes da instalação, que já executa código dos pacotes.
  if [ -z "$testes" ]; then
    etapa servidor vulnerabilidades conter host "$pasta" "$imagem:servidor" composer audit --locked --abandoned=report || true
  fi
  etapa servidor instalação conter host "$pasta" "$imagem:servidor" composer install --no-interaction --no-progress --prefer-dist || return 0
  if [ -n "$testes" ]; then
    etapa servidor testes conter none "$pasta" "$imagem:servidor" composer test || true
    return 0
  fi
  etapa servidor check conter none "$pasta" "$imagem:servidor" composer check || true
}

verificar_agentes() {
  etapa agentes testes conter none tools/agentes:/app:ro node:22-bookworm-slim node --test --test-reporter=spec 'tests/*.test.mjs' || true
}

verificar_dev() {
  etapa dev imagem docker build --network host --tag "$imagem:dev" --file "$copia/tools/dev/tests/Dockerfile" "$copia/tools/dev/tests" || return 0
  etapa dev testes conter none tools/dev:/app:ro "$imagem:dev" node --test --test-reporter=spec 'tests/*.test.mjs' || true
}

for parte in "${todas[@]}"; do
  if escolhida "$parte"; then "verificar_$parte"; fi
done
[ "$falhas" -eq 0 ] || parar "$falhas verificação(ões) com falha."

if [ ${#partes[@]} -eq 0 ]; then echo 'Nada mudou em relação à origin/main.'; fi

# O abrir-pr.sh aproveita o resultado só se todas as partes que mudaram passaram em todas as etapas.
[ -z "$testes" ] || exit 0
[ -n "$base" ] || exit 0
for parte in "${mudadas[@]}"; do
  escolhida "$parte" || exit 0
done
mkdir -p "$(dirname "$(registro "$arvore")")"
touch "$(registro "$arvore")"
