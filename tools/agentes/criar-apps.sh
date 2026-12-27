#!/usr/bin/env bash
# Abre a página local de criação dos GitHub Apps. Veja README.md.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/comum.sh"

mkdir -p "$agentes_chaves"
chmod 700 "$agentes_chaves"
agentes_docker rw --name proviziona-agentes -p 127.0.0.1:8765:8765 -- servidor.mjs
