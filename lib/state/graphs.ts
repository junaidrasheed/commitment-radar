// specs/12 §1 — workflow graphs and the step failure policy (§1a). Isomorphic.
import type { AgentId, EngineStepId, Workflow } from "@/lib/schemas";

export type StepDef = {
  id: string;
  agent: AgentId | EngineStepId;
  runsOn: "server" | "client";
  deps: string[];
  policy: "blocking" | "degradable";
};

export const GRAPHS: Record<Workflow, StepDef[]> = {
  extraction: [
    { id: "plan", agent: "supervisor", runsOn: "server", deps: [], policy: "degradable" },
    { id: "discover", agent: "discovery", runsOn: "server", deps: ["plan"], policy: "blocking" },
    { id: "classify", agent: "classification", runsOn: "server", deps: ["discover"], policy: "blocking" },
    { id: "context", agent: "contextInvestigator", runsOn: "server", deps: ["classify"], policy: "degradable" },
    { id: "owner", agent: "ownership", runsOn: "server", deps: ["classify", "context"], policy: "degradable" },
    { id: "deadline", agent: "deadline", runsOn: "server", deps: ["classify", "context"], policy: "degradable" },
    { id: "assemble", agent: "assemble", runsOn: "client", deps: ["owner", "deadline"], policy: "blocking" },
    { id: "challenge", agent: "challenger", runsOn: "server", deps: ["assemble"], policy: "degradable" },
  ],
  verification: [{ id: "verify", agent: "verification", runsOn: "server", deps: [], policy: "degradable" }],
  clarification: [{ id: "draft", agent: "drafting", runsOn: "server", deps: [], policy: "degradable" }],
  risk_review: [{ id: "risk_notes", agent: "riskEscalation", runsOn: "server", deps: [], policy: "degradable" }],
};

/** WF-4 adds one `draft:<commitmentId>` step per ticked commitment (≤ 5). */
export function riskReviewGraph(draftFor: string[]): StepDef[] {
  return [
    ...GRAPHS.risk_review,
    ...draftFor.slice(0, 5).map((id): StepDef => ({ id: `draft:${id}`, agent: "drafting", runsOn: "server", deps: ["risk_notes"], policy: "degradable" })),
  ];
}

export const FIRST_STEP: Record<Workflow, string> = { extraction: "plan", verification: "verify", clarification: "draft", risk_review: "risk_notes" };

export function stepDef(workflow: Workflow, stepId: string): StepDef | undefined {
  if (workflow === "risk_review" && stepId.startsWith("draft:")) return riskReviewGraph([stepId.slice(6)])[1];
  return GRAPHS[workflow].find((s) => s.id === stepId);
}

/** Terminal codes stop scheduling and fail the run (specs/12 §1a). */
export const TERMINAL_CODES = new Set(["LLM_AUTH", "LLM_BUDGET", "LLM_MODEL", "NO_ACCESS", "RUN_LIMIT", "LIVE_DISABLED", "BAD_REQUEST", "NOT_FOUND", "RUN_CAP"]);
/** Codes the runner retries automatically once after 3 s (specs/12 §5). */
export const AUTO_RETRY_CODES = new Set(["LLM_RATE_LIMIT", "LLM_UNAVAILABLE", "STEP_TIMEOUT", "RATE_LIMITED", "OUTPUT_INVALID", "TOOL_CAP", "INTERNAL"]);
