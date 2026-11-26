// npm run agent -- <agentId> [--commitment C-03] [--tool-mode native|json]  (specs/16 §3a, D-067)
// A plumbing test for ONE agent: only that agent calls the configured model (SPENDS BUDGET on the organizer
// key, ≈ $0.001–0.02; free on a local model). Every other agent answers from the scripted T1 scenario used by
// the unit tests. Not an eval: it reports what the agent did, never accuracy numbers.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { liveClients, liveEnv, modelMix, type LlmClient } from "@/lib/agents/llm";
import { PROMPT_VERSION } from "@/lib/agents/prompts";
import { MODEL_TIER } from "@/lib/engines/budget";
import { AgentId, type Candidate, type RunEvent, type RunState, type ToolMode } from "@/lib/schemas";
import { data } from "@/lib/server/data";
import { inProcessTransport } from "@/lib/server/inProcess";
import { applyRun, emptyOverlay } from "@/lib/state/reducer";
import { WorkflowRun, type Subject } from "@/lib/state/runner";
import { agentLlm, final } from "@/tests/state/scenario";
import { t1Handlers } from "@/tests/state/t1.scenario";
import { gatewayKind } from "./eval-core";

const EXTRACTION: AgentId[] = ["supervisor", "discovery", "classification", "contextInvestigator", "ownership", "deadline", "challenger"];
const CLARIFY_QUESTION = "Can you confirm who owns this and the exact deadline?";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/** The scripted T1 model; for the Investigator test the plan asks one context question so its step runs. */
function scripted(target: AgentId): LlmClient {
  if (target !== "contextInvestigator") return agentLlm(t1Handlers);
  return agentLlm({
    ...t1Handlers,
    supervisor: () => final({
      checks: ["OWNER", "DEADLINE", "CONTEXT", "DUPLICATES"],
      contextQuestions: [{ phrase: "flag it", segmentId: "T1-007", why: "What does 'it' refer to, and was it discussed in an earlier meeting?" }],
      participantsToResolve: ["Daniel"], notes: "", reason: "Scripted plan with one context question for the Investigator test.",
    }),
  });
}

function t1Subject(): Extract<Subject, { workflow: "extraction" }> {
  const d = data();
  const src = d.sources.get("T1")!.source;
  return { workflow: "extraction", sourceId: "T1", projectId: src.projectId, workspaceId: d.workspace.id, timezone: src.timezone, projectCommitments: d.seedCommitments.filter((c) => c.projectId === src.projectId) };
}

async function run(subject: Subject, llm: LlmClient | ((a: AgentId) => LlmClient), toolMode: ToolMode | "auto", model: string, commit: string): Promise<RunState> {
  const d = data();
  return new WorkflowRun({
    subject, transport: inProcessTransport(llm, { toolMode, env: process.env }), clockNow: d.workspace.demoDate,
    meta: { commit, promptVersion: PROMPT_VERSION, model },
  }).start();
}

/** One readable line per event of the tested agent's steps. */
function line(e: RunEvent): string | null {
  switch (e.type) {
    case "step_started": return `── ${e.stepId}: attempt ${e.attempt}`;
    case "llm_call": return `   model call ${e.callIndex}: ${e.inputTokens ?? "?"} in / ${e.outputTokens ?? "?"} out tokens, ${(e.ms / 1000).toFixed(1)} s${e.costUsd !== null ? `, $${e.costUsd.toFixed(4)}` : ""}`;
    case "tool_called": return `   tool ${e.callId} ${e.tool}(${e.argsSummary})`;
    case "tool_result": return `     → ${e.ok ? "ok" : "error"}: ${e.resultSummary}`;
    case "validation_failed": return `   ✖ validation${e.willRetry ? " (asking for a repair)" : ""}:\n     ${e.issues.replace(/\n/g, "\n     ")}`;
    case "dropped": return `   dropped ${e.itemRef}: ${e.reason}`;
    case "note": return `   note: ${e.message}`;
    case "handoff": return `   handoff → ${e.to}: ${e.summary}`;
    case "output": return `   output: ${JSON.stringify(e.output).slice(0, 1500)}`;
    case "step_completed": return `   ✔ completed: ${e.llmCalls} model calls, ${e.toolCalls} tool calls, ${(e.ms / 1000).toFixed(1)} s`;
    case "step_failed": return `   ✖ failed: ${e.error.code} — ${e.error.message}`;
    default: return null;
  }
}

