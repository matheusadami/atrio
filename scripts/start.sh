#!/usr/bin/env bash
# Sobe o Atrio com o Node do .nvmrc, qualquer que seja o Node ativo no shell.
set -eo pipefail
cd "$(dirname "$0")/.."

# O nvm é uma função do shell: num script ele precisa ser carregado antes.
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use

corepack pnpm install --frozen-lockfile
corepack pnpm exec turbo run build
exec corepack pnpm --filter @atrio/server start
