# Usado pelos outros scripts desta pasta.
raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$raiz"

parar() { echo "$1" >&2; exit 1; }
recusar() { parar "Recusado: $1."; }

# Pasta de cada parte que o verificar.sh confere.
declare -A pastas=([segredos]=. [app]=apps/web [servidor]=server [agentes]=tools/agentes [dev]=tools/dev)

# Tipos de branch, commit e PR.
tipos='feat|fix|docs|test|refactor|chore|ci'

# Status In progress das issues da organização.
em_andamento=IS_kgAE

# Arquivo que existe quando o conteúdo passou no verificar.sh. Uso: registro ARVORE
registro() { echo "${XDG_CACHE_HOME:-$HOME/.cache}/proviziona/verificados/$1"; }
