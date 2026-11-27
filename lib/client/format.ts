// Display helpers and plain-language labels (specs/15 §4, §8).
import { DateTime } from "luxon";
import type { AgentId, CandidateStatus, CommitmentState, Deadline, ErrorCode, OwnerRef, ReviewReason, Severity, SpeechAct, Workflow } from "@/lib/schemas";
import { personById, teamById } from "./data";

const TZ = "Asia/Karachi";
export const dt = (iso: string) => DateTime.fromISO(iso, { setZone: true }).setZone(TZ);
export const fmtDay = (iso: string) => dt(iso).toFormat("ccc d LLL");
export const fmtDateTime = (iso: string) => dt(iso).toFormat("ccc d LLL, HH:mm");
export const fmtClock = (iso: string) => `As of ${dt(iso).toFormat("ccc d LLL yyyy, HH:mm")} PKT`;

export function fmtDeadline(d: Deadline): string {
  if (!d.date) return d.alternatives.length ? `Unresolved — could mean ${d.alternatives.map((a) => fmtDay(a)).join(" or ")}` : "No deadline";
  const day = DateTime.fromISO(d.date).toFormat("ccc d LLL");
  if (d.precision === "datetime" && d.time) return `${day}, ${d.time}`;
  if (d.precision === "daypart" && d.daypart) return `${day}, ${d.daypart.replace(/_/g, " ")}`;
  if (d.precision === "week") return `Week of ${day}`;
  return day;
}

export const personName = (id: string | null | undefined) => personById(id)?.name ?? null;
export function ownerName(o: OwnerRef): string | null {
  if (o.personId) return personName(o.personId);
  if (o.teamId) return teamById(o.teamId)?.name ?? o.teamId;
  return null;
}
export const isClientPerson = (id: string | null | undefined) => (personById(id)?.organisation ?? "internal") !== "internal";

export const SPEECH_ACT: Record<SpeechAct, string> = {
  promise: "Promise", accepted_request: "Accepted request", assigned_request: "Assigned request", offer: "Accepted offer",
  intention: "Intention", discussion: "Discussion", declined: "Declined or withdrawn", unclear: "Unclear",
};
export const CANDIDATE_STATUS: Record<CandidateStatus, string> = {
  pending_review: "Suggested", needs_clarification: "Needs clarification", cleared: "Cleared by Challenger", rejected: "Rejected", duplicate: "Duplicate", confirmed: "Confirmed",
};
export const STATE: Record<CommitmentState, string> = {
  open: "Open", in_progress: "In progress", blocked: "Blocked", done_reported: "Done (reported)", verified: "Verified", disputed: "Disputed", cancelled: "Cancelled",
};
export const RISK: Record<Severity, string> = { high: "High risk", medium: "At risk", low: "Watch" };
export const REVIEW_REASON: Record<ReviewReason, string> = {
  owner_unresolved: "Owner unresolved", owner_ambiguous: "Owner ambiguous", deadline_unresolved: "No deadline", deadline_ambiguous: "Deadline ambiguous",
  acceptance_not_evidenced: "Acceptance not evidenced", conditional: "Conditional", has_trigger: "Starts on a trigger", context_not_investigated: "Context not investigated",
  challenger_flag: "Flagged by Challenger", not_challenged: "Not challenged", possible_duplicate: "Possible duplicate", resolution_failed: "Resolution failed",
};
export const WORKFLOW: Record<Workflow, string> = { extraction: "Find commitments", verification: "Verify completion", clarification: "Draft clarification", risk_review: "Risk review" };
/** One-word agent names (specs/10 §1a, D-060). Display-only: AgentIds and prompts are unchanged. */
export const AGENT: Record<AgentId | "assemble", string> = {
  supervisor: "Planner", discovery: "Scout", classification: "Classifier", contextInvestigator: "Investigator", ownership: "Attributor",
  deadline: "Timekeeper", challenger: "Skeptic", verification: "Auditor", drafting: "Scribe", riskEscalation: "Sentinel", assemble: "Engine",
};
export const AGENT_ROLE: Record<AgentId | "assemble", string> = {
  supervisor: "Decides which checks a meeting needs and makes the plan visible",
  discovery: "Finds every statement that might create or change an obligation",
  classification: "Decides whether each statement is a real commitment, and its conditions",
  contextInvestigator: "Resolves references using earlier meetings and existing commitments",
  ownership: "Works out who owns it and who it's owed to, from the directory",
  deadline: "Turns the deadline phrase into a date, only through the date tool",
  challenger: "Tries to prove each suggestion wrong before a person sees it",
  verification: "Checks the tracker ticket and its linked documents to see whether \"done\" is really done",
  drafting: "Writes short clarification drafts; never sends anything",
  riskEscalation: "Writes impact notes for at-risk commitments",
  assemble: "Deterministic engine, no AI: combines the agents' results into suggestions",
};

export function errorMessage(code: ErrorCode | string, where: "step" | "access" = "step"): string {
  switch (code) {
    case "NO_ACCESS": return "Live runs need the access code from the submission summary.";
    case "RUN_LIMIT": return "You've used today's live runs. Recorded runs still work.";
    // specs/15 §8: each cause says what it is, so a failed live run can be diagnosed from the screen.
    case "LIVE_DISABLED": return "Live runs aren't set up on this server yet (model or access code missing). Recorded runs still work.";
    case "LLM_AUTH": return "The model gateway rejected the key. Live runs are unavailable; recorded runs still work.";
    case "LLM_BUDGET": return "The model budget for this key is used up. Live runs are unavailable; recorded runs still work.";
    case "LLM_MODEL": return "The model gateway doesn't offer the model this server is set to use. Live runs are unavailable; recorded runs still work.";
    case "RATE_LIMITED": return where === "access" ? "Too many attempts. Try again in 10 minutes." : "The model is busy. Try again in a minute.";
    case "LLM_RATE_LIMIT": return "The model is busy. Try again in a minute.";
    case "LLM_UNAVAILABLE": case "STEP_TIMEOUT": case "INTERNAL": return "This step didn't finish. Retry it — completed steps are kept.";
    case "OUTPUT_INVALID": case "TOOL_CAP": return "The agent's answer didn't pass our checks. Retry the step.";
    case "RUN_CAP": return "This run reached its model-call limit.";
    case "INTERRUPTED": return "This run was interrupted. Retry the step to continue.";
    case "CANCELLED": return "Run cancelled. Completed steps are kept.";
    default: return "Something went wrong with this request.";
  }
}

export const randomId = (n = 8) => {
  const chars = "0123456789abcdefghijklmnopqrstuvwxyz";
  const bytes = new Uint8Array(n);
  globalThis.crypto.getRandomValues(bytes);
  return [...bytes].map((b) => chars[b % 36]).join("");
};
