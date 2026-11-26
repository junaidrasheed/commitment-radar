// npm run seed — data/seed/seed.json = seed-base + the T2 candidates/observations from the recorded run rec-wf1-t2
// (docs/DATASET.md §6.2). Until that run is recorded (needs the live key), the seed has no candidates.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { applyRun, emptyOverlay } from "@/lib/state/reducer";
import { parseRecording, replayTo } from "@/lib/state/replay";

const ROOT = process.cwd();
const base = JSON.parse(readFileSync(join(ROOT, "data/datasets/kestrel/seed-base.json"), "utf8"));
const ws = JSON.parse(readFileSync(join(ROOT, "data/datasets/kestrel/workspace.json"), "utf8")).workspace;
const recPath = join(ROOT, "data/recorded/rec-wf1-t2.ndjson");

let candidates: unknown[] = [];
let observations: unknown[] = [];
let fromRecording: string | null = null;
if (existsSync(recPath)) {
  const run = replayTo(parseRecording(readFileSync(recPath, "utf8")));
  if (run.status !== "completed") throw new Error("rec-wf1-t2 did not complete");
  let n = 0;
  const o = applyRun(emptyOverlay(ws.id, ws.seedVersion, ws.demoDate), run, {
    ids: { audit: () => `AU-seedt${String(++n).padStart(3, "0")}` }, nowDemo: ws.demoDate, realNow: Date.parse(ws.demoDate), candidates: [],
  });
  candidates = Object.values(o.candidates);
  observations = Object.values(o.observations);
  base.audit = [...base.audit, ...o.audit];
  fromRecording = run.id;
}

mkdirSync(join(ROOT, "data/seed"), { recursive: true });
writeFileSync(join(ROOT, "data/seed/seed.json"), JSON.stringify({ ...base, candidates, observations, processedSources: fromRecording ? { T2: [fromRecording] } : {}, fromRecording }, null, 2) + "\n");
console.log(`seed: ${candidates.length} candidates, ${observations.length} observations${fromRecording ? ` from ${fromRecording}` : " (rec-wf1-t2 not recorded yet)"}`);
