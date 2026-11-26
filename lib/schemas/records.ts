// specs/11 §6 — business records (seed files and browser overlay).
import { z } from "zod";
import {
  CandidateStatus, CommitmentState, CriterionStatus, DraftKind, DraftStatus, OwedBy, ReviewReason, RiskRule, Severity,
  SpeechAct, UpdateKind, UpdateStatus, VerdictValue, VerificationMethod, AgentId,
} from "./enums";
import {
  ArtifactId, AuditId, CandidateId, CommitmentId, DraftId, EpochMs, IsoDateTime, ObservationId, PersonId, ProjectId,
  RunId, SegmentId, SourceId, Text200, Text600, Text80, UpdateId, VerificationId, WorkspaceId,
} from "./primitives";
import {
  Acceptance, ArtifactEvidence, ChallengeResult, Condition, Deadline, Evidence, FieldCertainty, OwnerProposal, OwnerRef, Trigger,
} from "./values";
import { ContextFact } from "./agents";

export const EvidenceRef = z.union([
  z.strictObject({ segmentId: SegmentId }),
  z.strictObject({ commitmentId: CommitmentId }),
  z.strictObject({ artifactId: ArtifactId }),
]);

export const Candidate = z.strictObject({
  id: CandidateId,
  workspaceId: WorkspaceId,
  sourceId: SourceId,
  runId: RunId,
  title: Text80,
  action: Text200,
  speechAct: SpeechAct,
  condition: Condition.nullable(),
  trigger: Trigger.nullable(),
  acceptance: Acceptance,
  ownerProposal: OwnerProposal,
  counterpartyPersonId: PersonId.nullable(),
  owedBy: OwedBy,
  deadlineProposal: Deadline,
  proposedCriteria: z.array(Text200).min(1).max(3),
  evidence: z.array(Evidence).min(1).refine((e) => e[0]?.kind === "statement", "first evidence item must be the statement"),
  fieldCertainty: FieldCertainty,
  contextFacts: z.array(ContextFact),
  challenge: ChallengeResult,
  possibleDuplicates: z.array(CommitmentId),
  duplicateOf: CommitmentId.nullable(),
  reviewReasons: z.array(ReviewReason),
  status: CandidateStatus,
  clarification: z.strictObject({ question: Text600, draftId: DraftId.nullable(), answer: Text600.nullable() }).nullable(),
  rejectionReason: Text200.nullable(),
  createdAt: IsoDateTime,
});

export const Observation = z.strictObject({
  id: ObservationId,
  sourceId: SourceId,
  runId: RunId,
  speechAct: z.enum(["intention", "discussion", "declined", "unclear", "offer"]),
  evidence: Evidence,
  note: Text200,
  injection: z.boolean(),
});

export const Commitment = z.strictObject({
  id: CommitmentId,
  workspaceId: WorkspaceId,
  candidateId: CandidateId.nullable(),
  projectId: ProjectId,
  title: Text80,
  description: Text600,
  owner: OwnerRef,
  owedBy: OwedBy,
  counterpartyPersonId: PersonId.nullable(),
  deadline: Deadline,
  condition: Condition.nullable(),
  trigger: Trigger.nullable(),
  completionCriteria: z.array(Text200).min(1),
  state: CommitmentState,
  stateReason: Text200.nullable(),
  doneReport: z.strictObject({ reportedBy: PersonId, note: Text200, at: IsoDateTime }).nullable(),
  rescheduleCount: z.number().int().nonnegative(),
  evidence: z.array(Evidence),
  // D-077: the tracker ticket this commitment is tracked in; null for commitments confirmed from a run.
  trackerRef: ArtifactId.nullable().default(null),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});

export const UpdateProposal = z.strictObject({
  id: UpdateId,
  sourceId: SourceId,
  runId: RunId,
  commitmentId: CommitmentId,
  kind: UpdateKind,
  proposedChange: Text200,
  newDeadline: Deadline.nullable(),
  evidence: Evidence,
  status: UpdateStatus,
});

export const PerCriterion = z.strictObject({
  criterion: Text200,
  status: CriterionStatus,
  evidence: z.array(ArtifactEvidence),
  note: Text200,
});

export const VerificationRecord = z.strictObject({
  id: VerificationId,
  commitmentId: CommitmentId,
  method: VerificationMethod,
  verdict: VerdictValue,
  perCriterion: z.array(PerCriterion),
  rationale: Text600,
  runId: RunId.nullable(),
  decision: z.enum(["accepted", "overridden", "pending"]),
  overrideVerdict: VerdictValue.nullable(),
  overrideReason: Text200.nullable(),
  attestationNote: Text600.nullable(),
  decidedAt: IsoDateTime.nullable(),
  createdAt: IsoDateTime,
});

export const Draft = z.strictObject({
  id: DraftId,
  kind: DraftKind,
  candidateId: CandidateId.nullable(),
  commitmentId: CommitmentId.nullable(),
  recipientPersonId: PersonId,
  subject: Text80,
  body: z.string().min(1),
  reason: Text200,
  evidenceRefs: z.array(EvidenceRef),
  runId: RunId.nullable(),
  status: DraftStatus,
  editedByManager: z.boolean(),
  createdAt: IsoDateTime,
});

export const AuditAction = z.enum([
  "run_started", "run_completed", "run_failed", "candidate_created", "candidate_cleared", "candidate_restored",
  "candidate_confirmed", "candidate_edited", "candidate_rejected", "clarification_requested", "clarification_answered",
  "candidate_marked_duplicate", "commitment_transition", "commitment_edited", "verification_recorded",
  "verification_decided", "draft_created", "draft_edited", "draft_discarded", "update_accepted", "update_rejected",
  "clock_changed", "demo_reset",
]);

export const AuditEvent = z.strictObject({
  id: AuditId,
  atDemo: IsoDateTime,
  atReal: EpochMs,
  actor: z.union([z.literal("manager"), z.literal("system"), AgentId]),
  action: AuditAction,
  subjectType: z.enum(["candidate", "commitment", "draft", "verification", "run", "workspace"]),
  subjectId: z.string(),
  before: z.record(z.string(), z.unknown()).nullable(),
  after: z.record(z.string(), z.unknown()).nullable(),
  reason: Text200.nullable(),
});

export const RiskFlag = z.strictObject({ rule: RiskRule, severity: Severity, reason: Text200 });
export const RiskResult = z.strictObject({ commitmentId: CommitmentId, flags: z.array(RiskFlag), level: Severity.nullable() });

export type Candidate = z.infer<typeof Candidate>;
export type Observation = z.infer<typeof Observation>;
export type Commitment = z.infer<typeof Commitment>;
export type UpdateProposal = z.infer<typeof UpdateProposal>;
export type VerificationRecord = z.infer<typeof VerificationRecord>;
export type Draft = z.infer<typeof Draft>;
export type AuditEvent = z.infer<typeof AuditEvent>;
export type AuditAction = z.infer<typeof AuditAction>;
export type RiskFlag = z.infer<typeof RiskFlag>;
export type RiskResult = z.infer<typeof RiskResult>;
