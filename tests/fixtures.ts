// Builders for step outputs and candidates from the bundled dataset (no LLM).
import { buildEvidence, isEvidence } from "@/lib/engines/quotes";
import { noDeadline, resolveDate, toDeadline } from "@/lib/engines/dates";
import type {
  Candidate, ClassifiedSpanResult, Evidence, OwnershipResultItem, Precision, SpeechAct, VerifiedSpan,
} from "@/lib/schemas";
import { segment, sources } from "./helpers";

const TZ = "Asia/Karachi";

export function ev(segmentId: string, quote: string | null = null, kind: Evidence["kind"] = "statement"): Evidence {
  const seg = segment(segmentId);
  const e = buildEvidence(seg, quote ?? seg.text, kind);
  if (!isEvidence(e)) throw new Error(`fixture quote not found in ${segmentId}: ${quote}`);
  return e;
}

export function vspan(spanId: string, segmentId: string, cue: VerifiedSpan["cue"] = "obligation"): VerifiedSpan {
  const seg = segment(segmentId);
  return { spanId, segmentId, quote: seg.text, speakerLabel: seg.speakerLabel, cue, relatedSpanIds: [], evidence: ev(segmentId) };
}

export function cspan(spanId: string, segmentId: string, speechAct: SpeechAct, isCandidate: boolean, extra: Partial<ClassifiedSpanResult> = {}): ClassifiedSpanResult {
  return {
    spanId, statement: ev(segmentId), speakerLabel: segment(segmentId).speakerLabel, speechAct, condition: null, trigger: null, acceptance: { status: "not_applicable", evidence: null }, isCandidate,
    title: `Item ${spanId}`, action: `Do item ${spanId}`, proposedCriteria: isCandidate ? ["Deliverable shared"] : [], certainty: "high",
    reason: "Fixture reason.", ...extra,
  };
}

export function owner(spanId: string, personId: string | null, extra: Partial<OwnershipResultItem> = {}): OwnershipResultItem {
  return {
    spanId, owner: { personId, teamId: null }, basis: personId ? "speaker" : null, segmentId: null, quote: null,
    certainty: personId ? "high" : "low", ambiguousBetween: [], counterpartyPersonId: null, owedBy: "firm",
    unresolvedReason: personId ? null : "Not stated", evidence: null, ...extra,
  };
}

export function deadline(spanId: string, sourceId: string, segmentId: string, phrase: string | null) {
  const src = sources().get(sourceId)!.source;
  if (!phrase) return { spanId, deadline: noDeadline(TZ), isMeetingDateNotDeadline: false };
  return { spanId, deadline: toDeadline(phrase, resolveDate(phrase, src.startedAt, TZ), TZ, ev(segmentId, phrase, "deadline")), isMeetingDateNotDeadline: false };
}

let n = 0;
/** A queue-ready candidate shaped like a key candidate (for matcher tests). */
export function cand(o: {
  sourceId: string; segs: string[]; speechAct: SpeechAct; owner?: string | null; ambiguous?: string[]; date?: string | null;
  precision?: Precision; owedBy?: "firm" | "client"; counterparty?: string | null; condition?: boolean; trigger?: boolean;
  status?: Candidate["status"]; reviewReasons?: Candidate["reviewReasons"]; possibleDuplicates?: string[];
}): Candidate {
  const stmt = ev(o.segs[0]!);
  const evidence = o.segs.map((s, i) => (i === 0 ? stmt : ev(s, null, "acceptance")));
  const date = o.date ?? null;
  return {
    id: `CD-fixture0-${String(++n).padStart(2, "0")}`, workspaceId: "ws-kestrel", sourceId: o.sourceId, runId: "run-0a1b2c3d",
    title: "Fixture", action: "Fixture action", speechAct: o.speechAct,
    condition: o.condition ? { text: "Condition", evidence: stmt, date: null } : null,
    trigger: o.trigger ? { text: "Trigger", evidence: stmt } : null, acceptance: { status: "not_applicable", evidence: null },
    ownerProposal: { owner: { personId: o.owner ?? null, teamId: null }, basis: null, evidence: null, certainty: "high", ambiguousBetween: o.ambiguous ?? [], unresolvedReason: null },
    counterpartyPersonId: o.counterparty ?? null, owedBy: o.owedBy ?? "firm",
    deadlineProposal: date ? { ...noDeadline(TZ), date, precision: o.precision ?? "date", unresolvedReason: null, basis: "relative", certainty: "medium" } : noDeadline(TZ),
    proposedCriteria: ["Done"], evidence, fieldCertainty: { speechAct: "high", owner: "high", deadline: "medium", criteria: "medium" },
    contextFacts: [], challenge: null, possibleDuplicates: o.possibleDuplicates ?? [], duplicateOf: null, reviewReasons: o.reviewReasons ?? [],
    status: o.status ?? "pending_review", clarification: null, rejectionReason: null, createdAt: "2026-11-25T18:00:00+05:00",
  };
}
