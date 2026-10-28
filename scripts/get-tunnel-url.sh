#!/usr/bin/env bash
set -euo pipefail

# Optional flag: pass --enable-override or --disable-override to toggle features.allowServerUrlOverride
OVERRIDE_FLAG=""
if [[ "${1:-}" == "--enable-override" ]]; then
  OVERRIDE_FLAG="true"
elif [[ "${1:-}" == "--disable-override" ]]; then
  OVERRIDE_FLAG="false"
fi

# 1. Ensure local .env exists (gitignored) and auto-populate PUBLIC_ID_SALT if blank
if [ ! -f .env ]; then
  echo "Creating local .env from .env.example..."
  cp .env.example .env
fi

if grep -q "PUBLIC_ID_SALT=replace-with" .env 2>/dev/null; then
  RAND_SALT=$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | xxd -p -c 64)
  sed -i.bak "s/PUBLIC_ID_SALT=.*/PUBLIC_ID_SALT=${RAND_SALT}/" .env && rm -f .env.bak
fi

# 2. Ensure Docker Compose stack (postgres + game-server + cloudflared tunnel) is running
if ! docker ps --format '{{.Names}}' | grep -q '^flip7-tunnel$'; then
  echo "Starting Flip 7 stack (PostgreSQL + Game Server + Cloudflare Tunnel)..."
  docker compose up -d --build
fi

# 3. Poll flip7-tunnel logs until the ephemeral Quick Tunnel URL appears
echo "Waiting for active Cloudflare Quick Tunnel URL..."
TUNNEL_URL=""
for _ in {1..30}; do
  TUNNEL_URL=$(docker logs flip7-tunnel 2>&1 | grep -oE 'https://[a-zA-Z0-9-]+\.trycloudflare\.com' | tail -n 1 || true)
  if [ -n "$TUNNEL_URL" ]; then
    break
  fi
  sleep 1
done

if [ -z "$TUNNEL_URL" ]; then
  echo "Error: Could not detect Cloudflare Quick Tunnel URL. Check 'docker logs flip7-tunnel'." >&2
  exit 1
fi

# 4. Write the active serverUrl (and optional feature flag) into client/public/assets/runtime-config.json
#    while keeping Firebase keys strictly on the backend server (.env).
TUNNEL_URL="$TUNNEL_URL" OVERRIDE_FLAG="$OVERRIDE_FLAG" python3 - <<'PYTHON'
import json
import os
from pathlib import Path

path = Path('client/public/assets/runtime-config.json')
path.parent.mkdir(parents=True, exist_ok=True)
if path.exists():
    with path.open(encoding='utf-8') as source:
        config = json.load(source)
else:
    config = {'features': {'allowServerUrlOverride': False}}
config['serverUrl'] = os.environ['TUNNEL_URL']
features = config.setdefault('features', {})
flag = os.environ['OVERRIDE_FLAG']
if flag in ('true', 'false'):
    features['allowServerUrlOverride'] = flag == 'true'
config.pop('firebase', None)
path.write_text(json.dumps(config, indent=2) + '\n', encoding='utf-8')
PYTHON

echo ""
echo "=================================================================="
echo "Flip 7 Authoritative Backend is LIVE!"
echo "Tunnel Endpoint : ${TUNNEL_URL}"
echo "Updated Config  : client/public/assets/runtime-config.json"
echo "=================================================================="


