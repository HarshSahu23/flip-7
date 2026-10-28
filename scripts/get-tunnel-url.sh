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
TUNNEL_URL="$TUNNEL_URL" OVERRIDE_FLAG="$OVERRIDE_FLAG" node -e '
  const fs = require("fs");
  const file = "client/public/assets/runtime-config.json";
  let cfg = { serverUrl: "", features: { allowServerUrlOverride: false } };
  try {
    cfg = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {}
  cfg.serverUrl = process.env.TUNNEL_URL;
  cfg.features = cfg.features || { allowServerUrlOverride: false };
  if (process.env.OVERRIDE_FLAG === "true" || process.env.OVERRIDE_FLAG === "false") {
    cfg.features.allowServerUrlOverride = process.env.OVERRIDE_FLAG === "true";
  }
  delete cfg.firebase;
  fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + "\n");
'

echo ""
echo "=================================================================="
echo "Flip 7 Authoritative Backend is LIVE!"
echo "Tunnel Endpoint : ${TUNNEL_URL}"
echo "Updated Config  : client/public/assets/runtime-config.json"
echo "=================================================================="


