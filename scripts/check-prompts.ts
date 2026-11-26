// specs/17 §2 check:prompts — lib/agents/** must not leak dataset names, IDs or transcript lines (specs/14 §0).
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { nameTokens } from "@/lib/engines/text";
import * as K from "./dataset/kestrel";

const ROOT = process.cwd();
const TARGET = join(ROOT, "lib/agents");

// ID patterns from specs/11 §1, except SpanId (prompts must show the SP-001 format).
const ID_PATTERNS: [string, RegExp][] = [
  ["WorkspaceId", /\bws-[a-z0-9-]+\b/], ["PersonId", /\bP-\d{2}\b/], ["TeamId", /\bTM-[A-Z]+\b/], ["ClientId", /\bCL-[A-Z]+\b/],
  ["ProjectId", /\bPR-[A-Z]+\b/], ["SegmentId", /\b(S-\d{2}|T\d)-\d{3}\b/], ["SourceId", /\b(S-\d{2}|T[1-9])\b/],
  ["ArtifactId", /\bA-\d{2}\b/], ["SeedCommitmentId", /\bC-\d{2}\b/], ["RunId", /\b(run-[0-9a-f]{8}|rec-[a-z0-9-]+)\b/],
  ["CandidateId", /\bCD-[0-9a-z]{8}-\d{2}\b/], ["CommitmentId", /\bCM-[0-9a-z]{8}-\d{2}\b/],
  ["RecordId", /\b(DR|VR|UP|AU|OB)-[0-9a-z]{8}\b/], ["AnswerKeyId", /\bT\d-[KTOU]\d{1,2}\b/],
];

function names(): string[] {
  const set = new Set<string>();
  const add = (s: string) => {
    set.add(s.toLowerCase());
    for (const t of nameTokens(s)) if (t.length >= 3 && !["project", "team", "the"].includes(t)) set.add(t);
  };
  K.people.forEach((p) => { add(p.name); p.aliases.forEach((a) => set.add(a.toLowerCase())); });
  K.clients.forEach((c) => add(c.name));
  K.projects.forEach((p) => add(p.name));
  K.teams.forEach((t) => add(t.name));
  add(K.workspace.name);
  return [...set];
}

function sixGrams(text: string): Set<string> {
  const w = nameTokens(text);
  const out = new Set<string>();
  for (let i = 0; i + 6 <= w.length; i++) out.add(w.slice(i, i + 6).join(" "));
  return out;
}

function transcriptGrams(): Set<string> {
  const grams = new Set<string>();
  const dir = join(ROOT, "data/datasets/kestrel/sources");
  for (const f of readdirSync(dir)) {
    const { segments } = JSON.parse(readFileSync(join(dir, f), "utf8")) as { segments: { text: string }[] };
    for (const s of segments) for (const g of sixGrams(s.text)) grams.add(g);
  }
  return grams;
}

function walk(dir: string, out: string[]) {
  for (const n of readdirSync(dir)) {
    const abs = join(dir, n);
    if (statSync(abs).isDirectory()) walk(abs, out);
    else if (/\.(ts|tsx|md|txt|json)$/.test(n)) out.push(abs);
  }
}

const files: string[] = [];
if (existsSync(TARGET)) walk(TARGET, files);
const nameList = names();
const grams = transcriptGrams();
const problems: string[] = [];
for (const abs of files) {
  const rel = relative(ROOT, abs);
  const text = readFileSync(abs, "utf8");
  const lower = text.toLowerCase();
  for (const n of nameList) {
    const re = new RegExp(`(^|[^a-z0-9])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`);
    if (re.test(lower)) problems.push(`${rel}: dataset name "${n}"`);
  }
  for (const [label, re] of ID_PATTERNS) {
    const m = text.match(re);
    if (m) problems.push(`${rel}: ${label} pattern "${m[0]}"`);
  }
  for (const g of sixGrams(text)) if (grams.has(g)) problems.push(`${rel}: transcript 6-word sequence "${g}"`);
}

if (problems.length) {
  console.error(`check:prompts failed:\n  ${[...new Set(problems)].join("\n  ")}`);
  process.exit(1);
}
console.log(`check:prompts ok (${files.length} files under lib/agents scanned; ${nameList.length} names, ${ID_PATTERNS.length} ID patterns, ${grams.size} transcript 6-grams)`);
