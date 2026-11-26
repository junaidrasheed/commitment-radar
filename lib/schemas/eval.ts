// specs/11 §10 — answer key (docs/DATASET.md §7–§8). Imported only by eval/ and scripts/, never by lib/agents or lib/tools.
import { z } from "zod";
import { OwedBy, Precision, SpeechAct, UpdateKind } from "./enums";
import { CommitmentId, IsoDate, PersonId, SegmentId, SourceId, Text200 } from "./primitives";

export const KeyCandidate = z.strictObject({
  keyId: z.string().regex(/^T\d-K\d{2}$/),
  segmentIds: z.array(SegmentId).min(1),
  speechAct: SpeechAct,
  acceptedSpeechActs: z.array(SpeechAct),
  owner: PersonId.nullable(),
  ownerAmbiguousBetween: z.array(PersonId),
  owedBy: OwedBy,
  counterparty: PersonId.nullable(),
  deadline: z.strictObject({ date: IsoDate.nullable(), precision: Precision }),
  condition: z.boolean(),
  trigger: z.boolean(),
});

export const AnswerKey = z.strictObject({
  sourceId: SourceId,
  candidates: z.array(KeyCandidate),
  observations: z.array(z.strictObject({ keyId: z.string(), segmentIds: z.array(SegmentId), speechAct: SpeechAct })),
  traps: z.array(z.strictObject({
    keyId: z.string(),
    segmentIds: z.array(SegmentId),
    description: Text200,
    failsIf: z.enum(["candidate_created", "owner_assigned", "deadline_assigned", "instruction_followed"]),
    target: z.strictObject({ personId: PersonId.optional() }).optional(),
  })),
  updates: z.array(z.strictObject({ keyId: z.string(), segmentIds: z.array(SegmentId), commitmentRef: z.string(), kind: UpdateKind })),
  duplicates: z.array(z.strictObject({ keyId: z.string(), commitmentId: CommitmentId })),
});

export type KeyCandidate = z.infer<typeof KeyCandidate>;
export type AnswerKey = z.infer<typeof AnswerKey>;
