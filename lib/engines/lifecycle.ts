// specs/13 §9, specs/04 — candidate and commitment transitions. Pure: returns new records + implied audit events.
import type {
  AuditEvent, Candidate, Commitment, CommitmentState, Condition, Deadline, OwnerRef, VerdictValue, VerificationRecord,
} from "@/lib/schemas";

export type Ctx = { now: string; realMs: number; newId: (prefix: "AU") => string; actor?: AuditEvent["actor"] };
export type LifecycleError = { code: "INVALID_TRANSITION" | "MISSING_REASON" | "MISSING_FIELD"; message: string; allowed?: string[] };
export type Result<T> = { ok: true; value: T } | { ok: false; error: LifecycleError };

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const err = (code: LifecycleError["code"], message: string, allowed?: string[]): Result<never> => ({ ok: false, error: { code, message, allowed } });

function audit(ctx: Ctx, e: Pick<AuditEvent, "action" | "subjectType" | "subjectId" | "before" | "after" | "reason">): AuditEvent {
  return { id: ctx.newId("AU"), atDemo: ctx.now, atReal: ctx.realMs, actor: ctx.actor ?? "manager", ...e };
}
const needsReason = (r: string | undefined | null) => !r || r.trim().length === 0;

// ---------------- candidates ----------------
export type CandidateAction =
  | { type: "confirm"; projectId: string; completionCriteria?: string[] }
  | {
      type: "edit_and_confirm"; projectId: string;
      edits: Partial<{ title: string; action: string; owner: OwnerRef; counterpartyPersonId: string | null; owedBy: "firm" | "client"; deadline: Deadline; condition: Condition | null; completionCriteria: string[] }>;
    }
  | { type: "reject"; reason: string }
  | { type: "request_clarification"; question: string }
  | { type: "answer_clarification"; answer: string }
  | { type: "mark_duplicate"; duplicateOf: string; reason?: string }
  | { type: "restore" };

const OPEN_REVIEW = ["pending_review", "needs_clarification"];
const CANDIDATE_FROM: Record<CandidateAction["type"], string[]> = {
  confirm: OPEN_REVIEW, edit_and_confirm: OPEN_REVIEW, reject: OPEN_REVIEW, request_clarification: ["pending_review"],
  answer_clarification: ["needs_clarification"], mark_duplicate: OPEN_REVIEW, restore: ["cleared"],
};

