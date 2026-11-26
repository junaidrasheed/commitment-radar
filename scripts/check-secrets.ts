// specs/17 §2 check:secrets. Prints file paths and rule names only — never a matched value.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";

const ROOT = process.cwd();
const SKIP_DIRS = new Set(["node_modules", ".git", ".next", "eval", "test-results", "playwright-report", "coverage"]);
const TEXT_EXT = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".json", ".md", ".css", ".html", ".yml", ".yaml", ".txt", ".py", ".ndjson", ".example", ""]);
const CODE_EXT = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs"]);
const SELF = "scripts/check-secrets.ts";

function walk(dir: string, out: string[]) {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    const st = statSync(abs);
    if (st.isDirectory()) {
      if (!SKIP_DIRS.has(name)) walk(abs, out);
    } else if (st.size < 2_000_000 && TEXT_EXT.has(extname(name))) {
      const rel = relative(ROOT, abs);
      // Real env files are never scanned or read as content here (only parsed below for their values).
      if (/^\.env(\.|$)/.test(name) && name !== ".env.example") continue;
      out.push(rel);
    }
  }
}

/** Values of secret env vars from the local env files, to detect them leaking into tracked files or the client bundle. */
function localSecretValues(): { name: string; value: string }[] {
  const names = ["LITELLM_API_KEY", "ACCESS_CODE", "ACCESS_COOKIE_SECRET"];
  const found: { name: string; value: string }[] = [];
  for (const f of [".env", ".env.local", ".env.development.local", ".env.production.local"]) {
    const abs = join(ROOT, f);
    if (!existsSync(abs)) continue;
    for (const line of readFileSync(abs, "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z_]+)\s*=\s*"?([^"\n]*)"?\s*$/);
      if (m && names.includes(m[1]!) && m[2]!.length >= 8) found.push({ name: m[1]!, value: m[2]! });
    }
  }
  for (const n of names) {
    const v = process.env[n];
    if (v && v.length >= 8 && !found.some((x) => x.value === v)) found.push({ name: n, value: v });
  }
  return found;
}

const files: string[] = [];
walk(ROOT, files);
const staticDir = join(ROOT, ".next/static");
if (existsSync(staticDir)) {
  const extra: string[] = [];
  walk(staticDir, extra);
  files.push(...extra);
}

const secrets = localSecretValues();
const problems: string[] = [];
for (const rel of files) {
  if (rel === SELF) continue;
  const text = readFileSync(join(ROOT, rel), "utf8");
  if (/\bsk-[A-Za-z0-9_-]{10,}/.test(text)) problems.push(`${rel}: looks like an API key (sk-…)`);
  for (const s of secrets) if (text.includes(s.value)) problems.push(`${rel}: contains the value of ${s.name}`);
  const isCode = CODE_EXT.has(extname(rel)) && !rel.startsWith(".claude/");
  if (isCode || rel.startsWith(".next/static")) {
    const pub = text.match(/NEXT_PUBLIC_[A-Z0-9_]+/g)?.filter((v) => v !== "NEXT_PUBLIC_COMMIT_SHA") ?? [];
    if (pub.length) problems.push(`${rel}: client-exposed variable ${[...new Set(pub)].join(", ")}`);
    if (/\bapiKey\s*:\s*["'`][^"'`]+["'`]/.test(text)) problems.push(`${rel}: apiKey set to a string literal`);
  }
}

if (problems.length) {
  console.error(`check:secrets failed:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`check:secrets ok (${files.length} files scanned${existsSync(staticDir) ? ", incl. .next/static" : ""}; ${secrets.length} local secret values checked)`);
