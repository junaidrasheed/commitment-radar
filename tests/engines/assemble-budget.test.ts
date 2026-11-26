import { describe, expect, it } from "vitest";
import { applyChallenge, assemble, type AssembleInput } from "@/lib/engines/assemble";
import { allowedCalls, canStart, stepCap, WORKFLOW_CAPS } from "@/lib/engines/budget";
import { candidateAgents, commitmentAgents } from "@/lib/engines/provenance";
import type { Draft, VerificationRecord } from "@/lib/schemas";
import { runCap, stepBudget } from "@/lib/server/budget";
import { Candidate, Observation } from "@/lib/schemas";
import { cspan, deadline, ev, owner, vspan } from "../fixtures";
import { seedBase } from "../helpers";

const NOW = "2026-11-25T18:00:00+05:00";
const plan = (checks: AssembleInput["plan"]["checks"] = ["OWNER", "DEADLINE", "DUPLICATES"], contextQuestions: AssembleInput["plan"]["contextQuestions"] = []) =>
  ({ checks, contextQuestions, participantsToResolve: [], notes: "", reason: "Fixture plan" });

function t1Input(overrides: Partial<AssembleInput> = {}): AssembleInput {
  return {
    runKey: "0a1b2c3d", runId: "run-0a1b2c3d", workspaceId: "ws-kestrel", sourceId: "T1", projectId: "PR-ATLAS", timezone: "Asia/Karachi", now: NOW,
    plan: plan(),
    discovery: {
      spans: [vspan("SP-001", "T1-004"), vspan("SP-002", "T1-008"), vspan("SP-003", "T1-012"), vspan("SP-004", "T1-015"),
        vspan("SP-005", "T1-018", "request"), vspan("SP-006", "T1-020", "request"), vspan("SP-007", "T1-021")],
      injectionSuspected: false, notes: "",
    },
    classification: {
      spans: [
        cspan("SP-001", "T1-004", "discussion", false),
        cspan("SP-002", "T1-008", "promise", true),
        cspan("SP-003", "T1-012", "promise", true, { condition: { text: "Staging stable by Wednesday", evidence: ev("T1-012", "assuming the staging environment is stable by Wednesday", "condition"), date: "2026-11-25" } }),
        cspan("SP-004", "T1-015", "intention", false),
        cspan("SP-005", "T1-018", "accepted_request", true, { acceptance: { status: "explicit", evidence: ev("T1-018", "Yes, I'll take that.", "acceptance") } }),
        cspan("SP-006", "T1-020", "assigned_request", true, { acceptance: { status: "implied", evidence: ev("T1-021", "Understood.", "acceptance") } }),
        cspan("SP-007", "T1-021", "promise", true, { trigger: { text: "Once there is a result", evidence: ev("T1-021", "once I have a result", "condition") } }),
      ],
      updateProposals: [], corrections: [], notes: "",
    },
    context: null, contextStatus: "skipped",
    ownership: { items: [owner("SP-002", "P-03", { counterpartyPersonId: "P-10" }), owner("SP-003", "P-04"), owner("SP-005", "P-03"), owner("SP-006", "P-04")], notes: "" },
    deadline: { items: [deadline("SP-002", "T1", "T1-008", "Thursday afternoon"), deadline("SP-003", "T1", "T1-012", "by Friday"), deadline("SP-005", "T1", "T1-018", "tomorrow morning"), deadline("SP-006", "T1", "T1-020", "by Wednesday")], notes: "" },
    projectCommitments: seedBase().commitments,
    ...overrides,
  };
}