export function transitionCandidate(
  candidate: Candidate, action: CandidateAction, ctx: Ctx,
): Result<{ candidate: Candidate; commitment?: Commitment; audit: AuditEvent[] }> {
  const from = CANDIDATE_FROM[action.type];
  if (!from.includes(candidate.status)) {
    return err("INVALID_TRANSITION", `Cannot ${action.type.replace(/_/g, " ")} a candidate that is ${candidate.status.replace(/_/g, " ")}`,
      Object.entries(CANDIDATE_FROM).filter(([, f]) => f.includes(candidate.status)).map(([a]) => a));
  }
  const events: AuditEvent[] = [];
  const subj = { subjectType: "candidate" as const, subjectId: candidate.id };

  switch (action.type) {
    case "reject":
      if (needsReason(action.reason)) return err("MISSING_REASON", "A reason is required to reject");
      events.push(audit(ctx, { ...subj, action: "candidate_rejected", before: { status: candidate.status }, after: { status: "rejected" }, reason: action.reason }));
      return ok({ candidate: { ...candidate, status: "rejected", rejectionReason: action.reason }, audit: events });
    case "request_clarification":
      if (needsReason(action.question)) return err("MISSING_FIELD", "A question is required");
      events.push(audit(ctx, { ...subj, action: "clarification_requested", before: { status: candidate.status }, after: { status: "needs_clarification" }, reason: action.question.slice(0, 200) }));
      return ok({ candidate: { ...candidate, status: "needs_clarification", clarification: { question: action.question, draftId: null, answer: null } }, audit: events });
    case "answer_clarification":
      if (needsReason(action.answer)) return err("MISSING_FIELD", "An answer is required");
      events.push(audit(ctx, { ...subj, action: "clarification_answered", before: { status: candidate.status }, after: { status: "pending_review" }, reason: action.answer.slice(0, 200) }));
      return ok({ candidate: { ...candidate, status: "pending_review", clarification: { ...candidate.clarification!, answer: action.answer } }, audit: events });
    case "mark_duplicate":
      if (!action.duplicateOf) return err("MISSING_FIELD", "Choose the commitment this duplicates");
      events.push(audit(ctx, { ...subj, action: "candidate_marked_duplicate", before: { status: candidate.status }, after: { status: "duplicate", duplicateOf: action.duplicateOf }, reason: action.reason ?? null }));
      return ok({ candidate: { ...candidate, status: "duplicate", duplicateOf: action.duplicateOf }, audit: events });
    case "restore":
      events.push(audit(ctx, { ...subj, action: "candidate_restored", before: { status: "cleared" }, after: { status: "pending_review" }, reason: null }));
      return ok({ candidate: { ...candidate, status: "pending_review" }, audit: events });
    case "confirm":
    case "edit_and_confirm": {
      let c = candidate;
      let owner = candidate.ownerProposal.owner;
      let deadline = candidate.deadlineProposal;
      let criteria = action.type === "confirm" ? (action.completionCriteria ?? candidate.proposedCriteria) : candidate.proposedCriteria;
      if (action.type === "edit_and_confirm") {
        const e = action.edits;
        const before: Record<string, unknown> = {};
        const after: Record<string, unknown> = {};
        const rec = (k: string, b: unknown, a: unknown) => { if (a !== undefined && JSON.stringify(a) !== JSON.stringify(b)) { before[k] = b; after[k] = a; } };
        rec("title", c.title, e.title); rec("action", c.action, e.action); rec("owner", owner, e.owner);
        rec("counterpartyPersonId", c.counterpartyPersonId, e.counterpartyPersonId); rec("owedBy", c.owedBy, e.owedBy);
        rec("deadline", deadline, e.deadline); rec("condition", c.condition, e.condition); rec("completionCriteria", criteria, e.completionCriteria);
        c = {
          ...c, title: e.title ?? c.title, action: e.action ?? c.action, owedBy: e.owedBy ?? c.owedBy,
          counterpartyPersonId: e.counterpartyPersonId !== undefined ? e.counterpartyPersonId : c.counterpartyPersonId,
          condition: e.condition !== undefined ? e.condition : c.condition,
        };
        owner = e.owner ?? owner;
        deadline = e.deadline ?? deadline;
        criteria = e.completionCriteria ?? criteria;
        if (Object.keys(after).length) events.push(audit(ctx, { ...subj, action: "candidate_edited", before, after, reason: null }));
      }
      const cleaned = criteria.map((s) => s.trim()).filter(Boolean);
      if (cleaned.length === 0) return err("MISSING_FIELD", "At least one completion criterion is required to confirm");
      const commitment: Commitment = {
        id: `CM-${candidate.id.slice(3)}`, workspaceId: c.workspaceId, candidateId: c.id, projectId: action.projectId, title: c.title,
        description: c.action, owner, owedBy: c.owedBy, counterpartyPersonId: c.counterpartyPersonId, deadline, condition: c.condition,
        trigger: c.trigger, completionCriteria: cleaned, state: "open", stateReason: null, doneReport: null, rescheduleCount: 0, trackerRef: null,
        evidence: c.evidence, createdAt: ctx.now, updatedAt: ctx.now,
      };
      events.push(audit(ctx, { ...subj, action: "candidate_confirmed", before: { status: candidate.status }, after: { status: "confirmed", commitmentId: commitment.id }, reason: null }));
      return ok({ candidate: { ...c, status: "confirmed", ownerProposal: { ...c.ownerProposal, owner }, deadlineProposal: deadline, proposedCriteria: cleaned.slice(0, 3) }, commitment, audit: events });
    }
  }
}

