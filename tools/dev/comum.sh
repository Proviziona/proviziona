# Usado pelo verificar.sh e pelo abrir-pr.sh.
raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$raiz"

parar() { echo "$1" >&2; exit 1; }

# Arquivo que existe quando o conteúdo passou no verificar.sh. Uso: registro ARVORE
registro() { echo "${XDG_CACHE_HOME:-$HOME/.cache}/proviziona/verificados/$1"; }
