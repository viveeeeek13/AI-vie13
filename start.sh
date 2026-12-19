#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077
if [ ! -f .env ]; then echo "PGPASSWORD=$(openssl rand -hex 24)" > .env; fi
docker compose -p vie13 up -d --wait
sh models.sh
if [ ! -d backEnd/node_modules ] || [ ! -d frontend/node_modules ]; then
 npm ci --prefix backEnd
 npm ci --prefix frontend
fi
npm run build --prefix backEnd
npm run build --prefix frontend
if command -v ollama >/dev/null; then
 export OLLAMA_HOST=127.0.0.1:11439
 if ! curl -fsS http://127.0.0.1:11439/api/tags >/dev/null 2>&1; then
   ollama serve &
   runner=$!
   trap 'kill "$runner" 2>/dev/null || true' EXIT
   sleep 2
 fi
 if ! ollama show gemma3:1b >/dev/null 2>&1; then
   echo 'To enable generation, run OLLAMA_HOST=127.0.0.1:11439 ollama pull gemma3:1b'
 fi
else
 echo 'Install Ollama and gemma3:1b to enable local generation. Vector search works independently.'
fi
node backEnd/dist/workspace.js
