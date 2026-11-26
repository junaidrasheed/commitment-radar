// npm run accuracy — copies the accuracy section of the latest committed eval report into data/recorded/accuracy.json
// with provenance, and bundles its run logs (specs/16 §5). The Accuracy screen shows only this file.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const dir = join(ROOT, "eval/reports");
const reports = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).sort() : [];
const latest = reports.at(-1);
if (!latest) {
  console.error("accuracy: no eval report in eval/reports (run `npm run eval` first)");
  process.exit(1);
}
const report = JSON.parse(readFileSync(join(dir, latest), "utf8"));
if (report.aborted || String(report.commit).endsWith("-dirty")) {
  console.error(`accuracy: ${latest} is ${report.aborted ? "aborted" : "from a dirty tree"}; run a full eval on a clean commit`);
  process.exit(1);
}
const stem = latest.replace(/\.json$/, "");
const out = join(ROOT, "data/recorded/eval");
mkdirSync(out, { recursive: true });
for (const r of report.runs as { sourceId: string }[]) copyFileSync(join(dir, `${stem}-${r.sourceId}.ndjson`), join(out, `${r.sourceId}.ndjson`));
writeFileSync(join(ROOT, "data/recorded/accuracy.json"), JSON.stringify({
  status: "recorded", report: `eval/reports/${latest}`, commit: report.commit, model: report.model, date: report.startedAt.slice(0, 10), accuracy: report.accuracy,
}, null, 2) + "\n");
console.log(`accuracy: data/recorded/accuracy.json from ${latest} (${report.accuracy.totals.matched}/${report.accuracy.totals.keyCount} matched)`);
