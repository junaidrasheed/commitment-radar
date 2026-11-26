// specs/11 §5 — agent outputs (before post-checks).
// `notes` accepts an empty string (default "") so a missing note never costs a repair call (specs/11 §5).
import { z } from "zod";
import {
  AcceptanceStatus, Certainty, ChallengeVerdictValue, Check, CriterionStatus, Cue, DraftKind, NextStep, OwedBy, OwnerBasis,
  SpeechAct, UpdateKind, VerdictValue,
} from "./enums";
import {
  ArtifactId, CandidateId, CommitmentId, IsoDate, PersonId, SegmentId, SourceId, SpanId, TeamId, Text200, Text600, Text80,
} from "./primitives";
import { ArtifactEvidence, ChallengeEvidenceRef, ChallengeIssueField } from "./values";

const notes = Text600.or(z.literal("")).default("");

export const ExtractionPlan = z.strictObject({
  checks: z.array(Check),
  contextQuestions: z.array(z.strictObject({ phrase: Text200, segmentId: SegmentId, why: Text200 })).max(5),
  participantsToResolve: z.array(z.string()).max(10),
  notes,
  reason: Text200,
});

export const DiscoveredSpan = z.strictObject({
  spanId: SpanId,
  segmentId: SegmentId,
  quote: z.string().min(1),
  speakerLabel: z.string(),
  cue: Cue,
  relatedSpanIds: z.array(SpanId),
});
export const DiscoveryOutput = z.strictObject({
  spans: z.array(DiscoveredSpan).max(40),
  injectionSuspected: z.boolean(),
  notes,
});

export const ClassifiedSpan = z.strictObject({
  spanId: SpanId,
  speechAct: SpeechAct,
  condition: z.strictObject({ text: Text200, segmentId: SegmentId, quote: z.string().min(1), date: IsoDate.nullable().default(null) }).nullable().default(null),
  trigger: z.strictObject({ text: Text200, segmentId: SegmentId, quote: z.string().min(1) }).nullable().default(null),
  acceptance: z.strictObject({ status: AcceptanceStatus, segmentId: SegmentId.nullable().default(null), quote: z.string().nullable().default(null) }).nullable().default(null),
  isCandidate: z.boolean(),
  // Empty is allowed for non-candidates (D-064); candidates need both.
  title: z.union([Text80, z.literal("")]).default(""),
  action: z.union([Text200, z.literal("")]).default(""),
  proposedCriteria: z.array(Text200).max(3),
  certainty: Certainty,
  reason: Text200,
})
  .refine((s) => (s.isCandidate ? s.proposedCriteria.length >= 1 : s.proposedCriteria.length === 0), "proposedCriteria: 1–3 if isCandidate, else none")
  .refine((s) => !s.isCandidate || (s.title !== "" && s.action !== ""), "title and action are required when isCandidate is true");
export const UpdateProposalDraft = z.strictObject({
  commitmentId: CommitmentId,
  kind: UpdateKind,
  proposedChange: Text200,
  newDeadlinePhrase: z.string().nullable().default(null),
  segmentId: SegmentId,
  quote: z.string().min(1),
});
export const ClassificationOutput = z.strictObject({
  spans: z.array(ClassifiedSpan),
  updateProposals: z.array(UpdateProposalDraft).default([]),
  notes,
});

export const ContextFact = z.strictObject({
  question: Text200,
  answer: Text200.nullable().default(null),
  citations: z.array(z.union([
    z.strictObject({ sourceId: SourceId, segmentId: SegmentId, quote: z.string().min(1) }),
    z.strictObject({ commitmentId: CommitmentId }),
  ])),
  certainty: Certainty,
});
export const ContextOutput = z.strictObject({ facts: z.array(ContextFact), notes });

export const OwnerItem = z.strictObject({
  spanId: SpanId,
  owner: z.strictObject({ personId: PersonId.nullable().default(null), teamId: TeamId.nullable().default(null) }),
  basis: OwnerBasis.nullable().default(null),
  segmentId: SegmentId.nullable().default(null),
  quote: z.string().nullable().default(null),
  certainty: Certainty,
  ambiguousBetween: z.array(PersonId),
  counterpartyPersonId: PersonId.nullable().default(null),
  owedBy: OwedBy,
  unresolvedReason: Text200.nullable().default(null),
});
export const OwnershipOutput = z.strictObject({ items: z.array(OwnerItem), notes });

export const DeadlineItem = z.strictObject({
  spanId: SpanId,
  phrase: z.string().nullable().default(null),
  resolveCallId: z.string().nullable().default(null),
  segmentId: SegmentId.nullable().default(null),
  quote: z.string().nullable().default(null),
  isMeetingDateNotDeadline: z.boolean(),
  unresolvedReason: Text200.nullable().default(null),
});
export const DeadlineOutput = z.strictObject({ items: z.array(DeadlineItem), notes });

export const ChallengeItem = z.strictObject({
  candidateId: CandidateId,
  verdict: ChallengeVerdictValue,
  issues: z.array(z.strictObject({ field: ChallengeIssueField, problem: Text200 })),
  evidence: z.array(ChallengeEvidenceRef),
  reason: Text200,
});
export const ChallengeOutput = z.strictObject({ items: z.array(ChallengeItem), notes });

export const VerificationOutput = z.strictObject({
  commitmentId: CommitmentId,
  perCriterion: z.array(z.strictObject({ criterion: Text200, status: CriterionStatus, evidence: z.array(ArtifactEvidence), note: Text200 })),
  verdict: VerdictValue,
  rationale: Text600,
});

const AgentEvidenceRef = z.union([
  z.strictObject({ segmentId: SegmentId }),
  z.strictObject({ commitmentId: CommitmentId }),
  z.strictObject({ artifactId: ArtifactId }),
]);
export const DraftOutput = z.strictObject({
  kind: DraftKind,
  recipientPersonId: PersonId,
  subject: Text80,
  body: z.string().min(1).refine((b) => b.trim().split(/\s+/).length <= 120, "at most 120 words"),
  reason: Text200,
  evidenceRefs: z.array(AgentEvidenceRef),
});

export const RiskNoteOutput = z.strictObject({
  notes: z.array(z.strictObject({
    commitmentId: CommitmentId,
    impact: Text200.refine((t) => t.split(/\s+/).length <= 50, "at most 50 words"),
    nextStep: NextStep,
    reason: Text200,
    evidenceRefs: z.array(AgentEvidenceRef),
  })),
});

export type ExtractionPlan = z.infer<typeof ExtractionPlan>;
export type DiscoveredSpan = z.infer<typeof DiscoveredSpan>;
export type DiscoveryOutput = z.infer<typeof DiscoveryOutput>;
export type ClassifiedSpan = z.infer<typeof ClassifiedSpan>;
export type ClassificationOutput = z.infer<typeof ClassificationOutput>;
export type ContextFact = z.infer<typeof ContextFact>;
export type ContextOutput = z.infer<typeof ContextOutput>;
export type OwnerItem = z.infer<typeof OwnerItem>;
export type OwnershipOutput = z.infer<typeof OwnershipOutput>;
export type DeadlineItem = z.infer<typeof DeadlineItem>;
export type DeadlineOutput = z.infer<typeof DeadlineOutput>;
export type ChallengeItem = z.infer<typeof ChallengeItem>;
export type ChallengeOutput = z.infer<typeof ChallengeOutput>;
export type VerificationOutput = z.infer<typeof VerificationOutput>;
export type DraftOutput = z.infer<typeof DraftOutput>;
export type RiskNoteOutput = z.infer<typeof RiskNoteOutput>;