async function main() {
  const agent = process.argv[2] as AgentId;
  if (!AgentId.options.includes(agent)) throw new Error(`usage: npm run agent -- <${AgentId.options.join("|")}> [--commitment C-03] [--tool-mode native|json]`);
  if (agent === "riskEscalation") throw new Error("Sentinel (riskEscalation) can't be tested yet: its workflow (WF-4, SHOULD) is not wired into the runner");
  const live = liveEnv();
  if (!live) throw new Error("LITELLM_BASE_URL, LITELLM_API_KEY and LITELLM_MODEL must be set in .env.local");
  const toolMode = (arg("tool-mode") ?? process.env.AGENT_TOOL_MODE ?? "auto") as ToolMode | "auto";
  const gateway = gatewayKind(live.baseURL);
  const commit = execFileSync("git", ["rev-parse", "--short=7", "HEAD"]).toString().trim();
  const target = liveClients(live)(agent);
  const model = `${target.model} for ${agent} (${MODEL_TIER[agent]} tier); other agents scripted`;
  const pick = (other: LlmClient) => (a: AgentId) => (a === agent ? target : other);
  const d = data();

  let result: RunState;
  if (EXTRACTION.includes(agent)) {
    result = await run(t1Subject(), pick(scripted(agent)), toolMode, model, commit);
  } else if (agent === "verification") {
    const id = arg("commitment") ?? "C-03";
    const commitment = d.seedCommitments.find((c) => c.id === id);
    if (!commitment) throw new Error(`unknown commitment ${id}`);
    result = await run({ workflow: "verification", commitment }, target, toolMode, model, commit);
  } else {
    // Scribe: a candidate from a fully scripted T1 run, then the clarification workflow.
    const ext = await run(t1Subject(), agentLlm(t1Handlers), toolMode, "scripted", commit);
    const overlay = applyRun(emptyOverlay(d.workspace.id, d.workspace.seedVersion, d.workspace.demoDate), ext, { ids: { audit: () => "AU-probe000" }, nowDemo: d.workspace.demoDate, realNow: Date.now(), candidates: [] });
    const candidate = Object.values(overlay.candidates)[0] as Candidate | undefined;
    if (!candidate) throw new Error("the scripted T1 run produced no candidate");
    const s = t1Subject();
    result = await run({ workflow: "clarification", candidate, question: CLARIFY_QUESTION, projectCommitments: s.projectCommitments }, target, toolMode, model, commit);
  }

  const stepIds = new Set(result.steps.filter((s) => s.agent === agent).map((s) => s.id));
  const events = result.events.filter((e) => stepIds.has(e.stepId));
  const calls = events.filter((e) => e.type === "llm_call") as Extract<RunEvent, { type: "llm_call" }>[];
  const costs = calls.map((c) => c.costUsd).filter((c): c is number => c !== null);
  const status = result.steps.find((s) => s.agent === agent)?.status ?? "not run";

  console.log(`${agent} on ${target.model} (${gateway === "local" ? "local model" : "organizer gateway"}; ${modelMix(live)})`);
  for (const e of events) {
    const l = line(e);
    if (l) console.log(l);
  }
  if (stepIds.size === 0) console.log("   (the agent's step did not run — an earlier scripted step failed or the plan skipped it)");
  console.log(`result: ${status} · ${calls.length} model calls · ~$${costs.reduce((a, b) => a + b, 0).toFixed(4)}`);

  const rel = gateway === "local" ? "eval/reports/local" : "eval/reports";
  mkdirSync(join(process.cwd(), rel), { recursive: true });
  const file = `${rel}/agent-${new Date().toISOString().replace(/[:.]/g, "-")}-${agent}.json`;
  writeFileSync(join(process.cwd(), file), JSON.stringify({
    kind: "agent", agent, gateway, model: target.model, tier: MODEL_TIER[agent], commit, status,
    totalLlmCalls: calls.length, totalEstimatedCostUsd: costs.length ? Math.round(costs.reduce((a, b) => a + b, 0) * 10000) / 10000 : null, events,
  }, null, 2) + "\n");
  console.log(`report: ${file}${gateway === "local" ? " (local model: not evidence, not committed)" : ""}`);
  process.exit(status === "completed" ? 0 : 1);
}

main().catch((e) => {
  console.error(`agent test failed: ${(e as Error).message}`);
  process.exit(1);
});