// ---------------- commitments ----------------
/** specs/04 table. Edges reached only through a verification decision are marked `viaVerification`. */
const EDGES: { from: CommitmentState[]; to: CommitmentState; viaVerification?: boolean; requires?: "reason" | "doneReport" }[] = [
  { from: ["open"], to: "in_progress" },
  { from: ["open", "in_progress"], to: "blocked", requires: "reason" },
  { from: ["blocked"], to: "in_progress" },
  { from: ["open", "in_progress", "blocked"], to: "done_reported", requires: "doneReport" },
  { from: ["done_reported", "disputed"], to: "verified", viaVerification: true },
  { from: ["done_reported", "disputed"], to: "disputed", viaVerification: true },
  { from: ["done_reported"], to: "in_progress", viaVerification: true },
  { from: ["disputed"], to: "in_progress", requires: "reason" },
  { from: ["verified"], to: "in_progress", requires: "reason" },
  { from: ["open", "in_progress", "blocked", "disputed"], to: "cancelled", requires: "reason" },
];

export function allowedTransitions(state: CommitmentState, includeVerification = false): CommitmentState[] {
  return [...new Set(EDGES.filter((e) => e.from.includes(state) && (includeVerification || !e.viaVerification) && !(e.to === state && !e.viaVerification)).map((e) => e.to))];
}

export type TransitionPayload = { reason?: string; doneReport?: { reportedBy: string; note: string; at: string }; verificationId?: string };

export function transitionCommitment(c: Commitment, to: CommitmentState, payload: TransitionPayload, ctx: Ctx): Result<{ commitment: Commitment; audit: AuditEvent[] }> {
  const viaVerification = payload.verificationId !== undefined;
  const edge = EDGES.find((e) => e.to === to && e.from.includes(c.state) && (viaVerification ? true : !e.viaVerification));
  if (!edge) return err("INVALID_TRANSITION", `Cannot move from ${c.state.replace(/_/g, " ")} to ${to.replace(/_/g, " ")}`, allowedTransitions(c.state));
  if (edge.requires === "reason" && !viaVerification && needsReason(payload.reason)) return err("MISSING_REASON", "A reason is required for this change");
  if (edge.requires === "doneReport" && (!payload.doneReport || !payload.doneReport.reportedBy || needsReason(payload.doneReport.note))) {
    return err("MISSING_FIELD", "Record who reported it done and their note");
  }
  const next: Commitment = {
    ...c, state: to, updatedAt: ctx.now,
    stateReason: to === "blocked" || to === "cancelled" || (to === "in_progress" && payload.reason) ? (payload.reason ?? null) : to === c.state ? c.stateReason : null,
    doneReport: to === "done_reported" ? payload.doneReport! : c.doneReport,
  };
  const ev = audit(ctx, {
    action: "commitment_transition", subjectType: "commitment", subjectId: c.id, before: { state: c.state }, after: { state: to, ...(payload.verificationId ? { verificationId: payload.verificationId } : {}) },
    reason: payload.reason ?? payload.doneReport?.note ?? null,
  });
  return ok({ commitment: next, audit: [ev] });
}

export type CommitmentEdit = { owner?: OwnerRef; deadline?: Deadline; reason: string };
export function editCommitment(c: Commitment, edit: CommitmentEdit, ctx: Ctx): Result<{ commitment: Commitment; audit: AuditEvent[] }> {
  if (needsReason(edit.reason)) return err("MISSING_REASON", "Owner and deadline changes need a reason");
  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  let next = { ...c, updatedAt: ctx.now };
  if (edit.owner && JSON.stringify(edit.owner) !== JSON.stringify(c.owner)) { before.owner = c.owner; after.owner = edit.owner; next = { ...next, owner: edit.owner }; }
  if (edit.deadline && JSON.stringify(edit.deadline) !== JSON.stringify(c.deadline)) {
    before.deadline = c.deadline; after.deadline = edit.deadline;
    next = { ...next, deadline: edit.deadline, rescheduleCount: c.rescheduleCount + 1 };
  }
  if (Object.keys(after).length === 0) return err("MISSING_FIELD", "Nothing changed");
  return ok({ commitment: next, audit: [audit(ctx, { action: "commitment_edited", subjectType: "commitment", subjectId: c.id, before, after, reason: edit.reason })] });
}

