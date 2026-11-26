import { describe, expect, it } from "vitest";
import { allowedTransitions, attest, decideVerification, editCommitment, transitionCandidate, transitionCommitment } from "@/lib/engines/lifecycle";
import { noDeadline } from "@/lib/engines/dates";
import { AuditEvent, Candidate, Commitment, type CommitmentState, type VerificationRecord } from "@/lib/schemas";
import { ctx, seedBase, segment } from "../helpers";

const seed = seedBase();
const byId = (id: string) => seed.commitments.find((c) => c.id === id)!;
const withState = (state: CommitmentState): Commitment => ({ ...byId("C-04"), state });

const seg = segment("T1-002");
const candidate: Candidate = {
  id: "CD-0a1b2c3d-01", workspaceId: "ws-kestrel", sourceId: "T1", runId: "run-0a1b2c3d", title: "Send revised API integration plan",
  action: "Send the revised API integration plan to Daniel", speechAct: "promise", condition: null, trigger: null,
  acceptance: { status: "not_applicable", evidence: null },
  ownerProposal: { owner: { personId: "P-03", teamId: null }, basis: "speaker", evidence: null, certainty: "high", ambiguousBetween: [], unresolvedReason: null },
  counterpartyPersonId: "P-10", owedBy: "firm", deadlineProposal: noDeadline("Asia/Karachi"), proposedCriteria: ["Plan shared with Daniel"],
  evidence: [{ sourceId: "T1", segmentId: "T1-002", quote: seg.text, startOffset: seg.startOffset, endOffset: seg.endOffset, kind: "statement" }],
  fieldCertainty: { speechAct: "high", owner: "high", deadline: "low", criteria: "medium" }, contextFacts: [], challenge: null,
  possibleDuplicates: [], duplicateOf: null, reviewReasons: [], status: "pending_review", clarification: null, rejectionReason: null,
  createdAt: "2026-11-25T18:00:00+05:00",
};

describe("candidate transitions", () => {
  it("fixture candidate is schema-valid", () => expect(Candidate.safeParse(candidate).success).toBe(true));

  it("confirm creates an open commitment with a derived ID and audit", () => {
    const r = transitionCandidate(candidate, { type: "confirm", projectId: "PR-ATLAS" }, ctx());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.candidate.status).toBe("confirmed");
    expect(r.value.commitment).toMatchObject({ id: "CM-0a1b2c3d-01", state: "open", projectId: "PR-ATLAS", candidateId: candidate.id });
    expect(Commitment.safeParse(r.value.commitment).success).toBe(true);
    for (const a of r.value.audit) expect(AuditEvent.safeParse(a).success).toBe(true);
  });
  it("confirm without criteria fails", () => {
    const r = transitionCandidate(candidate, { type: "confirm", projectId: "PR-ATLAS", completionCriteria: ["  "] }, ctx());
    expect(r).toMatchObject({ ok: false, error: { code: "MISSING_FIELD" } });
  });
  it("edit_and_confirm records before/after", () => {
    const r = transitionCandidate(candidate, { type: "edit_and_confirm", projectId: "PR-ATLAS", edits: { title: "Send plan" } }, ctx());
    expect(r.ok && r.value.audit.map((a) => a.action)).toEqual(["candidate_edited", "candidate_confirmed"]);
    expect(r.ok && r.value.audit[0]!.before).toEqual({ title: candidate.title });
  });
  it("reject needs a reason", () => {
    expect(transitionCandidate(candidate, { type: "reject", reason: "" }, ctx())).toMatchObject({ ok: false, error: { code: "MISSING_REASON" } });
    expect(transitionCandidate(candidate, { type: "reject", reason: "Not a commitment" }, ctx())).toMatchObject({ ok: true, value: { candidate: { status: "rejected" } } });
  });
  it("clarification round trip", () => {
    const a = transitionCandidate(candidate, { type: "request_clarification", question: "Which plan version?" }, ctx());
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    const b = transitionCandidate(a.value.candidate, { type: "answer_clarification", answer: "v2" }, ctx());
    expect(b).toMatchObject({ ok: true, value: { candidate: { status: "pending_review", clarification: { answer: "v2" } } } });
  });
  it("mark duplicate and restore", () => {
    expect(transitionCandidate(candidate, { type: "mark_duplicate", duplicateOf: "C-06" }, ctx())).toMatchObject({ ok: true, value: { candidate: { status: "duplicate", duplicateOf: "C-06" } } });
    expect(transitionCandidate({ ...candidate, status: "cleared" }, { type: "restore" }, ctx())).toMatchObject({ ok: true, value: { candidate: { status: "pending_review" } } });
  });
  it("disallowed candidate transitions report what is allowed", () => {
    const r = transitionCandidate({ ...candidate, status: "confirmed" }, { type: "reject", reason: "x" }, ctx());
    expect(r).toMatchObject({ ok: false, error: { code: "INVALID_TRANSITION" } });
    expect(transitionCandidate(candidate, { type: "restore" }, ctx())).toMatchObject({ ok: false });
  });
});