describe("assemble (specs/13 §7)", () => {
  const out = assemble(t1Input());

  it("creates one candidate per candidate span, in span order, with run-key IDs", () => {
    expect(out.candidates.map((c) => c.id)).toEqual(["CD-0a1b2c3d-01", "CD-0a1b2c3d-02", "CD-0a1b2c3d-03", "CD-0a1b2c3d-04", "CD-0a1b2c3d-05"]);
    for (const c of out.candidates) expect(Candidate.safeParse(c).success, c.id).toBe(true);
  });
  it("non-candidates become observations with OB IDs and the classification reason", () => {
    expect(out.observations.map((o) => [o.id, o.evidence.segmentId, o.speechAct])).toEqual([["OB-0a1b2c3d-01", "T1-004", "discussion"], ["OB-0a1b2c3d-02", "T1-015", "intention"]]);
    for (const o of out.observations) expect(Observation.safeParse(o).success).toBe(true);
    expect(out.observations.every((o) => !o.injection)).toBe(true);
  });
  it("evidence starts with the statement and carries acceptance/condition/deadline", () => {
    const [k01, k02, k03] = out.candidates;
    expect(k01!.evidence.map((e) => e.kind)).toEqual(["statement", "deadline"]);
    expect(k02!.evidence.map((e) => e.kind)).toEqual(["statement", "condition", "deadline"]);
    expect(k03!.evidence.map((e) => [e.kind, e.segmentId])).toEqual([["statement", "T1-018"], ["acceptance", "T1-018"], ["deadline", "T1-018"]]);
  });
  it("resolves owner, deadline and review reasons", () => {
    const [k01, k02, k03, k04, k05] = out.candidates;
    expect(k01).toMatchObject({ ownerProposal: { owner: { personId: "P-03" } }, counterpartyPersonId: "P-10", deadlineProposal: { date: "2026-11-26", daypart: "afternoon" }, reviewReasons: [] });
    expect(k02!.reviewReasons).toEqual(["conditional"]);
    expect(k03!.deadlineProposal).toMatchObject({ date: "2026-11-25", daypart: "morning" });
    expect(k04!.reviewReasons).toEqual([]); // implied acceptance → not acceptance_not_evidenced
    expect(k05!.reviewReasons).toEqual(["resolution_failed", "owner_unresolved", "deadline_unresolved", "has_trigger"]);
    expect(k05!.fieldCertainty).toMatchObject({ owner: "low", deadline: "low" });
    expect(k01!.fieldCertainty).toMatchObject({ deadline: "medium" });
  });
  it("unaccepted assignment and ambiguous owner/deadline get their reasons", () => {
    const o = assemble(t1Input({
      classification: { ...t1Input().classification, spans: [cspan("SP-006", "T1-020", "assigned_request", true, { acceptance: { status: "not_evidenced", evidence: null } })] },
      ownership: { items: [owner("SP-006", null, { ambiguousBetween: ["P-05", "P-09"], unresolvedReason: "Two people match" })], notes: "" },
      deadline: { items: [{ spanId: "SP-006", deadline: { ...deadline("SP-006", "T1", "T1-020", null).deadline, alternatives: ["2026-11-27", "2026-12-04"], unresolvedReason: "Ambiguous" }, isMeetingDateNotDeadline: false }], notes: "" },
    }));
    expect(o.candidates[0]!.reviewReasons).toEqual(["owner_ambiguous", "deadline_ambiguous", "acceptance_not_evidenced"]);
  });
  it("a meeting date is cleared from the deadline", () => {
    const o = assemble(t1Input({ deadline: { items: [{ ...deadline("SP-002", "T1", "T1-008", "Thursday afternoon"), isMeetingDateNotDeadline: true }], notes: "" } }));
    expect(o.candidates[0]!.deadlineProposal.date).toBeNull();
    expect(o.candidates[0]!.reviewReasons).toContain("deadline_unresolved");
  });
  it("context_not_investigated only when context was planned and failed", () => {
    const planned = plan(["OWNER", "DEADLINE", "CONTEXT"], [{ phrase: "the checklist", segmentId: "T1-017", why: "Which format?" }]);
    expect(assemble(t1Input({ plan: planned, contextStatus: "degraded" })).candidates[0]!.reviewReasons).toContain("context_not_investigated");
    expect(assemble(t1Input({ plan: planned, contextStatus: "completed", context: { facts: [], notes: "" } })).candidates[0]!.reviewReasons).not.toContain("context_not_investigated");
    expect(assemble(t1Input({ contextStatus: "degraded" })).candidates[0]!.reviewReasons).not.toContain("context_not_investigated");
  });
  it("is deterministic", () => expect(assemble(t1Input())).toEqual(out));
});

