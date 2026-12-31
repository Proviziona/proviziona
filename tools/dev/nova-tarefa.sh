#!/usr/bin/env bash
# Cria a branch e a worktree de uma issue. Uso: nova-tarefa.sh ISSUE TIPO/NOME [--base BRANCH]. Veja README.md.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/comum.sh"

uso() { echo "Uso: $0 ISSUE TIPO/NOME [--base BRANCH]" >&2; exit 2; }

issue='' branch='' base=main
while [ $# -gt 0 ]; do
  case $1 in
    --base) [[ $# -ge 2 && -n $2 ]] || uso; base=$2; shift ;;
    -*) uso ;;
    *) if [ -z "$issue" ]; then issue=$1; elif [ -z "$branch" ]; then branch=$1; else uso; fi ;;
  esac
  shift
done
[[ $issue =~ ^[1-9][0-9]*$ && -n $branch ]] || uso
[[ ${PROVIZIONA_WORKTREES:-/} == /* ]] || recusar 'PROVIZIONA_WORKTREES precisa ser um caminho completo'
[[ $branch =~ ^($tipos)/[a-z0-9]+(-[a-z0-9]+)*$ ]] || recusar 'a branch precisa ter o formato "tipo/nome-curto", com um dos tipos do README.md'

dados=$(gh issue view "$issue" --json id,state,url) || recusar "não foi possível ler a issue #$issue"
jq -e '.state == "OPEN" and (.url | contains("/issues/"))' <<<"$dados" >/dev/null || recusar "a #$issue não é uma issue aberta"

# A primeira worktree da lista é a pasta principal.
principal=$(git worktree list --porcelain | sed -n '1s/^worktree //p')
pasta=${PROVIZIONA_WORKTREES:-$(dirname "$principal")/worktrees}/${branch#*/}
[ ! -e "$pasta" ] || recusar "a pasta $pasta já existe"
if git show-ref --verify --quiet "refs/heads/$branch"; then recusar "a branch $branch já existe aqui"; fi
remota=$(git ls-remote origin "refs/heads/$branch") || parar 'Não foi possível consultar a branch no GitHub.'
[ -z "$remota" ] || recusar "a branch $branch já existe no GitHub"
git fetch --quiet origin "+refs/heads/$base:refs/remotes/origin/$base" || recusar "não foi possível baixar a base $base"

mkdir -p "$(dirname "$pasta")"
git worktree add --quiet --no-track -b "$branch" "$pasta" "refs/remotes/origin/$base" || parar 'A worktree não foi criada.'
echo "$pasta"

faltou=()
gh api graphql -f issue="$(jq -r .id <<<"$dados")" -f status="$em_andamento" -f query='
  mutation($issue: ID!, $status: ID!) { setIssueStatus(input: { issueId: $issue, statusId: $status }) { clientMutationId } }' \
  >/dev/null || faltou+=('pôr em In progress')
gh issue edit "$issue" --add-assignee ScriptPlayerAgent >/dev/null || faltou+=('pôr a ScriptPlayerAgent como responsável')
[ ${#faltou[@]} -eq 0 ] || parar "A worktree está pronta, mas faltou na issue #$issue: $(printf '%s; ' "${faltou[@]}" | sed 's/; $//')."
