// specs/13 §12 (D-055) — server-side run cap and step limit. Reads MAX_LLM_CALLS_PER_RUN.
import "server-only";
import type { AgentId, Workflow } from "@/lib/schemas";
import { WORKFLOW_CAPS, stepCap } from "@/lib/engines/budget";

/** Effective run cap: the workflow ceiling, lowered (never raised) by MAX_LLM_CALLS_PER_RUN. */
export function runCap(workflow: Workflow, env: Record<string, string | undefined> = process.env): number {
  const ceiling = WORKFLOW_CAPS[workflow];
  const raw = Number(env.MAX_LLM_CALLS_PER_RUN);
  return Number.isInteger(raw) && raw > 0 ? Math.min(ceiling, raw) : ceiling;
}

export type StepBudget = { ok: true; limit: number } | { ok: false; code: "RUN_CAP" };

/** Server check for one step request: RUN_CAP when the run is spent; otherwise the call limit for this step. */
export function stepBudget(
  workflow: Workflow, agent: AgentId, runLlmCallsSoFar: number, allowedCallsFromClient: number,
  env: Record<string, string | undefined> = process.env,
): StepBudget {
  const cap = runCap(workflow, env);
  if (runLlmCallsSoFar >= cap) return { ok: false, code: "RUN_CAP" };
  // Per-step caps alone bound a run even if the client lies about allowedCalls.
  return { ok: true, limit: Math.min(stepCap(agent), allowedCallsFromClient, cap - runLlmCallsSoFar) };
}
