#!/usr/bin/env bash
# Executa um comando com a identidade de um agente, somente durante esse comando.
# Uso: agente.sh PAPEL COMANDO [ARGUMENTOS]. Veja README.md.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/comum.sh"

papeis='docs testes dev revisao acessibilidade seguranca manutenibilidade'
if [ $# -lt 2 ]; then
  echo "Uso: $0 PAPEL COMANDO [ARGUMENTOS]. Papéis: $papeis" >&2
  exit 2
fi
papel=$1
shift
case " $papeis " in *" $papel "*) ;; *) echo "Papel desconhecido: $papel. Use um destes: $papeis" >&2; exit 2 ;; esac

# Evita enganos; a barreira real é a proteção da main.
recusar() { echo "Recusado: agentes não $1." >&2; exit 3; }
case "$*" in
  'gh pr merge'*) recusar 'fazem merge' ;;
  'gh pr review'*) for a in "$@"; do case $a in --approve | -a) recusar 'aprovam pull requests' ;; esac; done ;;
  'git push'*) for a in "$@"; do case $a in main | +main | *:main | *refs/heads/main) recusar 'enviam commits para a main' ;; esac; done ;;
esac

saida=$(agentes_docker ro -- token.mjs "$papel")
{ read -r token; read -r login; read -r id; } <<<"$saida"
email="$id+$login@users.noreply.github.com"

export GH_TOKEN=$token
export GIT_AUTHOR_NAME=$login GIT_AUTHOR_EMAIL=$email GIT_COMMITTER_NAME=$login GIT_COMMITTER_EMAIL=$email
# Vale só para este processo: descarta outras credenciais, a assinatura pessoal e o acesso por SSH.
export GIT_CONFIG_COUNT=5
export GIT_CONFIG_KEY_0=credential.helper GIT_CONFIG_VALUE_0=
export GIT_CONFIG_KEY_1=credential.https://github.com.helper
export GIT_CONFIG_VALUE_1='!f() { [ "$1" = get ] && printf "username=x-access-token\npassword=%s\n" "$GH_TOKEN"; }; f'
export GIT_CONFIG_KEY_2=commit.gpgSign GIT_CONFIG_VALUE_2=false
export GIT_CONFIG_KEY_3=url.https://github.com/.insteadOf GIT_CONFIG_VALUE_3=git@github.com:
export GIT_CONFIG_KEY_4=url.https://github.com/.insteadOf GIT_CONFIG_VALUE_4=ssh://git@github.com/
exec "$@"
