#!/usr/bin/env bash
echo "Fetching active Cloudflare Quick Tunnel URL..."
docker logs flip7-tunnel 2>&1 | grep -oE 'https://[a-zA-Z0-9-]+\.trycloudflare\.com' | tail -n 1