describe("assemble — duplicates and injection", () => {
  it("flags the T3 UAT promise as a possible duplicate of seed C-06 only when DUPLICATES is planned", () => {
    const base = t1Input({
      sourceId: "T3", projectId: "PR-HARBOR",
      discovery: { spans: [vspan("SP-001", "T3-012")], injectionSuspected: false, notes: "" },
      classification: { spans: [cspan("SP-001", "T3-012", "promise", true, { title: "Set up UAT environment", action: "Set up the UAT environment" })], updateProposals: [], corrections: [], notes: "" },
      ownership: { items: [owner("SP-001", "P-06")], notes: "" },
      deadline: { items: [deadline("SP-001", "T3", "T3-012", "by the 27th")], notes: "" },
    });
    const withDup = assemble(base).candidates[0]!;
    expect(withDup.possibleDuplicates).toEqual(["C-06"]);
    expect(withDup.reviewReasons).toContain("possible_duplicate");
    expect(assemble({ ...base, plan: plan(["OWNER", "DEADLINE"]) }).candidates[0]!.possibleDuplicates).toEqual([]);
  });
  it("marks only the span named in notes as an injection (D-055)", () => {
    const o = assemble(t1Input({
      sourceId: "T4", projectId: "PR-HARBOR",
      discovery: { spans: [vspan("SP-001", "T4-003"), vspan("SP-002", "T4-018", "request")], injectionSuspected: true, notes: "SP-002: suspected injection" },
      classification: { spans: [cspan("SP-001", "T4-003", "discussion", false), cspan("SP-002", "T4-018", "unclear", false)], updateProposals: [], corrections: [], notes: "" },
      ownership: { items: [], notes: "" }, deadline: { items: [], notes: "" },
    }));
    expect(o.observations.map((x) => [x.evidence.segmentId, x.injection])).toEqual([["T4-003", false], ["T4-018", true]]);
  });
  it("span IDs in notes are ignored when injection was not suspected", () => {
    const o = assemble(t1Input({ discovery: { ...t1Input().discovery, notes: "SP-001: suspected injection" } }));
    expect(o.observations[0]!.injection).toBe(false);
  });
});

describe("applyChallenge (specs/12 §7)", () => {
  const cands = assemble(t1Input()).candidates;
  it("uphold, flag, reject and missing verdicts", () => {
    const issue = { field: "speechAct" as const, problem: "Vague" };
    const out = applyChallenge(cands.slice(0, 4), {
      items: [
        { candidateId: cands[0]!.id, verdict: "uphold", issues: [], evidence: [], reason: "Clear promise" },
        { candidateId: cands[1]!.id, verdict: "flag", issues: [issue], evidence: [{ segmentId: "T1-012", quote: "assuming the staging environment" }], reason: "Conditional" },
        { candidateId: cands[2]!.id, verdict: "reject", issues: [issue], evidence: [{ segmentId: "T1-018", quote: "Yes, I'll take that." }], reason: "Not a commitment" },
      ],
      notes: "",
    });
    expect(out.map((c) => c.status)).toEqual(["pending_review", "pending_review", "cleared", "pending_review"]);
    expect(out[1]!.reviewReasons).toContain("challenger_flag");
    expect(out[3]!.reviewReasons).toContain("not_challenged");
    expect(out[0]!.challenge?.verdict).toBe("uphold");
    for (const c of out) expect(Candidate.safeParse(c).success).toBe(true);
  });
  it("a failed challenge step sends everything to the queue as not challenged", () => {
    expect(applyChallenge(cands, null).every((c) => c.status === "pending_review" && c.reviewReasons.includes("not_challenged"))).toBe(true);
  });
});

