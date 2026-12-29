#!/usr/bin/env bash
# Abre ou atualiza o PR da branch atual. Uso: tools/agentes/agente.sh dev tools/dev/abrir-pr.sh ISSUE
#   --titulo TITULO --corpo ARQUIVO [--base BRANCH] [--refs] [--label LABEL]... [--pronto] [--simular]. Veja README.md.
set -euo pipefail
pasta_atual=$PWD
source "$(dirname "${BASH_SOURCE[0]}")/comum.sh"

uso() {
  echo "Uso: $0 ISSUE --titulo TITULO --corpo ARQUIVO [--base BRANCH] [--refs] [--label LABEL]... [--pronto] [--simular]" >&2
  exit 2
}

issue='' titulo='' arquivo='' destino='' ligacao=Closes pronto='' simular='' labels=()
while [ $# -gt 0 ]; do
  case $1 in
    --titulo | --corpo | --base | --label)
      [ $# -ge 2 ] || uso
      case $1 in --titulo) titulo=$2 ;; --corpo) arquivo=$2 ;; --base) destino=$2 ;; --label) labels+=("$2") ;; esac
      shift
      ;;
    --refs) ligacao=Refs ;;
    --pronto) pronto=1 ;;
    --simular) simular=1 ;;
    *) [[ -z $issue && $1 =~ ^[1-9][0-9]*$ ]] || uso; issue=$1 ;;
  esac
  shift
