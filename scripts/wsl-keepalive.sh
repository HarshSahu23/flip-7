#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
mkdir -p tmp
pid_file=tmp/wsl-keepalive.pid

if [[ "${1:-}" == stop ]]; then
  if [[ -f "$pid_file" ]]; then
    read -r process_id < "$pid_file" || true
    if [[ "${process_id:-}" =~ ^[0-9]+$ && -r "/proc/$process_id/cmdline" ]]; then
      command_line=$(tr '\0' ' ' < "/proc/$process_id/cmdline")
      # A stale PID file must never cause an unrelated process to be stopped.
      if [[ "$command_line" == *'bash scripts/wsl-keepalive.sh'* ]]; then
        kill "$process_id"
      fi
    fi
  fi
  exit 0
fi

exec 9>tmp/wsl-keepalive.lock
flock -n 9 || exit 0
echo "$$" > "$pid_file"
child=''
cleanup() {
  if [[ -n "$child" ]]; then kill "$child" 2>/dev/null || true; fi
  rm -f "$pid_file"
}
trap cleanup EXIT
trap 'exit 0' TERM INT
sleep infinity &
child=$!
wait "$child"
