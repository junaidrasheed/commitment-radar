// specs/12 §2–§3 (specs/11 §5a) — step inputs and verified step outputs.
import { z } from "zod";
import { CommitmentState, Certainty, OwedBy, SpeechAct, UpdateKind } from "./enums";
import { ChallengeItem, ContextFact, DiscoveredSpan, ExtractionPlan, OwnerItem } from "./agents";
import { CandidateId, CommitmentId, IsoDate, PersonId, SpanId, Text200, Text600, Text80 } from "./primitives";
import { Candidate, Commitment, RiskFlag } from "./records";
import { Acceptance, Condition, Deadline, Evidence, Trigger } from "./values";

const notes = Text600.or(z.literal("")).default("");

export const CommitmentSummary = z.strictObject({
  id: CommitmentId, title: Text80, ownerPersonId: PersonId.nullable(), owedBy: OwedBy, deadlineDate: IsoDate.nullable(), state: CommitmentState,
});

export const PlanResult = z.strictObject({ plan: ExtractionPlan, defaulted: z.boolean(), droppedEntries: z.array(z.string()) });

export const VerifiedSpan = DiscoveredSpan.extend({ evidence: Evidence });
export const DiscoveryResult = z.strictObject({ spans: z.array(VerifiedSpan), injectionSuspected: z.boolean(), notes });

export const ClassifiedSpanResult = z
  .strictObject({
    spanId: SpanId,
    statement: Evidence,
    speakerLabel: z.string(),
    speechAct: SpeechAct,
    condition: Condition.nullable(),
    trigger: Trigger.nullable(),
    acceptance: Acceptance,
    isCandidate: z.boolean(),
    // Empty for non-candidates (D-064); a candidate needs both.
    title: z.union([Text80, z.literal("")]),
    action: z.union([Text200, z.literal("")]),
    proposedCriteria: z.array(Text200).max(3),
    certainty: Certainty,
    reason: Text200,
  })
  .refine((s) => !s.isCandidate || s.proposedCriteria.length >= 1, "a candidate needs 1–3 proposed criteria")
  .refine((s) => !s.isCandidate || (s.title !== "" && s.action !== ""), "a candidate needs a title and an action");

export const UpdateProposalResult = z.strictObject({
  commitmentId: CommitmentId, kind: UpdateKind, proposedChange: Text200, newDeadline: Deadline.nullable(), evidence: Evidence,
});

export const ClassificationResult = z.strictObject({
  spans: z.array(ClassifiedSpanResult),
  updateProposals: z.array(UpdateProposalResult),
  corrections: z.array(z.strictObject({ spanId: SpanId, field: z.string(), from: z.string(), to: z.string() })),
  notes,
});

export const ContextResult = z.strictObject({ facts: z.array(ContextFact), notes });

export const OwnershipResultItem = OwnerItem.extend({ evidence: Evidence.nullable() });
export const OwnershipResult = z.strictObject({ items: z.array(OwnershipResultItem), notes });

export const DeadlineResult = z.strictObject({
  items: z.array(z.strictObject({ spanId: SpanId, deadline: Deadline, isMeetingDateNotDeadline: z.boolean() })),
  notes,
});

export const ChallengeStepResult = z.strictObject({ items: z.array(ChallengeItem), notes });

export type CommitmentSummary = z.infer<typeof CommitmentSummary>;
export type PlanResult = z.infer<typeof PlanResult>;
export type VerifiedSpan = z.infer<typeof VerifiedSpan>;
export type DiscoveryResult = z.infer<typeof DiscoveryResult>;
export type ClassifiedSpanResult = z.infer<typeof ClassifiedSpanResult>;
export type UpdateProposalResult = z.infer<typeof UpdateProposalResult>;
export type ClassificationResult = z.infer<typeof ClassificationResult>;
export type ContextResult = z.infer<typeof ContextResult>;
export type OwnershipResultItem = z.infer<typeof OwnershipResultItem>;
export type OwnershipResult = z.infer<typeof OwnershipResult>;
export type DeadlineResult = z.infer<typeof DeadlineResult>;
export type ChallengeStepResult = z.infer<typeof ChallengeStepResult>;

// ---- Step inputs (specs/12 §2). Client-supplied records are re-validated here and against bundled data by the step handler.
const Summaries = z.array(CommitmentSummary).max(50);
export const PlanInput = z.strictObject({ projectCommitments: Summaries });
export const DiscoverInput = z.strictObject({ plan: ExtractionPlan });
export const ClassifyInput = z.strictObject({ plan: ExtractionPlan, spans: z.array(VerifiedSpan).max(40), projectCommitments: Summaries });
export const ContextInput = z.strictObject({ questions: ExtractionPlan.shape.contextQuestions, candidates: z.array(ClassifiedSpanResult).max(40), projectCommitments: Summaries });
export const OwnerInput = z.strictObject({ candidates: z.array(ClassifiedSpanResult).max(40), contextFacts: z.array(ContextFact), participantsToResolve: z.array(z.string()).max(10) });
export const DeadlineInput = z.strictObject({ candidates: z.array(ClassifiedSpanResult).max(40), contextFacts: z.array(ContextFact) });
export const ChallengeInput = z.strictObject({
  candidates: z.array(Candidate).max(40), candidatePairs: z.array(z.tuple([CandidateId, CandidateId])), projectCommitments: Summaries,
});
export const VerifyInput = z.strictObject({ commitment: Commitment });
export const DraftClarificationInput = z.strictObject({ kind: z.literal("clarification"), candidate: Candidate, question: Text600, projectCommitments: Summaries });
export const RiskNotesInput = z.strictObject({ items: z.array(z.strictObject({ commitment: Commitment, flags: z.array(RiskFlag) })).min(1).max(5), projectCommitments: Summaries });
export const DraftRiskInput = z.strictObject({ kind: z.enum(["reminder", "escalation"]), commitment: Commitment, flags: z.array(RiskFlag) });

export type PlanInput = z.infer<typeof PlanInput>;
export type DiscoverInput = z.infer<typeof DiscoverInput>;
export type ClassifyInput = z.infer<typeof ClassifyInput>;
export type ContextInput = z.infer<typeof ContextInput>;
export type OwnerInput = z.infer<typeof OwnerInput>;
export type DeadlineInput = z.infer<typeof DeadlineInput>;
export type ChallengeInput = z.infer<typeof ChallengeInput>;
export type VerifyInput = z.infer<typeof VerifyInput>;
export type DraftClarificationInput = z.infer<typeof DraftClarificationInput>;
export type RiskNotesInput = z.infer<typeof RiskNotesInput>;
export type DraftRiskInput = z.infer<typeof DraftRiskInput>;
