#!/usr/bin/env bash
# Compatibilidad con el comando original; conserva el Caddy de la VPS existente.
set -euo pipefail
DOMAIN=${1:?Uso: setup_vps.sh <dominio-existente>}
TRAZAX_SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
TRAZAX_REPO=$(cd -- "$TRAZAX_SCRIPT_DIR/../.." && pwd)
exec bash "$TRAZAX_SCRIPT_DIR/install_existing_vps.sh" "$TRAZAX_REPO" "$DOMAIN"
