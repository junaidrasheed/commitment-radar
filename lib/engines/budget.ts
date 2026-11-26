// specs/13 §12 (D-055) — isomorphic cap tables and the allowedCalls formula. No env access here;
// the server applies MAX_LLM_CALLS_PER_RUN in lib/server/budget.ts.
import type { AgentId, Workflow } from "@/lib/schemas";

export const WORKFLOW_CAPS: Record<Workflow, number> = { extraction: 45, verification: 10, clarification: 5, risk_review: 35 };

/** Tool caps per agent (specs/10 §3); step cap = toolCap + 2. */
export const TOOL_CAPS: Record<AgentId, number> = {
  supervisor: 3, discovery: 6, classification: 0, contextInvestigator: 6, ownership: 6, deadline: 6, challenger: 8,
  verification: 8, drafting: 3, riskEscalation: 6,
};
export const stepCap = (agent: AgentId) => TOOL_CAPS[agent] + 2;

/** Model tier per agent (specs/10 §4, D-062): strong = LITELLM_MODEL (Sonnet 5.5), fast = LITELLM_MODEL_FAST (Haiku 5.5). */
export type ModelTier = "strong" | "fast";
export const MODEL_TIER: Record<AgentId, ModelTier> = {
  supervisor: "fast", discovery: "fast", classification: "strong", contextInvestigator: "fast", ownership: "fast",
  deadline: "fast", challenger: "strong", verification: "strong", drafting: "fast", riskEscalation: "fast",
};

export const RESERVED_CALLS_PER_PENDING_STEP = 2;
export const LIVE_RUNS_PER_DAY = 3;

/**
 * allowedCalls = min(stepCap, runCap − runLlmCallsSoFar − 2 × otherStepsNotCompleted) (specs/12 §4).
 * `otherStepsNotCompleted` counts the run's other server steps not yet completed, including those in flight.
 * A result < 2 means the step must not start (the run ends with RUN_CAP).
 */
export function allowedCalls(agentStepCap: number, runCap: number, runLlmCallsSoFar: number, otherStepsNotCompleted: number): number {
  return Math.min(agentStepCap, runCap - runLlmCallsSoFar - RESERVED_CALLS_PER_PENDING_STEP * otherStepsNotCompleted);
}

export const canStart = (allowed: number) => allowed >= 2;
