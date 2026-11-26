// specs/13 §6 — plan validator and default plan.
import { Check, type ExtractionPlan } from "@/lib/schemas";

export type PlanResult = { plan: ExtractionPlan; defaulted: boolean; droppedEntries: string[] };

export function defaultPlan(reason: string): PlanResult {
  return {
    plan: { checks: ["OWNER", "DEADLINE", "DUPLICATES"], contextQuestions: [], participantsToResolve: [], notes: "Default plan used", reason: reason.slice(0, 200) },
    defaulted: true,
    droppedEntries: [],
  };
}

/**
 * Validate a raw (already JSON-parsed) plan against the source.
 * Unknown checks and context questions on unknown segments are dropped; OWNER and DEADLINE are forced;
 * FOLLOWUP_UPDATES only for a follow-up source with the feature on.
 */
export function validatePlan(
  raw: { checks?: unknown[]; contextQuestions?: { phrase: string; segmentId: string; why: string }[]; participantsToResolve?: string[]; notes?: string; reason?: string },
  source: { isFollowUpOf: string | null },
  segmentIds: Set<string>,
  followUpsEnabled: boolean,
): PlanResult {
  const dropped: string[] = [];
  const checks: ExtractionPlan["checks"] = [];
  for (const c of raw.checks ?? []) {
    const p = Check.safeParse(c);
    if (!p.success) { dropped.push(`check:${String(c)}`); continue; }
    if (p.data === "FOLLOWUP_UPDATES" && (!source.isFollowUpOf || !followUpsEnabled)) { dropped.push("check:FOLLOWUP_UPDATES"); continue; }
    if (!checks.includes(p.data)) checks.push(p.data);
  }
  for (const forced of ["OWNER", "DEADLINE"] as const) if (!checks.includes(forced)) checks.unshift(forced);
  const qs = (raw.contextQuestions ?? []).filter((q) => {
    const ok = segmentIds.has(q.segmentId);
    if (!ok) dropped.push(`contextQuestion:${q.segmentId}`);
    return ok;
  });
  if (qs.length > 5) dropped.push(...qs.slice(5).map((q) => `contextQuestion:${q.segmentId}`));
  const participants = raw.participantsToResolve ?? [];
  if (participants.length > 10) dropped.push(`participants:${participants.length - 10} over limit`);
  return {
    plan: {
      checks, contextQuestions: qs.slice(0, 5), participantsToResolve: participants.slice(0, 10),
      notes: (raw.notes ?? "").slice(0, 600), reason: (raw.reason ?? "Plan").slice(0, 200) || "Plan",
    },
    defaulted: false,
    droppedEntries: dropped,
  };
}
