#!/usr/bin/env bash
# Faz o commit da etapa de um papel. Uso: tools/agentes/agente.sh PAPEL tools/dev/commitar.sh ISSUE
#   "tipo: descrição" [--passam]. Veja README.md.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/comum.sh"

uso() { echo "Uso: $0 ISSUE \"tipo: descrição\" [--passam]" >&2; exit 2; }

issue='' titulo='' passam=''
for argumento in "$@"; do
  case $argumento in
    --passam) passam=1 ;;
    -*) uso ;;
    *) if [ -z "$issue" ]; then issue=$argumento; elif [ -z "$titulo" ]; then titulo=$argumento; else uso; fi ;;
  esac
done
[[ $issue =~ ^[1-9][0-9]*$ && -n $titulo ]] || uso

papel=${GIT_AUTHOR_NAME:-}
papel=${papel#proviziona-}
papel=${papel%\[bot\]}
case ${GIT_AUTHOR_NAME:-} in
  'proviziona-docs[bot]') aceitos=docs ;;
  'proviziona-testes[bot]') aceitos=test ;;
  'proviziona-dev[bot]') aceitos='feat|fix|refactor|chore|ci' ;;
  *) recusar 'execute pelo agente.sh, com o papel docs, testes ou dev' ;;
esac
[[ -z $passam || $papel == testes ]] || recusar '--passam só vale para o papel testes'
[[ $titulo != *$'\n'* && $titulo =~ ^($aceitos)(\([^()]+\))?:\ [^[:space:]] ]] \
  || recusar "o título do papel $papel precisa ter o formato \"tipo: descrição\", com o tipo ${aceitos//|/, }"
branch=$(git branch --show-current)
[[ -n $branch && $branch != main ]] || recusar 'o commit sai em uma branch própria, não na main'

dono() { # ARQUIVO
  case /$1 in
    *.md) echo docs ;;
    */tests/* | */a11y/* | *.test.*) echo testes ;;
    *) echo dev ;;
  esac
}

arquivos=() novos=() outros=() partes=() sem_conferir=()
incluir_parte() { [[ " ${partes[*]} " == *" $1 "* ]] || partes+=("$1"); }
while IFS= read -r -d '' linha; do
  arquivo=${linha:3}
  if [ "$(dono "$arquivo")" != "$papel" ]; then outros+=("$arquivo"); continue; fi
  arquivos+=("$arquivo")
  if [ "${linha:0:2}" = '??' ]; then novos+=("$arquivo"); fi
  case $arquivo in
    apps/web/a11y/*) sem_conferir+=("$arquivo") ;;
    apps/web/*) incluir_parte app ;;
    server/*) incluir_parte servidor ;;
    tools/agentes/*) incluir_parte agentes ;;
    tools/dev/*) incluir_parte dev ;;
    *) sem_conferir+=("$arquivo") ;;
  esac
done < <(git status --porcelain -z --no-renames --untracked-files=all)

if [ ${#outros[@]} -gt 0 ]; then
  echo 'Ficaram de fora, por serem de outro papel:'
  printf '  %s\n' "${outros[@]}"
fi
[ ${#arquivos[@]} -gt 0 ] || recusar "nenhum arquivo alterado é do papel $papel"

if [ "$papel" = testes ]; then
  if [ ${#partes[@]} -gt 0 ]; then
    echo 'Rodando os testes.'
    # Os testes executam código do repositório, que não precisa do token.
    saida=$(env -u GH_TOKEN tools/dev/verificar.sh --testes "${partes[@]}" 2>&1) || true
    echo "$saida"
    if [ -n "$passam" ]; then esperado=passou; else esperado=falhou; fi
    for parte in "${partes[@]}"; do
      if grep -q "^$esperado $parte: testes " <<<"$saida"; then continue; fi
      grep -q "^[a-z]* $parte: testes " <<<"$saida" || recusar "os testes de $parte não chegaram a rodar"
      if [ -n "$passam" ]; then recusar "os testes de $parte falharam"; fi
      recusar "os testes de $parte passaram antes do código. Se for o esperado, use --passam"
    done
  fi
  if [ ${#sem_conferir[@]} -gt 0 ]; then
    echo 'Não conferidos aqui. Os de a11y rodam no verificar.sh:'
    printf '  %s\n' "${sem_conferir[@]}"
  fi
fi

# Só os arquivos do papel entram, mesmo que haja outros já preparados para o commit.
export GIT_LITERAL_PATHSPECS=1
[ ${#novos[@]} -eq 0 ] || git add --intent-to-add -- "${novos[@]}"
printf '%s\0' "${arquivos[@]}" | git commit --quiet --only --pathspec-from-file=- --pathspec-file-nul \
  --message "$titulo" --message "Refs #$issue" || parar 'O commit não foi feito.'
git log -1 --format='%h %an: %s'
