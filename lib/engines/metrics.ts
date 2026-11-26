// specs/13 §11, specs/07 — overview metrics. Each metric carries the record IDs behind it (drill-down).
import type { EffectiveState } from "./effective";
import { evaluateRisk } from "./risk";

export type Metric = { value: number; recordIds: string[] };
export type Metrics = {
  open: Metric; dueSoon: Metric; overdue: Metric; doneWithoutProof: Metric; awaitingReview: Metric;
  verifiedThisWeek: Metric; needsClarification: Metric; owedByClients: Metric; atRisk: Metric; headline: string;
};

const OPEN = new Set(["open", "in_progress", "blocked", "disputed"]);
const m = (ids: string[]): Metric => ({ value: ids.length, recordIds: [...ids].sort() });

export function computeMetrics(s: Pick<EffectiveState, "commitments" | "candidates" | "verifications" | "audit">, now: string): Metrics {
  const nowMs = Date.parse(now);
  const risk = new Map(s.commitments.map((c) => [c.id, evaluateRisk(c, now)] as const));
  const has = (id: string, rule: string) => risk.get(id)!.flags.some((f) => f.rule === rule);
  const open = s.commitments.filter((c) => OPEN.has(c.state));

  // Latest transition to verified, from audit events and decided verification records.
  const verifiedAt = new Map<string, number>();
  const note = (id: string, t: number) => verifiedAt.set(id, Math.max(verifiedAt.get(id) ?? 0, t));
  for (const a of s.audit) {
    if (a.action === "commitment_transition" && (a.after as { state?: string } | null)?.state === "verified") note(a.subjectId, Date.parse(a.atDemo));
  }
  for (const v of s.verifications) {
    const verdict = v.overrideVerdict ?? v.verdict;
    if (v.decision !== "pending" && verdict === "verified" && v.decidedAt) note(v.commitmentId, Date.parse(v.decidedAt));
  }
  const weekAgo = nowMs - 7 * 24 * 3600_000;
  const verifiedThisWeek = s.commitments.filter((c) => {
    const t = verifiedAt.get(c.id);
    return c.state === "verified" && t !== undefined && t > weekAgo && t <= nowMs;
  });

  const atRisk = s.commitments.filter((c) => c.owedBy === "firm" && (risk.get(c.id)!.level === "high" || risk.get(c.id)!.level === "medium"));
  const dwp = s.commitments.filter((c) => has(c.id, "done_without_proof"));
  const n = atRisk.length;
  const k = dwp.length;
  const first = n === 0 ? "No client promises are at risk" : `${n} client ${n === 1 ? "promise is" : "promises are"} at risk`;
  const second = k === 0 ? "; every reported completion is verified." : `; ${k} ${k === 1 ? "was" : "were"} reported done without proof.`;

  return {
    open: m(open.map((c) => c.id)),
    dueSoon: m(open.filter((c) => has(c.id, "due_soon")).map((c) => c.id)),
    overdue: m(s.commitments.filter((c) => has(c.id, "overdue")).map((c) => c.id)),
    doneWithoutProof: m(dwp.map((c) => c.id)),
    awaitingReview: m(s.candidates.filter((c) => c.status === "pending_review").map((c) => c.id)),
    verifiedThisWeek: m(verifiedThisWeek.map((c) => c.id)),
    needsClarification: m(s.candidates.filter((c) => c.status === "needs_clarification").map((c) => c.id)),
    owedByClients: m(open.filter((c) => c.owedBy === "client").map((c) => c.id)),
    atRisk: m(atRisk.map((c) => c.id)),
    headline: first + second,
  };
}
