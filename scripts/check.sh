#!/usr/bin/env bash
# Run the built worker locally with `cf dev` and verify the JSON response.
# Usage: scripts/check.sh <lang> <port>
set -euo pipefail
lang="$1"; port="$2"
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root/langs/$lang"
log="$(mktemp)"
CF_SEND_TELEMETRY=false pnpm exec cf dev --port "$port" --ip 127.0.0.1 --inspector-port "$((port + 1000))" >"$log" 2>&1 &
pid=$!
trap 'kill $pid 2>/dev/null; pkill -P $pid 2>/dev/null; rm -f "$log"' EXIT
for _ in $(seq 1 60); do
  if curl -s -o /dev/null "http://127.0.0.1:$port/"; then break; fi
  sleep 1
done
headers="$(curl -s -D - -o /tmp/check-body-$$ "http://127.0.0.1:$port/")" || { cat "$log"; exit 1; }
body="$(cat /tmp/check-body-$$)"; rm -f /tmp/check-body-$$
ctype="$(printf '%s' "$headers" | tr -d '\r' | awk -F': ' 'tolower($1)=="content-type"{print $2}')"
echo "content-type: $ctype"
echo "body: $body"
node -e '
const [body, ctype] = process.argv.slice(1);
const ok = JSON.stringify(JSON.parse(body)) === JSON.stringify({ message: "hello world" })
  && ctype.startsWith("application/json");
if (!ok) { console.error("CHECK FAILED"); process.exit(1); }
console.log("CHECK OK");
' "$body" "$ctype" || { cat "$log"; exit 1; }
