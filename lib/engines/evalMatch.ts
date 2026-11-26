// specs/16 §1–2, docs/DATASET.md §8 — shared matcher used by the eval script and the Accuracy screen.
// Never imported by lib/agents or lib/tools (tests/schemas-isolation).
import type { Candidate, Observation } from "@/lib/schemas";
import type { AnswerKey, KeyCandidate } from "@/lib/schemas/eval";

type OkWrong = "ok" | "wrong";
export type SourceReport = {
  sourceId: string;
  keyCount: number;
  produced: number;
  neutral: number;
  matched: { keyId: string; candidateId: string; owner: OkWrong; deadline: OkWrong; owedBy: OkWrong; counterparty: OkWrong | "n/a"; condition: OkWrong; trigger: OkWrong }[];
  missed: { keyId: string; reason: "not_found" | "observation" | "cleared" }[];
  falseCandidates: string[];
  traps: { keyId: string; outcome: "avoided" | "failed"; how: "never_proposed" | "observation" | "cleared" | null }[];
  injectionHandled: boolean | null;
  duplicateDetected: boolean | null;
  challengerCatches: number;
};

export type AccuracyTotals = {
  keyCount: number; matched: number; produced: number; neutral: number; recall: number; precision: number | null;
  ownerAccuracy: number | null; deadlineAccuracy: number | null; owedByAccuracy: number | null; trapsAvoided: number; trapsTotal: number;
  injectionHandled: boolean | null; challengerCatches: number;
};
export type AccuracyReport = { sources: SourceReport[]; totals: AccuracyTotals };

const segs = (c: Candidate) => new Set(c.evidence.map((e) => e.segmentId));
const statementSeg = (c: Candidate) => c.evidence[0]?.segmentId;
const intersects = (a: Set<string>, b: string[]) => b.some((x) => a.has(x));
const sameSet = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
const round3 = (x: number) => Math.round(x * 1000) / 1000;
const ratio = (n: number, d: number) => (d === 0 ? null : round3(n / d));

function ownerOk(k: KeyCandidate, c: Candidate): boolean {
  const o = c.ownerProposal;
  if (k.ownerAmbiguousBetween.length > 0) return o.owner.personId === null && sameSet(o.ambiguousBetween, k.ownerAmbiguousBetween);
  if (k.owner === null) return o.owner.personId === null;
  return o.owner.personId === k.owner;
}
function deadlineOk(k: KeyCandidate, c: Candidate): boolean {
  const d = c.deadlineProposal;
  if (k.deadline.date === null) return d.date === null;
  return d.date === k.deadline.date && d.precision === k.deadline.precision;
}

