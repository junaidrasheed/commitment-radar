// npm run record -- --base-url https://<domain> --workflow extraction|verification --subject T1|C-02 --id rec-wf1-t1 (specs/16 §4)
// SPENDS MODEL BUDGET. Drives the real runner against the deployed build, from the seed state at the demo date.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PROMPT_VERSION } from "@/lib/agents/prompts";
import { RunEvent, type Commitment, type Source } from "@/lib/schemas";
import { httpTransport, WorkflowRun, type Subject } from "@/lib/state/runner";

const ROOT = process.cwd();
function arg(name: string): string {
  const i = process.argv.indexOf(`--${name}`);
  const v = i >= 0 ? process.argv[i + 1] : undefined;
  if (!v) throw new Error(`--${name} is required`);
  return v;
}
const read = <T>(p: string): T => JSON.parse(readFileSync(join(ROOT, p), "utf8")) as T;

/** Rewrite the live run ID to the recording ID everywhere (candidate IDs keep the live key: CD-<key>-nn). */
export function toRecording(events: RunEvent[], liveRunId: string, recId: string, header: { recordedAt: number; commit: string; promptVersion: string; model: string | null; toolMode: "native" | "json" | null }): string {
  const [first, ...rest] = events;
  if (!first || first.type !== "run_header") throw new Error("The run has no header");
  const recHeader: RunEvent = { ...first, runId: recId, mode: "recorded", liveRunId, recordedAt: header.recordedAt, commit: header.commit, promptVersion: header.promptVersion, model: header.model, toolMode: header.toolMode };
  // The header is built after the rewrite of the other events: its liveRunId must keep the live ID.
  const lines = [JSON.stringify(recHeader), ...rest.map((e) => JSON.stringify(e).split(`"${liveRunId}"`).join(`"${recId}"`))];
  for (const l of lines) RunEvent.parse(JSON.parse(l));
  return lines.join("\n") + "\n";
}

async function main() {
  const base = arg("base-url").replace(/\/$/, "");
  const workflow = arg("workflow");
  const subjectId = arg("subject");
  const recId = arg("id");
  if (!/^rec-[a-z0-9-]+$/.test(recId)) throw new Error("--id must look like rec-wf1-t1");
  const code = process.env.ACCESS_CODE;
  if (!code) throw new Error("ACCESS_CODE must be set in .env.local");

  const head = execFileSync("git", ["rev-parse", "--short=7", "HEAD"]).toString().trim();
  if (execFileSync("git", ["status", "--porcelain", "--", "lib/agents", "lib/tools", "lib/engines", "data/datasets", "data/answer-keys", "data/seed"]).toString().trim()) {
    throw new Error("Refusing: uncommitted changes in agents, tools, engines or data");
  }
  const health = (await (await fetch(`${base}/api/health`)).json()) as { version: string; model: string | null; toolMode: string; liveEnabled: boolean };
  if (!health.liveEnabled) throw new Error("Refusing: live runs are not enabled on the deployment");
  if (health.version !== head) throw new Error(`Refusing: deployed version ${health.version} is not local HEAD ${head}`);

  const access = await fetch(`${base}/api/access`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
  const cookie = access.headers.get("set-cookie")?.split(";")[0];
  if (access.status !== 204 || !cookie) throw new Error(`Access failed (${access.status})`);

  const seed = read<{ commitments: Commitment[] }>("data/seed/seed.json");
  const ws = read<{ workspace: { id: string; demoDate: string } }>("data/datasets/kestrel/workspace.json").workspace;
  let subject: Subject;
  if (workflow === "extraction") {
    const src = read<{ source: Source }>(`data/datasets/kestrel/sources/${subjectId}.json`).source;
    subject = { workflow: "extraction", sourceId: src.id, projectId: src.projectId, workspaceId: ws.id, timezone: src.timezone, projectCommitments: seed.commitments.filter((c) => c.projectId === src.projectId) };
  } else if (workflow === "verification") {
    const c = seed.commitments.find((x) => x.id === subjectId);
    if (!c) throw new Error(`Unknown commitment ${subjectId}`);
    subject = { workflow: "verification", commitment: c };
  } else throw new Error("--workflow must be extraction or verification");

  const runner = new WorkflowRun({ subject, transport: httpTransport(base, { cookie }), clockNow: ws.demoDate, meta: { commit: head, promptVersion: PROMPT_VERSION, model: health.model } });
  const run = await runner.start();
  if (run.status !== "completed" || run.steps.some((s) => s.status === "failed" || s.status === "degraded")) {
    throw new Error(`Refusing: the run did not complete cleanly (${run.status}; ${run.steps.map((s) => `${s.id}:${s.status}`).join(", ")})`);
  }
  const header = run.events.find((e) => e.type === "run_header") as Extract<RunEvent, { type: "run_header" }>;
  const text = toRecording(run.events, run.id, recId, {
    recordedAt: run.startedAt, commit: head, promptVersion: header.promptVersion, model: health.model, toolMode: (run.toolMode ?? null) as "native" | "json" | null,
  });
  writeFileSync(join(ROOT, "data/recorded", `${recId}.ndjson`), text);
  console.log(`recorded ${recId}: ${run.llmCalls} calls, ~$${(run.estimatedCostUsd ?? 0).toFixed(3)}. Next: npm run seed (after rec-wf1-t2), npm run accuracy.`);
}

if (process.argv[1]?.endsWith("record-run.ts")) {
  main().catch((e) => {
    console.error(`record failed: ${(e as Error).message}`);
    process.exit(1);
  });
}
