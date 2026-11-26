// specs/12 §2–§3 (specs/11 §5a) — step inputs and verified step outputs.
import { z } from "zod";
import { CommitmentState, Certainty, OwedBy, SpeechAct, UpdateKind } from "./enums";
import { ChallengeItem, ContextFact, DiscoveredSpan, ExtractionPlan, OwnerItem } from "./agents";
import { CommitmentId, IsoDate, PersonId, SpanId, Text200, Text600, Text80 } from "./primitives";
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
    speechAct: SpeechAct,
    condition: Condition.nullable(),
    trigger: Trigger.nullable(),
    acceptance: Acceptance,
    isCandidate: z.boolean(),
    title: Text80,
    action: Text200,
    proposedCriteria: z.array(Text200).max(3),
    certainty: Certainty,
    reason: Text200,
  })
  .refine((s) => !s.isCandidate || s.proposedCriteria.length >= 1, "a candidate needs 1–3 proposed criteria");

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