done
[[ -n $issue && -n $titulo && -n $arquivo ]] || uso
[[ $arquivo == /* ]] || arquivo=$pasta_atual/$arquivo

# Branch e título.
branch=$(git branch --show-current)
[[ -n $branch && $branch != main ]] || recusar 'o PR sai de uma branch própria, não da main'
[ -z "$(git status --porcelain)" ] || recusar 'há alteração não commitada'
formato="^($tipos)"'(\([^()]+\))?: [^[:space:]]'
[[ $titulo =~ $formato ]] || recusar 'o título precisa ter o formato "tipo: descrição", com um dos tipos do README.md'

# Texto.
corpo=$(tr -d '\r' <"$arquivo") || recusar "não foi possível ler $arquivo"
secoes=$(grep '^## ' .github/PULL_REQUEST_TEMPLATE.md)
while read -r secao; do
  awk -v secao="$secao" '/^## / { dentro = $0 == secao; next } dentro && NF { achou = 1 } END { exit !achou }' <<<"$corpo" \
    || recusar "falta a seção \"$secao\" no texto ou ela está vazia"
done <<<"$secoes"
if grep -qiE 'generated with|co-authored-by' <<<"$corpo"; then recusar 'o texto tem assinatura de IA ou coautoria'; fi

# As mesmas palavras com que o GitHub fecha uma issue.
fecha="\\b(close[sd]?|fix(e[sd])?|resolve[sd]?):? +#$issue\\b"
if [ "$ligacao" = Refs ]; then
  if grep -qiE "$fecha" <<<"$corpo"; then recusar "o texto fecha a #$issue, mas foi usado --refs"; fi
  existente="\\bRefs:? +#$issue\\b"
else
  existente=$fecha
fi
grep -qiE "$existente" <<<"$corpo" || corpo+=$'\n\n'"$ligacao #$issue"

# Issue e PR no GitHub. Uma consulta que falha nunca conta como "não existe".
dados=$(gh issue view "$issue" --json state,url,labels,milestone) || recusar "não foi possível ler a issue #$issue"
jq -e '.state == "OPEN" and (.url | contains("/issues/"))' <<<"$dados" >/dev/null || recusar "a #$issue não é uma issue aberta"
milestone=$(jq -r '.milestone.title // empty' <<<"$dados")
da_issue=$(jq -r '.labels[].name | select(
  IN("bug", "enhancement", "documentation", "security", "type: infrastructure", "type: test") or startswith("area: "))' <<<"$dados")
[ -z "$da_issue" ] || mapfile -t -O "${#labels[@]}" labels <<<"$da_issue"

pr=$(gh pr list --head "$branch" --state open --json url,isDraft,isCrossRepository,reviewRequests,reviews \
  --jq 'map(select(.isCrossRepository | not))[0] // empty') || parar 'Não foi possível consultar os PRs da branch.'
url='' rascunho='' revisor=(--add-reviewer Felipe-Cavalca)
if [ -n "$pr" ]; then
  url=$(jq -r .url <<<"$pr")
  rascunho=$(jq -r 'select(.isDraft) | 1' <<<"$pr")
  # Pedir de novo notificaria quem já foi chamado ou já revisou.
  chamados=$(jq -r '(.reviewRequests[], .reviews[].author) | .login' <<<"$pr")
  if grep -qx Felipe-Cavalca <<<"$chamados"; then revisor=(); fi
fi

# O app dev não pode enviar workflows. Um merge que só traz os da main não é mudança da branch.
commit=$(git rev-parse HEAD)
remoto=$(git ls-remote origin "refs/heads/$branch" | cut -f 1) || parar 'Não foi possível consultar a branch no GitHub.'
if [ -n "$remoto" ] && ! git merge-base --is-ancestor "$remoto" "$commit" 2>/dev/null; then
  recusar 'a branch no GitHub tem commits que não estão aqui'
fi
workflows=$(git rev-list --full-history "$commit" --not origin/main ${remoto:+"$remoto"} -- .github/workflows)
[ -z "$workflows" ] || git diff --quiet origin/main "$commit" -- .github/workflows \
  || recusar 'há mudança em .github/workflows; a ScriptPlayerAgent precisa enviar a branch antes'

if [ -n "$destino" ]; then
  git ls-remote --exit-code origin "refs/heads/$destino" >/dev/null || recusar "a base $destino não foi encontrada no GitHub"
fi

arvore=$(git rev-parse "$commit^{tree}")
if [ -n "$simular" ]; then
  [ -e "$(registro "$arvore")" ] || echo 'Rodaria o verificar.sh.'
  echo "Enviaria a branch $branch e $([ -n "$url" ] && echo "atualizaria $url" || echo 'abriria o PR')."
  printf 'Título: %s\nBase: %s\nLabels: %s\nMilestone: %s\n\n%s\n' "$titulo" "${destino:-$([ -n "$url" ] && echo 'a atual' || echo main)}" "$(IFS=,; echo "${labels[*]}")" "${milestone:-nenhuma}" "$corpo"
  exit 0
fi

if [ ! -e "$(registro "$arvore")" ]; then
  # O verificar.sh executa código do repositório, que não precisa do token.
  env -u GH_TOKEN tools/dev/verificar.sh || parar 'O PR não foi aberto: a verificação falhou.'
  [ -e "$(registro "$arvore")" ] || recusar 'o conteúdo mudou durante a verificação'
fi

git push --quiet origin "$commit:refs/heads/$branch" || parar 'O envio da branch falhou.'

# O modo rascunho só vale na abertura: um PR pronto não volta a rascunho.
if [ -z "$url" ]; then
  opcoes=(--draft)
  rascunho=1
  if [ -n "$pronto" ]; then opcoes=() rascunho=''; fi
  url=$(gh pr create --base "${destino:-main}" --head "$branch" --title "$titulo" --body-file - "${opcoes[@]}" <<<"$corpo") || parar 'O PR não foi aberto.'
elif [[ -n $pronto && -n $rascunho ]]; then
  gh pr ready "$url" >/dev/null || parar "O PR continua em rascunho: $url"
  rascunho=''
fi

campos=(--title "$titulo" --body-file - --add-assignee ScriptPlayerAgent "${revisor[@]}")
for label in "${labels[@]}"; do campos+=(--add-label "$label"); done
[ -z "$destino" ] || campos+=(--base "$destino")
[ -z "$milestone" ] || campos+=(--milestone "$milestone")
gh pr edit "$url" "${campos[@]}" <<<"$corpo" >/dev/null || parar "O PR está aberto, mas faltou preencher os dados. Execute de novo: $url"

echo "$url"
if [ -n "$rascunho" ]; then status='In progress'; else status='In review'; fi
echo "Falta pôr a issue #$issue em $status. A ScriptPlayerAgent faz isso."
