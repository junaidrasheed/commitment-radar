// npm run accuracy -- [--recorded T1:rec-wf1-t1,T2:rec-wf1-t2]  (specs/16 §5, D-087)
// Builds data/recorded/accuracy.json from the latest committed eval report, optionally taking some transcripts from
// their committed demo recordings (same agent code, model and prompt version only), and bundles every run log.
// Every transcript is scored with the shared matcher from its bundled log, exactly as the bundle test recomputes it.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { match, totals, type SourceReport } from "@/lib/engines/evalMatch";
import { RunEvent } from "@/lib/schemas";
import { AnswerKey } from "@/lib/schemas/eval";
import { applyRun, emptyOverlay } from "@/lib/state/reducer";
import { replayTo } from "@/lib/state/replay";

const ROOT = process.cwd();
const EVAL_SET = ["T1", "T2", "T3", "T4", "T5"];
const AGENT_PATHS = ["lib/agents", "lib/tools", "lib/engines", "lib/schemas", "lib/state", "data/datasets", "data/answer-keys"];
const fail = (msg: string): never => { console.error(`accuracy: ${msg}`); process.exit(1); };
const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };

const dir = join(ROOT, "eval/reports");
const latest = (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).sort() : []).at(-1)
  ?? fail("no eval report in eval/reports (run `npm run eval` first)");
const report = JSON.parse(readFileSync(join(dir, latest), "utf8")) as {
  aborted: boolean; commit: string; model: string; promptVersion: string; startedAt: string; runs: { sourceId: string; status: string }[];
};
if (report.aborted || report.commit.endsWith("-dirty")) fail(`${latest} is ${report.aborted ? "aborted" : "from a dirty tree"}; run the eval on a clean commit`);
if (report.runs.some((r) => r.status !== "completed")) fail(`${latest} has a run that did not complete`);

// --recorded T1:rec-wf1-t1,... → which transcripts come from demo recordings.
const recorded = new Map((arg("recorded") ?? "").split(",").filter(Boolean).map((p) => p.split(":") as [string, string]));
const stem = latest.replace(/\.json$/, "");
const out = join(ROOT, "data/recorded/eval");
mkdirSync(out, { recursive: true });

const readEvents = (path: string) => readFileSync(path, "utf8").split("\n").filter(Boolean).map((l) => RunEvent.parse(JSON.parse(l)));
const provenance: { sourceId: string; kind: "recording" | "eval"; ref: string; commit: string }[] = [];
for (const sourceId of EVAL_SET) {
  const rec = recorded.get(sourceId);
  const inReport = report.runs.some((r) => r.sourceId === sourceId);
  if (rec && inReport) fail(`${sourceId} is both in ${latest} and --recorded; pick one`);
  if (!rec && !inReport) fail(`${sourceId} is neither in ${latest} nor --recorded`);
  if (rec) {
    const src = join(ROOT, "data/recorded", `${rec}.ndjson`);
    if (!existsSync(src)) fail(`recording ${rec} not found`);
    const header = readEvents(src)[0];
    if (!header || header.type !== "run_header" || header.subjectId !== sourceId) fail(`${rec} is not a recording of ${sourceId}`);
    const h = header as Extract<RunEvent, { type: "run_header" }>;
    if (h.model !== report.model) fail(`${rec} used model ${h.model}, the report ${report.model}`);
    if (h.promptVersion !== report.promptVersion) fail(`${rec} used prompts ${h.promptVersion}, the report ${report.promptVersion}`);
    try { execFileSync("git", ["diff", "--quiet", h.commit, report.commit, "--", ...AGENT_PATHS]); }
    catch { fail(`agent code changed between ${rec} (${h.commit}) and ${latest} (${report.commit}); re-record or run the full eval`); }
    copyFileSync(src, join(out, `${sourceId}.ndjson`));
    provenance.push({ sourceId, kind: "recording", ref: rec, commit: h.commit });
  } else {
    copyFileSync(join(dir, `${stem}-${sourceId}.ndjson`), join(out, `${sourceId}.ndjson`));
    provenance.push({ sourceId, kind: "eval", ref: `eval/reports/${latest}`, commit: report.commit });
  }
}

// Score every bundled log the way tests/eval/eval.test.ts recomputes it.
const ws = JSON.parse(readFileSync(join(ROOT, "data/datasets/kestrel/workspace.json"), "utf8")).workspace as { id: string; demoDate: string; seedVersion: string };
const sources: SourceReport[] = EVAL_SET.map((sourceId) => {
  const [header, ...rest] = readEvents(join(out, `${sourceId}.ndjson`));
  const run = replayTo([{ ...header!, mode: "recorded" } as RunEvent, ...rest]);
  const o = applyRun(emptyOverlay(ws.id, ws.seedVersion, ws.demoDate), run, { ids: { audit: () => "AU-acc00000" }, nowDemo: ws.demoDate, realNow: 0, candidates: [] });
  const key = AnswerKey.parse(JSON.parse(readFileSync(join(ROOT, "data/answer-keys", `${sourceId}.json`), "utf8")));
  return match(sourceId, Object.values(o.candidates), Object.values(o.observations), key);
});
const accuracy = totals(sources);
writeFileSync(join(ROOT, "data/recorded/accuracy.json"), JSON.stringify({
  status: "recorded", report: `eval/reports/${latest}`, commit: report.commit, model: report.model, date: report.startedAt.slice(0, 10), provenance, accuracy,
}, null, 2) + "\n");
console.log(`accuracy: ${accuracy.totals.matched}/${accuracy.totals.keyCount} matched · ${provenance.map((p) => `${p.sourceId} from ${p.kind === "recording" ? p.ref : "eval"}`).join(", ")}`);
