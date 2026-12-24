#!/usr/bin/env bash
# Builds locally and copies game, relay and config to a server. Nothing is compiled there.
#   PROXY_NETWORK=my_proxy_net deploy/deploy.sh user@host [remote-dir]
set -euo pipefail
host=${1:?usage: PROXY_NETWORK=net deploy/deploy.sh user@host [remote-dir]}
dir=${2:-ticket-game}
net=${PROXY_NETWORK:?name of the docker network your reverse proxy is in}
cd "$(dirname "$0")/.."
out=$(mktemp -d); trap 'rm -rf "$out"' EXIT
npm run build -- --outDir "$out/site" --emptyOutDir
npx rolldown server/relay.ts --platform node --format esm --file "$out/relay.mjs"
cp deploy/docker-compose.yml deploy/Caddyfile "$out/"
printf 'PROXY_NETWORK=%s\n' "$net" > "$out/.env"
chmod -R a+rX "$out"
ssh "$host" "mkdir -p '$dir'"
rsync -rtz --delete "$out/" "$host:$dir/"
ssh "$host" "cd '$dir' && docker compose up -d --force-recreate --wait"
