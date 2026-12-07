#!/usr/bin/env bash
# Run the built worker locally with `cf dev` and verify it against SPEC.md.
# Usage: scripts/check.sh <lang> <port>
set -euo pipefail
lang="$1"; port="$2"
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root/langs/$lang"
log="$(mktemp)"
CF_SEND_TELEMETRY=false setsid pnpm exec cf dev --port "$port" --ip 127.0.0.1 --inspector-port "$((port + 1000))" >"$log" 2>&1 &
pid=$!
trap 'kill -- -$pid 2>/dev/null; rm -f "$log"' EXIT
for _ in $(seq 1 120); do
  grep -q "Ready on" "$log" && break
  sleep 0.5
done
bun "$root/scripts/check-spec.mjs" "http://127.0.0.1:$port" || { echo "--- cf dev log ---"; cat "$log"; exit 1; }
