#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

usage() {
  cat <<'HELP'
Usage: bash scripts/local-stack.sh [up|stop|down|restart|status|logs|url] [--named|--no-tunnel]
  up          Build/install images and start the full stack (default).
  stop        Stop containers, retaining them and PostgreSQL data.
  down        Remove containers/network, retaining PostgreSQL data.
  restart     Restart existing containers; use up to rebuild changes.
  status      Show container health and URLs.
  logs        Follow logs (Ctrl+C exits without stopping the stack).
  url         Show local and Quick Tunnel URLs.
  --named     Use CLOUDFLARE_TUNNEL_TOKEN and PUBLIC_APP_URL from .env.
  --no-tunnel Run only on localhost and stop any existing tunnel.
Windows: scripts\infra-stack.bat up
HELP
}

action=up
mode=quick
for arg in "$@"; do
  case "$arg" in
    up|stop|down|restart|status|logs|url) action="$arg" ;;
    --named) mode=named ;;
    --no-tunnel) mode=local ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown argument: $arg" >&2; usage; exit 1 ;;
  esac
done

command -v docker >/dev/null || { echo 'Install Docker Engine and Compose in WSL, or enable Docker Desktop WSL integration.' >&2; exit 1; }
docker compose version >/dev/null
docker info >/dev/null 2>&1 || { echo 'Docker is not running. Start Docker Desktop or run: sudo service docker start' >&2; exit 1; }

if [[ ! -f .env ]]; then
  if [[ "$action" != up ]]; then echo 'Run up first to create .env.' >&2; exit 1; fi
  cp .env.example .env
  echo 'Created .env. Add your Firebase credentials there to enable online sign-in.'
fi

if [[ "$action" == up ]]; then
  command -v python3 >/dev/null || { echo 'Install Python 3 in WSL to initialize the local ID salt.' >&2; exit 1; }
  python3 - <<'PY'
from pathlib import Path
import re
import secrets

path = Path('.env')
text = path.read_text(encoding='utf-8')
pattern = r'^PUBLIC_ID_SALT=[^\r\n]*'
match = re.search(pattern, text, re.M)
value = match.group(0).split('=', 1)[1].strip().strip('\"\'') if match else ''
if not value or value.startswith('replace-with'):
    setting = 'PUBLIC_ID_SALT=' + secrets.token_hex(32)
    text = re.sub(pattern, lambda _: setting, text, flags=re.M) if match else text.rstrip() + '\n' + setting + '\n'
    path.write_text(text, encoding='utf-8')
    print('Initialized PUBLIC_ID_SALT in local .env.')
PY
fi

compose=(docker compose --env-file .env -f docker-compose.yml -f compose.local.yml)
if [[ "$mode" == named ]]; then compose+=(-f compose.tunnel.yml); fi
"${compose[@]}" config --quiet
public_url=''
if [[ "$mode" == named ]]; then
  public_url=$("${compose[@]}" config --environment | sed -n 's/^PUBLIC_APP_URL=//p')
  if [[ "$action" == up && ! "$public_url" =~ ^https://[a-zA-Z0-9.-]+(:[0-9]+)?/?$ ]]; then
    echo 'Set PUBLIC_APP_URL to your stable HTTPS frontend origin in .env before using --named.' >&2
    exit 1
  fi
fi

show_urls() {
  local address tunnel_id url started_at
  address=$("${compose[@]}" port client 80 2>/dev/null || true)
  if [[ -n "$address" ]]; then echo "Local game: http://$address (also http://localhost:${address##*:})"; fi
  tunnel_id=$("${compose[@]}" ps -q tunnel)
  if [[ -n "$tunnel_id" ]]; then
    if [[ "$mode" == named ]]; then
      echo "Public game: $public_url"
      return
    fi
    # Ignore URLs from previous runs of the same container after a restart.
    started_at=$(docker inspect --format '{{.State.StartedAt}}' "$tunnel_id")
    url=''
    for _ in {1..15}; do
      url=$(docker logs --since "$started_at" "$tunnel_id" 2>&1 | grep -oE 'https://[a-zA-Z0-9-]+\.trycloudflare\.com' | tail -n 1 || true)
      [[ -n "$url" ]] && break
      sleep 1
    done
    if [[ -n "$url" ]]; then
      echo "Public game: $url"
      echo 'Google sign-in: authorize this frontend hostname in Firebase, or use a stable named tunnel.'
    else
      echo 'Named tunnel: use PUBLIC_APP_URL from .env; Quick Tunnel: run url again if still starting.'
    fi
  fi
}

case "$action" in
  up)
    if [[ "$mode" == local ]]; then
      "${compose[@]}" stop tunnel
      "${compose[@]}" up -d --build --wait --wait-timeout 180 db game-server client
    else
      "${compose[@]}" up -d --build --wait --wait-timeout 180
    fi
    show_urls
    ;;
  stop) "${compose[@]}" stop ;;
  down) "${compose[@]}" down ;;
  restart)
    if [[ "$mode" == local ]]; then
      "${compose[@]}" stop tunnel
      "${compose[@]}" restart db game-server client
    else
      "${compose[@]}" restart
    fi
    show_urls
    ;;
  status) "${compose[@]}" ps; show_urls ;;
  logs) "${compose[@]}" logs --tail 100 -f ;;
  url) show_urls ;;
esac
