// specs/11 §4 — shared value objects.
import { z } from "zod";
import { AcceptanceStatus, Certainty, ChallengeVerdictValue, Daypart, DeadlineBasis, OwnerBasis, Precision } from "./enums";
import {
  ArtifactId, CommitmentId, IsoDate, IsoDateTime, PersonId, SegmentId, SourceId, TeamId, Text200, TimeOfDay, Tz,
} from "./primitives";

export const EvidenceKind = z.enum(["statement", "owner", "deadline", "condition", "acceptance", "context"]);
export const Evidence = z.strictObject({
  sourceId: SourceId,
  segmentId: SegmentId,
  quote: z.string().min(8),
  startOffset: z.number().int().nonnegative(),
  endOffset: z.number().int().nonnegative(),
  kind: EvidenceKind,
});
export const ArtifactEvidence = z.strictObject({
  artifactId: ArtifactId,
  version: z.string().nullable(),
  shareAt: IsoDateTime.nullable(),
  ticketState: z.string().nullable(),
});
export const Deadline = z
  .strictObject({
    phrase: z.string().nullable(),
    date: IsoDate.nullable(),
    time: TimeOfDay.nullable(),
    precision: Precision,
    daypart: Daypart.nullable(),
    timezone: Tz,
    basis: DeadlineBasis.nullable(),
    evidence: Evidence.nullable(),
    certainty: Certainty,
    alternatives: z.array(IsoDate),
    unresolvedReason: Text200.nullable(),
  })
  .refine((d) => (d.precision === "none") === (d.date === null), "precision 'none' if and only if date is null")
  .refine((d) => d.alternatives.length === 0 || (d.date === null && d.unresolvedReason !== null), "alternatives imply an unresolved date with a reason");
export const Condition = z.strictObject({ text: Text200, evidence: Evidence, date: IsoDate.nullable() });
export const Trigger = z.strictObject({ text: Text200, evidence: Evidence });
export const Acceptance = z.strictObject({ status: AcceptanceStatus, evidence: Evidence.nullable() });
export const OwnerRef = z
  .strictObject({ personId: PersonId.nullable(), teamId: TeamId.nullable() })
  .refine((o) => o.personId === null || o.teamId === null, "at most one of personId and teamId");
export const OwnerProposal = z.strictObject({
  owner: OwnerRef,
  basis: OwnerBasis.nullable(),
  evidence: Evidence.nullable(),
  certainty: Certainty,
  ambiguousBetween: z.array(PersonId),
  unresolvedReason: Text200.nullable(),
});
export const FieldCertainty = z.strictObject({ speechAct: Certainty, owner: Certainty, deadline: Certainty, criteria: Certainty });
export const ChallengeIssueField = z.enum(["speechAct", "owner", "counterparty", "deadline", "condition", "criteria", "duplicate"]);
export const ChallengeEvidenceRef = z.union([
  z.strictObject({ segmentId: SegmentId, quote: z.string() }),
  z.strictObject({ commitmentId: CommitmentId }),
]);
export const ChallengeResult = z
  .strictObject({
    verdict: ChallengeVerdictValue,
    issues: z.array(z.strictObject({ field: ChallengeIssueField, problem: Text200 })),
    evidence: z.array(ChallengeEvidenceRef),
    reason: Text200,
  })
  .nullable();
export const DemoClock = z.strictObject({ base: IsoDateTime, offsetDays: z.number().int().min(0).max(30) });

export type Evidence = z.infer<typeof Evidence>;
export type ArtifactEvidence = z.infer<typeof ArtifactEvidence>;
export type Deadline = z.infer<typeof Deadline>;
export type Condition = z.infer<typeof Condition>;
export type Trigger = z.infer<typeof Trigger>;
export type Acceptance = z.infer<typeof Acceptance>;
export type OwnerRef = z.infer<typeof OwnerRef>;
export type OwnerProposal = z.infer<typeof OwnerProposal>;
export type FieldCertainty = z.infer<typeof FieldCertainty>;
export type ChallengeResult = z.infer<typeof ChallengeResult>;
export type DemoClock = z.infer<typeof DemoClock>;
