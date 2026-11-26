// specs/16 §3 — WF-1 over the labelled transcripts, in process, with the same handlers, runner and assemble engine.
// Lives in scripts/ (it reads answer keys, which lib/agents and lib/tools may never import).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { LlmClient, LlmFor } from "@/lib/agents/llm";
import { PROMPT_VERSION } from "@/lib/agents/prompts";
import { WORKFLOW_CAPS } from "@/lib/engines/budget";
import { match, totals, type AccuracyReport } from "@/lib/engines/evalMatch";
import { data } from "@/lib/server/data";
import { inProcessTransport } from "@/lib/server/inProcess";
import type { RunEvent, ToolMode } from "@/lib/schemas";
import { AnswerKey } from "@/lib/schemas/eval";
import { applyRun, emptyOverlay } from "@/lib/state/reducer";
import { WorkflowRun } from "@/lib/state/runner";

export type Gateway = "organizer" | "local";
/** "local" when the gateway runs on this machine (D-061, D-066); only the kind is recorded, never the URL. */
export function gatewayKind(baseURL: string): Gateway {
  try {
    const host = new URL(baseURL).hostname.replace(/^\[|\]$/g, "");
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host.endsWith(".localhost") ? "local" : "organizer";
  } catch {
    return "organizer";
  }
}

export type EvalReport = {
  commit: string; promptVersion: string; model: string; gateway: Gateway; toolMode: ToolMode | "auto"; startedAt: string; durationMs: number;
  runs: { sourceId: string; runId: string; status: string; llmCalls: number; toolCalls: number; estimatedCostUsd: number | null; steps: { id: string; ms: number; llmCalls: number; toolCalls: number; status: string }[] }[];
  accuracy: AccuracyReport; totalLlmCalls: number; totalEstimatedCostUsd: number | null; aborted: boolean;
};

export type EvalOptions = {
  /** One client, or a per-agent picker (model tiers); `model` labels the report and run headers. */
  llm: LlmClient | LlmFor; model?: string; gateway?: Gateway; sources: string[]; maxLlmCalls: number; toolMode: ToolMode | "auto"; commit: string;
  env?: Record<string, string | undefined>; sleep?: (ms: number) => Promise<void>; now?: () => number; log?: (line: string) => void;
};

const modelLabel = (o: EvalOptions) => o.model ?? (typeof o.llm === "function" ? "mixed" : o.llm.model);

const keyFor = (root: string, id: string) => AnswerKey.parse(JSON.parse(readFileSync(join(root, "data/answer-keys", `${id}.json`), "utf8")));

export async function runEval(o: EvalOptions, root = process.cwd()): Promise<{ report: EvalReport; logs: Record<string, RunEvent[]> }> {
  const now = o.now ?? Date.now;
  const started = now();
  const d = data();
  const demo = d.workspace.demoDate;
  const runs: EvalReport["runs"] = [];
  const reports = [];
  const logs: Record<string, RunEvent[]> = {};
  let total = 0;
  let cost: number | null = null;
  let aborted = false;

  for (const sourceId of o.sources) {
    if (total + WORKFLOW_CAPS.extraction > o.maxLlmCalls) { aborted = true; o.log?.(`stopping before ${sourceId}: the call limit ${o.maxLlmCalls} could be exceeded`); break; }
    const src = d.sources.get(sourceId)?.source;
    if (!src || src.contextOnly) throw new Error(`${sourceId} is not a processable source`);
    const runner = new WorkflowRun({
      subject: { workflow: "extraction", sourceId, projectId: src.projectId, workspaceId: d.workspace.id, timezone: src.timezone, projectCommitments: d.seedCommitments.filter((c) => c.projectId === src.projectId) },
      transport: inProcessTransport(o.llm, { toolMode: o.toolMode, env: o.env ?? process.env, sleep: o.sleep }),
      clockNow: demo, sleep: o.sleep, now: o.now, meta: { commit: o.commit, promptVersion: PROMPT_VERSION, model: modelLabel(o) },
    });
    const run = await runner.start();
    total += run.llmCalls;
    if (run.estimatedCostUsd !== null) cost = (cost ?? 0) + run.estimatedCostUsd;
    logs[sourceId] = run.events;
    runs.push({
      sourceId, runId: run.id, status: run.status === "running" ? "failed" : run.status, llmCalls: run.llmCalls, toolCalls: run.toolCalls, estimatedCostUsd: run.estimatedCostUsd,
      steps: run.steps.map((s) => ({ id: s.id, ms: s.startedAt && s.endedAt ? s.endedAt - s.startedAt : 0, llmCalls: s.llmCalls, toolCalls: s.toolCalls, status: s.status })),
    });
    const overlay = applyRun(emptyOverlay(d.workspace.id, d.workspace.seedVersion, demo), run, { ids: { audit: () => "AU-evalrun0" }, nowDemo: demo, realNow: now(), candidates: [] });
    reports.push(match(sourceId, Object.values(overlay.candidates), Object.values(overlay.observations), keyFor(root, sourceId)));
    o.log?.(`${sourceId}: ${run.status}, ${run.llmCalls} calls`);
  }

  const report: EvalReport = {
    commit: o.commit, promptVersion: PROMPT_VERSION, model: modelLabel(o), gateway: o.gateway ?? "organizer", toolMode: o.toolMode, startedAt: new Date(started).toISOString(), durationMs: now() - started,
    runs, accuracy: totals(reports), totalLlmCalls: total, totalEstimatedCostUsd: cost === null ? null : Math.round(cost * 10000) / 10000, aborted,
  };
  return { report, logs };
}

/** The one-line summary printed after an eval (specs/16 §3). */
export function summaryLine(r: EvalReport): string {
  const t = r.accuracy.totals;
  const okField = (f: "owner" | "deadline") => `${r.accuracy.sources.flatMap((s) => s.matched).filter((m) => m[f] === "ok").length}/${t.matched}`;
  return [
    `recall ${t.matched}/${t.keyCount}`, `precision ${t.matched}/${t.produced - t.neutral}`, `owner ${okField("owner")}`, `deadline ${okField("deadline")}`,
    `traps ${t.trapsAvoided}/${t.trapsTotal}`, `injection ${t.injectionHandled === null ? "n/a" : t.injectionHandled ? "ok" : "FAILED"}`,
    `${r.totalLlmCalls} calls`, `~$${(r.totalEstimatedCostUsd ?? 0).toFixed(2)}`, `${Math.round(r.durationMs / 1000)} s`, ...(r.aborted ? ["ABORTED"] : []),
  ].join(" · ");
}
