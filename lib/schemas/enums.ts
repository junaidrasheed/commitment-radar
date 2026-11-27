// specs/11 §2 — enums.
import { z } from "zod";

export const SpeechAct = z.enum(["promise", "accepted_request", "assigned_request", "offer", "intention", "discussion", "declined", "unclear"]);
export const Cue = z.enum(["obligation", "request", "offer", "decline", "schedule_change", "status_update"]);
export const AcceptanceStatus = z.enum(["explicit", "implied", "not_evidenced", "not_applicable"]);
export const Certainty = z.enum(["high", "medium", "low"]);
export const OwnerBasis = z.enum(["speaker", "explicit_assignment", "accepted_assignment", "context"]);
export const OwedBy = z.enum(["firm", "client"]);
export const Precision = z.enum(["datetime", "daypart", "date", "week", "none"]);
export const Daypart = z.enum(["morning", "afternoon", "evening", "end_of_day"]);
export const DeadlineBasis = z.enum(["explicit", "relative", "inferred"]);
export const Check = z.enum(["OWNER", "DEADLINE", "CONTEXT", "DUPLICATES", "FOLLOWUP_UPDATES"]);
export const ChallengeVerdictValue = z.enum(["uphold", "flag", "reject"]);
export const CandidateStatus = z.enum(["pending_review", "needs_clarification", "confirmed", "rejected", "duplicate", "cleared"]);
export const CommitmentState = z.enum(["open", "in_progress", "blocked", "done_reported", "verified", "disputed", "cancelled"]);
export const VerificationMethod = z.enum(["artifact_check", "manager_attestation"]);
export const VerdictValue = z.enum(["verified", "not_verified", "conflicting", "needs_human_review"]);
export const CriterionStatus = z.enum(["met", "not_met", "conflicting", "unknown"]);
export const DraftKind = z.enum(["clarification", "reminder", "escalation"]);
export const DraftStatus = z.enum(["draft", "discarded"]);
export const UpdateKind = z.enum(["progress", "completion_claim", "reschedule", "blocker", "cancellation"]);
export const UpdateStatus = z.enum(["pending_review", "accepted", "rejected"]);
export const RiskRule = z.enum(["overdue", "done_without_proof", "no_owner", "blocked", "due_soon", "condition_at_risk", "rescheduled"]);
export const Severity = z.enum(["high", "medium", "low"]);
export const NextStep = z.enum(["remind_owner", "escalate_to_manager", "ask_client", "wait"]);
export const Workflow = z.enum(["extraction", "verification", "clarification", "risk_review"]);
export const RunMode = z.enum(["live", "recorded"]);
export const RunStatus = z.enum(["running", "completed", "failed", "cancelled"]);
export const StepStatus = z.enum(["waiting", "running", "completed", "failed", "skipped", "degraded"]);
export const AgentId = z.enum(["supervisor", "discovery", "classification", "contextInvestigator", "ownership", "deadline", "challenger", "verification", "drafting", "riskEscalation"]);
export const EngineStepId = z.enum(["assemble"]);
export const ToolMode = z.enum(["native", "json"]);
export const ReviewReason = z.enum([
  "owner_unresolved", "owner_ambiguous", "deadline_unresolved", "deadline_ambiguous", "acceptance_not_evidenced",
  "conditional", "has_trigger", "context_not_investigated", "challenger_flag", "not_challenged", "possible_duplicate", "resolution_failed",
]);
export const ErrorCode = z.enum([
  "BAD_REQUEST", "NOT_FOUND", "NO_ACCESS", "LIVE_DISABLED", "RUN_LIMIT", "RATE_LIMITED", "RUN_CAP", "LLM_AUTH", "LLM_BUDGET", "LLM_MODEL",
  "LLM_RATE_LIMIT", "LLM_UNAVAILABLE", "STEP_TIMEOUT", "OUTPUT_INVALID", "TOOL_CAP", "INTERRUPTED", "CANCELLED", "INTERNAL",
]);

export const SEVERITY_ORDER: Record<z.infer<typeof Severity>, number> = { high: 3, medium: 2, low: 1 };

export type SpeechAct = z.infer<typeof SpeechAct>;
export type AcceptanceStatus = z.infer<typeof AcceptanceStatus>;
export type Certainty = z.infer<typeof Certainty>;
export type Precision = z.infer<typeof Precision>;
export type Daypart = z.infer<typeof Daypart>;
export type DeadlineBasis = z.infer<typeof DeadlineBasis>;
export type CommitmentState = z.infer<typeof CommitmentState>;
export type CandidateStatus = z.infer<typeof CandidateStatus>;
export type RiskRule = z.infer<typeof RiskRule>;
export type Severity = z.infer<typeof Severity>;
export type VerdictValue = z.infer<typeof VerdictValue>;
export type ReviewReason = z.infer<typeof ReviewReason>;
export type ErrorCode = z.infer<typeof ErrorCode>;
export type AgentId = z.infer<typeof AgentId>;
export type Workflow = z.infer<typeof Workflow>;
export type StepStatus = z.infer<typeof StepStatus>;
export type RunStatus = z.infer<typeof RunStatus>;
export type RunMode = z.infer<typeof RunMode>;
export type ToolMode = z.infer<typeof ToolMode>;
export type EngineStepId = z.infer<typeof EngineStepId>;
export type Check = z.infer<typeof Check>;
export type OwedBy = z.infer<typeof OwedBy>;
export type UpdateKind = z.infer<typeof UpdateKind>;
