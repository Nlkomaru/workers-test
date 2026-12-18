// Deploy with `cf deploy`, uploading the Worker secrets declared in
// cloudflare.config.ts. Values come from varlock (.env.schema), are written to
// a private temp file for --secrets-file, and the file is removed afterwards.
import "varlock/auto-load";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ENV } from "varlock/env";

const SECRETS = ["PAYAI_API_KEY_ID", "PAYAI_API_KEY_SECRET"];

const secrets = Object.fromEntries(SECRETS.filter((k) => ENV[k]).map((k) => [k, ENV[k]]));
const dir = mkdtempSync(join(tmpdir(), "multi-lang-secrets-"));
const file = join(dir, "secrets.json");
try {
  writeFileSync(file, JSON.stringify(secrets), { mode: 0o600 });
  console.log(`uploading secrets: ${Object.keys(secrets).join(", ") || "(none)"}`);
  const { status } = spawnSync("cf", ["deploy", "--secrets-file", file, ...process.argv.slice(2)], {
    stdio: "inherit",
  });
  process.exitCode = status ?? 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