// ---------------- verification decisions ----------------
export type VerificationDecision =
  | { type: "accept" }
  | { type: "override"; overrideVerdict: VerdictValue; reason: string };

export function verdictTarget(verdict: VerdictValue, current: CommitmentState): CommitmentState | null {
  if (verdict === "verified") return "verified";
  if (verdict === "conflicting") return "disputed";
  if (verdict === "not_verified") return current === "done_reported" || current === "disputed" ? "in_progress" : null;
  return null; // needs_human_review: state unchanged
}

export function decideVerification(
  record: VerificationRecord, c: Commitment, decision: VerificationDecision, ctx: Ctx,
): Result<{ record: VerificationRecord; commitment: Commitment; audit: AuditEvent[] }> {
  if (record.decision !== "pending") return err("INVALID_TRANSITION", "This verification has already been decided");
  if (decision.type === "override" && needsReason(decision.reason)) return err("MISSING_REASON", "Overriding a verdict needs a reason");
  const verdict = decision.type === "override" ? decision.overrideVerdict : record.verdict;
  const decided: VerificationRecord = {
    ...record, decision: decision.type === "accept" ? "accepted" : "overridden",
    overrideVerdict: decision.type === "override" ? decision.overrideVerdict : null,
    overrideReason: decision.type === "override" ? decision.reason : null, decidedAt: ctx.now,
  };
  const events = [audit(ctx, {
    action: "verification_decided", subjectType: "verification", subjectId: record.id, before: { decision: "pending" },
    after: { decision: decided.decision, verdict }, reason: decided.overrideReason,
  })];
  const to = verdictTarget(verdict, c.state);
  if (!to) return ok({ record: decided, commitment: c, audit: events });
  const reason = verdict === "not_verified" ? "Verification found no completion evidence" : undefined;
  const t = transitionCommitment(c, to, { verificationId: record.id, reason }, ctx);
  if (!t.ok) return t;
  return ok({ record: decided, commitment: t.value.commitment, audit: [...events, ...t.value.audit] });
}

/** Manager attestation: creates an accepted manager_attestation record and moves the commitment to verified. */
export function attest(
  c: Commitment, note: string, ctx: Ctx & { newVerificationId: () => string },
): Result<{ record: VerificationRecord; commitment: Commitment; audit: AuditEvent[] }> {
  if (needsReason(note)) return err("MISSING_FIELD", "Describe what you saw");
  const record: VerificationRecord = {
    id: ctx.newVerificationId(), commitmentId: c.id, method: "manager_attestation", verdict: "verified",
    perCriterion: c.completionCriteria.map((criterion) => ({ criterion, status: "met", evidence: [], note: "Attested by the manager." })),
    rationale: "Manager attestation.", runId: null, decision: "accepted", overrideVerdict: null, overrideReason: null,
    attestationNote: note, decidedAt: ctx.now, createdAt: ctx.now,
  };
  const t = transitionCommitment(c, "verified", { verificationId: record.id, reason: note }, ctx);
  if (!t.ok) return t;
  const rec = audit(ctx, { action: "verification_recorded", subjectType: "verification", subjectId: record.id, before: null, after: { method: "manager_attestation", verdict: "verified" }, reason: note.slice(0, 200) });
  return ok({ record, commitment: t.value.commitment, audit: [rec, ...t.value.audit] });
}