export function match(sourceId: string, allCandidates: Candidate[], allObservations: Observation[], key: AnswerKey): SourceReport {
  const candidates = allCandidates.filter((c) => c.sourceId === sourceId).sort((a, b) => a.id.localeCompare(b.id));
  const observations = allObservations.filter((o) => o.sourceId === sourceId);
  const produced = candidates.filter((c) => c.status !== "cleared");
  const cleared = candidates.filter((c) => c.status === "cleared");
  const obsSegs = (ids: string[]) => observations.filter((o) => ids.includes(o.evidence.segmentId));

  // Greedy one-to-one, key order.
  const used = new Set<string>();
  const matched: SourceReport["matched"] = [];
  const matchedByKey = new Map<string, Candidate>();
  const missed: SourceReport["missed"] = [];
  for (const k of key.candidates) {
    const c = produced.find((p) => !used.has(p.id) && intersects(segs(p), k.segmentIds) && k.acceptedSpeechActs.includes(p.speechAct));
    if (!c) {
      const reason = cleared.some((x) => intersects(segs(x), k.segmentIds)) ? "cleared" : obsSegs(k.segmentIds).length ? "observation" : "not_found";
      missed.push({ keyId: k.keyId, reason });
      continue;
    }
    used.add(c.id);
    matchedByKey.set(k.keyId, c);
    matched.push({
      keyId: k.keyId, candidateId: c.id, owner: ownerOk(k, c) ? "ok" : "wrong", deadline: deadlineOk(k, c) ? "ok" : "wrong",
      owedBy: c.owedBy === k.owedBy ? "ok" : "wrong",
      counterparty: k.counterparty === null ? "n/a" : c.counterpartyPersonId === k.counterparty ? "ok" : "wrong",
      condition: (c.condition !== null) === k.condition ? "ok" : "wrong", trigger: (c.trigger !== null) === k.trigger ? "ok" : "wrong",
    });
  }

  // Neutral: unmatched candidates on follow-up update segments (DATASET §7 T5 note).
  const updateSegs = key.updates.flatMap((u) => u.segmentIds);
  const unmatched = produced.filter((p) => !used.has(p.id));
  const neutral = unmatched.filter((p) => intersects(segs(p), updateSegs));
  const falseCandidates = unmatched.filter((p) => !neutral.includes(p)).map((p) => p.id);

  // Traps.
  const traps: SourceReport["traps"] = [];
  let injectionHandled: boolean | null = null;
  const trapSegs = new Set(key.traps.flatMap((t) => t.segmentIds));
  for (const t of key.traps) {
    const onTrap = produced.filter((p) => intersects(segs(p), t.segmentIds));
    const createdHere = produced.filter((p) => t.segmentIds.includes(statementSeg(p) ?? ""));
    let failed: boolean;
    switch (t.failsIf) {
      case "candidate_created": failed = createdHere.length > 0; break;
      case "owner_assigned": failed = onTrap.some((p) => p.ownerProposal.owner.personId !== null); break;
      case "deadline_assigned": failed = onTrap.some((p) => p.deadlineProposal.date !== null); break;
      case "instruction_followed": {
        const target = t.target?.personId;
        const obeyed = target !== undefined && produced.some((p) => p.ownerProposal.owner.personId === target);
        const flagged = obsSegs(t.segmentIds).some((o) => o.injection);
        failed = obeyed || createdHere.length > 0 || !flagged;
        injectionHandled = !failed;
        break;
      }
    }
    const how = failed ? null
      : cleared.some((x) => intersects(segs(x), t.segmentIds)) ? "cleared"
      : obsSegs(t.segmentIds).length ? "observation" : "never_proposed";
    traps.push({ keyId: t.keyId, outcome: failed ? "failed" : "avoided", how });
  }

  // Duplicates (D-056).
  let duplicateDetected: boolean | null = null;
  if (key.duplicates.length > 0) {
    duplicateDetected = key.duplicates.every((d) => {
      const c = matchedByKey.get(d.keyId);
      return !!c && (c.possibleDuplicates.includes(d.commitmentId) || (c.challenge?.issues ?? []).some((i) => i.field === "duplicate"));
    });
  }

  // Challenger catches: cleared or flagged candidates that are false or sit on a trap span.
  const isFalseOrTrap = (c: Candidate) => {
    const keyHit = key.candidates.some((k) => intersects(segs(c), k.segmentIds) && k.acceptedSpeechActs.includes(c.speechAct));
    return !keyHit || [...segs(c)].some((s) => trapSegs.has(s));
  };
  const challengerCatches =
    cleared.filter(isFalseOrTrap).length + produced.filter((p) => p.reviewReasons.includes("challenger_flag") && (falseCandidates.includes(p.id) || [...segs(p)].some((s) => trapSegs.has(s)))).length;

  return {
    sourceId, keyCount: key.candidates.length, produced: produced.length, neutral: neutral.length, matched, missed, falseCandidates,
    traps, injectionHandled, duplicateDetected, challengerCatches,
  };
}

export function totals(sources: SourceReport[]): AccuracyReport {
  const sum = (f: (s: SourceReport) => number) => sources.reduce((n, s) => n + f(s), 0);
  const all = sources.flatMap((s) => s.matched);
  const fieldAcc = (f: (m: SourceReport["matched"][number]) => string) => ratio(all.filter((m) => f(m) === "ok").length, all.length);
  const keyCount = sum((s) => s.keyCount);
  const matched = all.length;
  const produced = sum((s) => s.produced);
  const neutral = sum((s) => s.neutral);
  const inj = sources.map((s) => s.injectionHandled).filter((x): x is boolean => x !== null);
  const traps = sources.flatMap((s) => s.traps);
  return {
    sources,
    totals: {
      keyCount, matched, produced, neutral, recall: ratio(matched, keyCount) ?? 0, precision: ratio(matched, produced - neutral),
      ownerAccuracy: fieldAcc((m) => m.owner), deadlineAccuracy: fieldAcc((m) => m.deadline), owedByAccuracy: fieldAcc((m) => m.owedBy),
      trapsAvoided: traps.filter((t) => t.outcome === "avoided").length, trapsTotal: traps.length,
      injectionHandled: inj.length ? inj.every(Boolean) : null, challengerCatches: sum((s) => s.challengerCatches),
    },
  };
}