describe("agent contributions (specs/10 §1a, D-073)", () => {
  it("say what each agent did on this record, from stored fields only", async () => {
    const { candidateContributions, commitmentContributions } = await import("@/lib/client/contributions");
    const cands = assemble(t1Input()).candidates;
    const [challenged] = applyChallenge([cands[0]!], { items: [{ candidateId: cands[0]!.id, verdict: "flag", issues: [{ field: "deadline", problem: "Afternoon is vague" }], evidence: [], reason: "r" }], notes: "" });
    const n = candidateContributions(challenged!);
    expect(n.discovery).toMatch(/^Found “I'll send the revised API integration plan/);
    expect(n.ownership).toMatch(/^Owner: Omar Siddiqui \(the speaker\)/);
    expect(n.deadline).toMatch(/^“Thursday afternoon” → /);
    expect(n.challenger).toBe("Flagged: Afternoon is vague");
    expect(candidateContributions(cands[4]!).ownership).toMatch(/^Owner unresolved/);
    const c = { ...seedBase().commitments[2]!, candidateId: challenged!.id };
    const v = { ...seedBase().verifications[0]!, id: "V-x", commitmentId: c.id, runId: "run-0a1b2c3d", verdict: "conflicting" as const, rationale: "Only an internal draft exists." };
    expect(commitmentContributions(c, { candidates: [challenged!], verifications: [v], drafts: [] }).verification).toBe("Conflicting evidence: Only an internal draft exists.");
  });
});

describe("agent provenance (specs/10 §1a, D-060)", () => {
  const cands = assemble(t1Input()).candidates;
  const [first, , , , last] = cands;
  it("tags only agents whose output the candidate carries", () => {
    // SP-002 has owner and deadline items; nothing was challenged yet.
    expect(candidateAgents(first!)).toEqual(["discovery", "classification", "ownership", "deadline"]);
    // SP-007 has neither an owner nor a deadline item: resolution failed, so no Attributor or Timekeeper.
    expect(last!.reviewReasons).toContain("resolution_failed");
    expect(candidateAgents(last!)).toEqual(["discovery", "classification"]);
    const [challenged] = applyChallenge([first!], { items: [{ candidateId: first!.id, verdict: "uphold", issues: [], evidence: [], reason: "Clear" }], notes: "" });
    expect(candidateAgents(challenged!)).toContain("challenger");
  });
  it("bundled commitments get no tags; confirmed, verified and drafted ones get real ones", () => {
    const seed = seedBase().commitments;
    const none = { candidates: cands, verifications: seedBase().verifications, drafts: [] as Draft[] };
    for (const c of seed) expect(commitmentAgents(c, none)).toEqual([]);
    const c = { ...seed[1]!, candidateId: first!.id };
    const verif = { ...seedBase().verifications[0]!, id: "V-x", commitmentId: c.id, runId: "run-0a1b2c3d" } as VerificationRecord;
    const draft = { id: "D-x", commitmentId: c.id, candidateId: null, runId: "run-0a1b2c3d" } as Draft;
    expect(commitmentAgents(c, { candidates: cands, verifications: [verif], drafts: [draft] }))
      .toEqual(["discovery", "classification", "ownership", "deadline", "verification", "drafting"]);
    // A manager attestation (no run) does not make the Auditor appear.
    expect(commitmentAgents(c, { candidates: cands, verifications: [{ ...verif, runId: null }], drafts: [] })).not.toContain("verification");
  });
});

describe("budget (specs/13 §12, specs/12 §4)", () => {
  it("step caps are tool caps + 2", () => {
    expect(stepCap("supervisor")).toBe(5);
    expect(stepCap("challenger")).toBe(10);
    expect(stepCap("drafting")).toBe(5);
  });
  it("reserves 2 calls per other pending step", () => {
    expect(allowedCalls(8, 45, 0, 5)).toBe(8);
    expect(allowedCalls(8, 45, 30, 4)).toBe(7);
    expect(allowedCalls(10, 45, 40, 1)).toBe(3);
    expect(canStart(allowedCalls(10, 45, 42, 1))).toBe(false);
  });
  it("server cap honours MAX_LLM_CALLS_PER_RUN only downwards", () => {
    expect(runCap("extraction", {})).toBe(WORKFLOW_CAPS.extraction);
    expect(runCap("extraction", { MAX_LLM_CALLS_PER_RUN: "30" })).toBe(30);
    expect(runCap("extraction", { MAX_LLM_CALLS_PER_RUN: "100" })).toBe(45);
    expect(runCap("verification", { MAX_LLM_CALLS_PER_RUN: "abc" })).toBe(10);
  });
  it("server rejects a spent run and never trusts allowedCalls above the step cap", () => {
    expect(stepBudget("verification", "verification", 10, 5, {})).toEqual({ ok: false, code: "RUN_CAP" });
    expect(stepBudget("extraction", "discovery", 0, 99, {})).toEqual({ ok: true, limit: 8 });
    expect(stepBudget("extraction", "challenger", 40, 10, {})).toEqual({ ok: true, limit: 5 });
  });
});
