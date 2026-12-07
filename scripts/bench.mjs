// Full benchmark for one variant: clean compile time, bundle size, cloc, and
// local response latency of GET /hello, plus a SPEC.md check. Results are merged into results/<lang>.json.
// Usage: node scripts/bench.mjs <lang> <port> [--skip-compile] [--samples N]
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { dirname, join } from "node:path";
import { performance } from "node:perf_hooks";
import { setTimeout as sleep } from "node:timers/promises";

const [lang, portArg, ...rest] = process.argv.slice(2);
if (!lang || !portArg) {
  console.error("usage: node scripts/bench.mjs <lang> <port> [--skip-compile] [--samples N]");
  process.exit(1);
}
const port = Number(portArg);
const skipCompile = rest.includes("--skip-compile");
const samplesIdx = rest.indexOf("--samples");
const samples = samplesIdx >= 0 ? Number(rest[samplesIdx + 1]) : 200;

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const langDir = join(root, "langs", lang);
const resultPath = join(root, "results", `${lang}.json`);
const env = { ...process.env, CF_SEND_TELEMETRY: "false" };

const run = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { cwd: root, env, stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 28, ...opts });

/** Source files of the variant: tracked or untracked, minus ignored build output. */
function sourceFiles() {
  return run("git", ["ls-files", "-co", "--exclude-standard", "--", `langs/${lang}`])
    .toString()
    .split("\n")
    .filter(Boolean)
    .filter((f) => existsSync(join(root, f)));
}

/** Time build.sh in a fresh copy of the sources, so toolchain caches are warm but build dirs are empty. */
function compile() {
  const bench = join(root, ".bench");
  const copy = join(bench, "langs", lang);
  rmSync(copy, { recursive: true, force: true });
  mkdirSync(join(bench, "langs"), { recursive: true });
  for (const name of ["scripts", "node_modules"]) {
    if (!existsSync(join(bench, name))) symlinkSync(join(root, name), join(bench, name));
  }
  // Some variants share sources with a sibling (e.g. javy-dynamic uses ../javy/src).
  for (const other of readdirSync(join(root, "langs"))) {
    if (other !== lang && !existsSync(join(bench, "langs", other))) {
      symlinkSync(join(root, "langs", other), join(bench, "langs", other));
    }
  }
  for (const f of sourceFiles()) {
    const dest = join(bench, f);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(join(root, f), dest);
  }
  if (existsSync(join(langDir, "node_modules"))) symlinkSync(join(langDir, "node_modules"), join(copy, "node_modules"));
  const start = performance.now();
  run("bash", ["./build.sh"], { cwd: copy, stdio: ["ignore", "ignore", "inherit"] });
  const seconds = (performance.now() - start) / 1000;
  rmSync(copy, { recursive: true, force: true });
  return { seconds: Number(seconds.toFixed(2)) };
}

/** Lines of code of the variant's own sources (no lockfiles, docs, shared config or vendored code). */
function cloc() {
  const excluded = /(^|\/)(README\.md|package\.json|cloudflare\.config\.ts|Cargo\.lock|go\.sum|gradlew(\.bat)?|.*\.lock)$|(^|\/)(vendor|third_party|gradle\/wrapper)\//;
  const files = sourceFiles().filter((f) => !excluded.test(f));
  const list = join(root, ".bench", `cloc-${lang}.txt`);
  mkdirSync(dirname(list), { recursive: true });
  writeFileSync(list, files.map((f) => join(root, f)).join("\n"));
  const json = JSON.parse(run(join(root, "node_modules/.bin/cloc"), ["--json", "--quiet", `--list-file=${list}`]).toString());
  rmSync(list);
  const { header, SUM, ...languages } = json;
  return { files: SUM.nFiles, blank: SUM.blank, comment: SUM.comment, code: SUM.code, languages: Object.fromEntries(Object.entries(languages).map(([k, v]) => [k, { files: v.nFiles, blank: v.blank, comment: v.comment, code: v.code }])) };
}

const waitForPort = async () => {
  for (let i = 0; i < 600; i++) {
    const open = await new Promise((resolve) => {
      const s = connect(port, "127.0.0.1", () => (s.destroy(), resolve(true)));
      s.on("error", () => resolve(false));
    });
    if (open) return;
    await sleep(100);
  }
  throw new Error(`port ${port} did not open`);
};

/** Serve with `cf dev` (local workerd) and time the first and subsequent requests. */
async function latency() {
  const child = spawn("pnpm", ["exec", "cf", "dev", "--port", String(port), "--ip", "127.0.0.1", "--inspector-port", String(port + 1000)], {
    cwd: langDir,
    env,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  try {
    await waitForPort();
    // Wait until the dev server reports ready; the isolate itself starts on the first request.
    for (let i = 0; i < 600 && !/Ready on/.test(log); i++) await sleep(100);
    await sleep(500);
    const base = `http://127.0.0.1:${port}`;
    const url = `${base}/hello`;
    const timed = async () => {
      const start = performance.now();
      const res = await fetch(url);
      const body = await res.text();
      return { ms: performance.now() - start, body, ctype: res.headers.get("content-type") ?? "" };
    };
    const first = await timed();
    for (let i = 0; i < 10; i++) await timed();
    const times = [];
    for (let i = 0; i < samples; i++) times.push((await timed()).ms);
    times.sort((a, b) => a - b);
    const pct = (p) => times[Math.min(times.length - 1, Math.floor((p / 100) * times.length))];
    const r = (n) => Number(n.toFixed(3));
    return {
      check: spawnSync("bun", [join(root, "scripts/check-spec.mjs"), base], { stdio: "inherit" }).status === 0 ? "ok" : "failed",
      latency: {
        firstMs: r(first.ms),
        p50Ms: r(pct(50)),
        p95Ms: r(pct(95)),
        meanMs: r(times.reduce((a, b) => a + b, 0) / times.length),
        samples,
      },
    };
  } catch (e) {
    console.error(log);
    throw e;
  } finally {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {}
  }
}

const previous = existsSync(resultPath) ? JSON.parse(readFileSync(resultPath, "utf8")) : {};
// Build once first so dependency downloads (crates, Go modules, Maven artifacts) are cached
// and do not count toward the timed clean compile below.
run("pnpm", ["run", "build"], { cwd: langDir, stdio: ["ignore", "ignore", "inherit"] });
const compileResult = skipCompile ? previous.compile : compile();
run("node", ["scripts/measure.mjs", lang], { stdio: ["ignore", "ignore", "inherit"] });
const sized = JSON.parse(readFileSync(resultPath, "utf8"));
const { check, latency: lat } = await latency();
const result = { ...sized, cloc: cloc(), compile: compileResult, latency: lat, check };
writeFileSync(resultPath, JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify({ lang, totalGzip: result.totalGzip, cloc: result.cloc.code, compile: result.compile, latency: lat, check }, null, 2));
if (check !== "ok") process.exit(1);