describe("commitment transitions (specs/04 table)", () => {
  const allowed: [CommitmentState, CommitmentState, object][] = [
    ["open", "in_progress", {}], ["open", "blocked", { reason: "Vendor" }], ["in_progress", "blocked", { reason: "Vendor" }],
    ["blocked", "in_progress", {}], ["open", "done_reported", { doneReport: { reportedBy: "P-07", note: "Sent", at: "2026-11-25T10:00:00+05:00" } }],
    ["blocked", "done_reported", { doneReport: { reportedBy: "P-07", note: "Sent", at: "2026-11-25T10:00:00+05:00" } }],
    ["disputed", "in_progress", { reason: "Not done" }], ["verified", "in_progress", { reason: "Reopened" }],
    ["open", "cancelled", { reason: "Dropped" }], ["blocked", "cancelled", { reason: "Dropped" }], ["disputed", "cancelled", { reason: "Dropped" }],
  ];
  it.each(allowed)("%s → %s allowed", (from, to, payload) => {
    const r = transitionCommitment(withState(from), to, payload, ctx());
    expect(r.ok).toBe(true);
    if (r.ok) expect(Commitment.safeParse(r.value.commitment).success).toBe(true);
  });

  const disallowed: [CommitmentState, CommitmentState][] = [
    ["open", "verified"], ["done_reported", "verified"], ["cancelled", "open"], ["cancelled", "in_progress"], ["verified", "cancelled"],
    ["done_reported", "blocked"], ["open", "disputed"], ["in_progress", "open"],
  ];
  it.each(disallowed)("%s → %s rejected without a verification", (from, to) => {
    const r = transitionCommitment(withState(from), to, { reason: "x" }, ctx());
    expect(r).toMatchObject({ ok: false, error: { code: "INVALID_TRANSITION" } });
    if (!r.ok) expect(r.error.allowed).toEqual(allowedTransitions(from));
  });
  it("blocking and cancelling need a reason", () => {
    expect(transitionCommitment(withState("open"), "blocked", {}, ctx())).toMatchObject({ ok: false, error: { code: "MISSING_REASON" } });
    expect(transitionCommitment(withState("open"), "cancelled", { reason: " " }, ctx())).toMatchObject({ ok: false, error: { code: "MISSING_REASON" } });
  });
  it("done needs who and a note", () => {
    expect(transitionCommitment(withState("open"), "done_reported", {}, ctx())).toMatchObject({ ok: false, error: { code: "MISSING_FIELD" } });
  });
  it("deadline edit needs a reason and increments rescheduleCount", () => {
    const c = byId("C-05");
    expect(editCommitment(c, { deadline: { ...c.deadline, date: "2026-11-30" }, reason: "" }, ctx())).toMatchObject({ ok: false });
    const r = editCommitment(c, { deadline: { ...c.deadline, date: "2026-11-30" }, reason: "Client asked" }, ctx());
    expect(r).toMatchObject({ ok: true, value: { commitment: { rescheduleCount: 1 } } });
  });
});

describe("verification decisions (specs/13 §9)", () => {
  const rec = (verdict: VerificationRecord["verdict"], commitmentId = "C-03"): VerificationRecord => ({
    id: "VR-0a1b2c3d", commitmentId, method: "artifact_check", verdict, perCriterion: [], rationale: "r", runId: "run-0a1b2c3d",
    decision: "pending", overrideVerdict: null, overrideReason: null, attestationNote: null, decidedAt: null, createdAt: "2026-11-25T18:00:00+05:00",
  });
  it.each([
    ["verified", "verified"], ["conflicting", "disputed"], ["not_verified", "in_progress"], ["needs_human_review", "done_reported"],
  ] as const)("accept %s → %s", (verdict, state) => {
    const r = decideVerification(rec(verdict), byId("C-03"), { type: "accept" }, ctx());
    expect(r).toMatchObject({ ok: true, value: { commitment: { state }, record: { decision: "accepted" } } });
  });
  it("conflicting on an already disputed commitment stays disputed", () => {
    const r = decideVerification(rec("conflicting"), { ...byId("C-03"), state: "disputed" }, { type: "accept" }, ctx());
    expect(r).toMatchObject({ ok: true, value: { commitment: { state: "disputed" } } });
  });
  it("not_verified sets the fixed reason", () => {
    const r = decideVerification(rec("not_verified"), byId("C-03"), { type: "accept" }, ctx());
    expect(r.ok && r.value.commitment.stateReason).toBe("Verification found no completion evidence");
  });
  it("override needs a reason and uses the override verdict", () => {
    expect(decideVerification(rec("conflicting"), byId("C-03"), { type: "override", overrideVerdict: "verified", reason: "" }, ctx())).toMatchObject({ ok: false });
    const r = decideVerification(rec("conflicting"), byId("C-03"), { type: "override", overrideVerdict: "verified", reason: "Saw the final copy" }, ctx());
    expect(r).toMatchObject({ ok: true, value: { commitment: { state: "verified" }, record: { decision: "overridden", overrideVerdict: "verified" } } });
  });
  it("a decided record cannot be decided again", () => {
    expect(decideVerification({ ...rec("verified"), decision: "accepted" }, byId("C-03"), { type: "accept" }, ctx())).toMatchObject({ ok: false });
  });
  it("attestation verifies a done_reported commitment", () => {
    const r = attest(byId("C-02"), "Saw it in the client folder", { ...ctx(), newVerificationId: () => "VR-att00001" });
    expect(r).toMatchObject({ ok: true, value: { commitment: { state: "verified" }, record: { method: "manager_attestation", decision: "accepted" } } });
  });
});
