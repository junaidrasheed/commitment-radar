import { describe, expect, it } from "vitest";
import { AGENTS } from "@/lib/agents";
import type { LedgerEntry } from "@/lib/tools/registry";
import { runTool } from "@/lib/tools/registry";
import { resolveDate } from "@/lib/engines/dates";
import { lookupPerson } from "@/lib/engines/directory";
import { data } from "@/lib/server/data";
import { ClassifiedSpanResult } from "@/lib/schemas";
import { cand, cspan, vspan } from "../fixtures";
import { ctxFor } from "./fakeLlm";

const t1 = ctxFor("T1", "PR-ATLAS");
const t3 = ctxFor("T3", "PR-HARBOR");
const led = (entries: Omit<LedgerEntry, "callId">[]): LedgerEntry[] => entries.map((e, i) => ({ callId: `c${i + 1}`, ...e }));
const lookup = (name: string): Omit<LedgerEntry, "callId"> => ({ tool: "lookup_person", args: { name }, result: { ok: true, result: lookupPerson(name, data().people) } });
const resolve = (phrase: string, at: string): Omit<LedgerEntry, "callId"> =>
  ({ tool: "resolve_date", args: { phrase, sourceDateTime: at, timezone: "Asia/Karachi" }, result: { ok: true, result: resolveDate(phrase, at, "Asia/Karachi") } });

describe("supervisor", () => {
  it("validates the plan against the source", () => {
    const r = AGENTS.supervisor.postCheck({ checks: ["CONTEXT", "FOLLOWUP_UPDATES"], contextQuestions: [{ phrase: "the checklist", segmentId: "T2-003", why: "x" }], participantsToResolve: [], notes: "", reason: "r" }, { input: { projectCommitments: [] }, ctx: t1, ledger: [] });
    expect(r.result.plan.checks).toEqual(["DEADLINE", "OWNER", "CONTEXT"]);
    expect(r.result.droppedEntries).toEqual(expect.arrayContaining(["check:FOLLOWUP_UPDATES", "contextQuestion:T2-003"]));
  });
});

describe("classification", () => {
  const spans = [vspan("SP-001", "T1-015"), vspan("SP-002", "T2-016")];
  it("corrects isCandidate by the rule, flags bad quotes, falls back for unclassified spans", () => {
    const out = {
      spans: [{
        spanId: "SP-001", speechAct: "promise", condition: { text: "c", segmentId: "T1-015", quote: "made-up condition text", date: null }, trigger: null,
        acceptance: { status: "not_applicable", segmentId: null, quote: null }, isCandidate: false, title: "Look at performance", action: "Look at it",
        proposedCriteria: ["Review held"], certainty: "low", reason: "r",
      }],
      updateProposals: [], notes: "",
    } as const;
    const r = AGENTS.classification.postCheck(out, { input: { plan: { checks: ["OWNER", "DEADLINE"], contextQuestions: [], participantsToResolve: [], notes: "", reason: "r" }, spans, projectCommitments: [] }, ctx: t1, ledger: [] });
    expect(r.result.corrections).toEqual([{ spanId: "SP-001", field: "isCandidate", from: "false", to: "true" }]);
    expect(r.result.spans[0]).toMatchObject({ isCandidate: true, condition: null, statement: { segmentId: "T1-015" }, speakerLabel: "Maya" });
    expect(r.itemErrors.map((e) => e.itemRef)).toEqual(["SP-001.condition", "SP-002"]);
    expect(r.result.spans[1]).toMatchObject({ spanId: "SP-002", speechAct: "unclear", isCandidate: false });
  });
  it("a span the rule makes a candidate needs a title and action (D-064)", () => {
    const span = { spanId: "SP-001", speechAct: "promise", condition: null, trigger: null, acceptance: { status: "not_applicable", segmentId: null, quote: null },
      isCandidate: false, title: "", action: "", proposedCriteria: ["Review held"], certainty: "low", reason: "r" } as const;
    const nonCandidate = { ...span, spanId: "SP-002", speechAct: "discussion", proposedCriteria: [] } as const;
    const r = AGENTS.classification.postCheck({ spans: [span, nonCandidate], updateProposals: [], notes: "" },
      { input: { plan: { checks: ["OWNER", "DEADLINE"], contextQuestions: [], participantsToResolve: [], notes: "", reason: "r" }, spans: [vspan("SP-001", "T1-015"), vspan("SP-002", "T1-004")], projectCommitments: [] }, ctx: t1, ledger: [] });
    expect(r.itemErrors.find((e) => e.itemRef === "SP-001")?.reason).toBe("a commitment needs a title and an action");
    expect(r.result.spans[1]).toMatchObject({ spanId: "SP-002", isCandidate: false, title: "" });
    expect(ClassifiedSpanResult.safeParse(r.result.spans[1]).success).toBe(true);
  });
  it("reads a null or omitted acceptance as not applicable (D-064 amendment)", () => {
    const base = { spanId: "SP-001", speechAct: "promise", condition: null, trigger: null, isCandidate: true, title: "Send the plan", action: "Send the plan", proposedCriteria: ["Plan sent"], certainty: "high", reason: "r" } as const;
    const parsed = AGENTS.classification.output.parse({ spans: [{ ...base, acceptance: null }, { ...base, spanId: "SP-002" }], updateProposals: [], notes: "" });
    const r = AGENTS.classification.postCheck(parsed,
      { input: { plan: { checks: ["OWNER", "DEADLINE"], contextQuestions: [], participantsToResolve: [], notes: "", reason: "r" }, spans: [vspan("SP-001", "T1-015"), vspan("SP-002", "T1-004")], projectCommitments: [] }, ctx: t1, ledger: [] });
    expect(r.itemErrors).toEqual([]);
    expect(r.result.spans.map((x: ClassifiedSpanResult) => x.acceptance)).toEqual([{ status: "not_applicable", evidence: null }, { status: "not_applicable", evidence: null }]);
    expect(r.result.spans.every((x: ClassifiedSpanResult) => x.isCandidate)).toBe(true);
  });
});

describe("ownership", () => {
  const candidates: ClassifiedSpanResult[] = [cspan("SP-001", "T3-007", "assigned_request", true), cspan("SP-002", "T3-012", "promise", true)];
  const input = { candidates, contextFacts: [], participantsToResolve: [] };
  const item = (spanId: string, personId: string | null, extra: object = {}) => ({
    spanId, owner: { personId, teamId: null }, basis: "speaker", segmentId: spanId === "SP-001" ? "T3-007" : "T3-012",
    quote: spanId === "SP-001" ? "Ali will update the effort estimate" : "I'll set up the UAT environment", certainty: "high", ambiguousBetween: [],
    counterpartyPersonId: null, owedBy: "firm", unresolvedReason: null, ...extra,
  });
  it("an owner picked from a tie is replaced by null with the tied IDs (specs/13 §4)", () => {
    const r = AGENTS.ownership.postCheck({ items: [item("SP-001", "P-05"), item("SP-002", "P-06")], notes: "" }, { input, ctx: t3, ledger: led([lookup("Ali"), lookup("Faisal")]) });
    expect(r.result.items[0]).toMatchObject({ owner: { personId: null }, ambiguousBetween: ["P-05", "P-09"] });
    expect(r.result.items[1]).toMatchObject({ owner: { personId: "P-06" }, evidence: { kind: "owner", segmentId: "T3-012" } });
  });
  it("an invented person (not in any tool result) is rejected", () => {
    const r = AGENTS.ownership.postCheck({ items: [item("SP-002", "P-06")], notes: "" }, { input, ctx: t3, ledger: [] });
    expect(r.result.items[0]!.owner.personId).toBeNull();
    expect(r.itemErrors[0]!.reason).toContain("not returned by a directory tool");
  });
  it("owed-by follows the owner's organisation; a bad quote unresolves the owner", () => {
    const ctx = ctxFor("T2", "PR-HARBOR");
    const inp = { candidates: [cspan("SP-001", "T2-006", "promise", true)], contextFacts: [], participantsToResolve: [] };
    const ok = AGENTS.ownership.postCheck({ items: [{ ...item("SP-001", "P-11"), segmentId: "T2-006", quote: "We'll send you the product catalogue export" }], notes: "" }, { input: inp, ctx, ledger: led([lookup("Elena")]) });
    expect(ok.result.items[0]).toMatchObject({ owner: { personId: "P-11" }, owedBy: "client" });
    const bad = AGENTS.ownership.postCheck({ items: [{ ...item("SP-001", "P-11"), segmentId: "T2-006", quote: "we will definitely send it" }], notes: "" }, { input: inp, ctx, ledger: led([lookup("Elena")]) });
    expect(bad.result.items[0]!.owner.personId).toBeNull();
  });
});

describe("deadline", () => {
  const input = { candidates: [cspan("SP-001", "T1-008", "promise", true)], contextFacts: [] };
  const out = (resolveCallId: string | null, extra: object = {}) => ({ items: [{ spanId: "SP-001", phrase: "Thursday afternoon", resolveCallId, segmentId: "T1-008", quote: "by Thursday afternoon", isMeetingDateNotDeadline: false, unresolvedReason: null, ...extra }], notes: "" });
  it("builds the deadline from the cited resolve_date call", () => {
    const r = AGENTS.deadline.postCheck(out("c1"), { input, ctx: t1, ledger: led([resolve("Thursday afternoon", "2026-11-24T15:00:00+05:00")]) });
    expect(r.itemErrors).toEqual([]);
    expect(r.result.items[0]!.deadline).toMatchObject({ date: "2026-11-26", daypart: "afternoon", evidence: { kind: "deadline" } });
  });
  it("an invented date (no resolve_date call) is rejected", () => {
    const r = AGENTS.deadline.postCheck(out("c9"), { input, ctx: t1, ledger: [] });
    expect(r.result.items[0]!.deadline.date).toBeNull();
    expect(r.itemErrors[0]!.reason).toContain("not a successful resolve_date call");
  });
  it("the call must use the meeting start and its phrase must be in the segment", () => {
    const wrongStart = AGENTS.deadline.postCheck(out("c1"), { input, ctx: t1, ledger: led([resolve("Thursday afternoon", "2026-11-20T10:00:00+05:00")]) });
    expect(wrongStart.result.items[0]!.deadline.date).toBeNull();
    const wrongPhrase = AGENTS.deadline.postCheck(out("c1"), { input, ctx: t1, ledger: led([resolve("next Friday", "2026-11-24T15:00:00+05:00")]) });
    expect(wrongPhrase.itemErrors[0]!.reason).toContain("does not occur");
  });
});

describe("challenger", () => {
  const c1 = { ...cand({ sourceId: "T1", segs: ["T1-008"], speechAct: "promise" }), id: "CD-0a1b2c3d-01" };
  const c2 = { ...cand({ sourceId: "T1", segs: ["T1-015"], speechAct: "promise" }), id: "CD-0a1b2c3d-02" };
  const input = { candidates: [c1, c2], candidatePairs: [], projectCommitments: [] };
  it("a missing verdict becomes flag; reject without evidence becomes flag", () => {
    const r = AGENTS.challenger.postCheck({ items: [{ candidateId: c2.id, verdict: "reject", issues: [{ field: "speechAct", problem: "Only an intention" }], evidence: [{ segmentId: "T1-015", quote: "not what was said here" }], reason: "Intention" }], notes: "" }, { input, ctx: t1, ledger: [] });
    expect(r.result.items.map((i: { candidateId: string; verdict: string }) => [i.candidateId, i.verdict])).toEqual([[c1.id, "flag"], [c2.id, "flag"]]);
    expect(r.result.items[0]!.reason).toBe("No review returned");
  });
  it("a reject with a verified quote stands", () => {
    const r = AGENTS.challenger.postCheck({ items: [
      { candidateId: c1.id, verdict: "uphold", issues: [], evidence: [], reason: "Clear" },
      { candidateId: c2.id, verdict: "reject", issues: [], evidence: [{ segmentId: "T1-015", quote: "No date commitment yet." }], reason: "Intention" },
    ], notes: "" }, { input, ctx: t1, ledger: [] });
    expect(r.itemErrors).toEqual([]);
    expect(r.result.items[1]!.verdict).toBe("reject");
  });
});

describe("verification", () => {
  const c03 = data().seedCommitments.find((c) => c.id === "C-03")!;
  const ctx = ctxFor(null, "PR-ATLAS");
  const hist = (id: string): Omit<LedgerEntry, "callId"> => ({ tool: "get_artifact_history", args: { artifactId: id }, result: runTool("get_artifact_history", { artifactId: id }, ctx, ["get_artifact_history"]) });
  const out = (status: string, ev: object[], verdict: string) => ({ commitmentId: "C-03", perCriterion: [{ criterion: c03.completionCriteria[0]!, status, evidence: ev, note: "n" }], verdict, rationale: "r" });
  it("seeded commitments link a ticket that agrees with them, and the Auditor is given it (D-077)", () => {
    const seeded = data().seedCommitments;
    expect(seeded.every((c) => c.trackerRef !== null)).toBe(true);
    for (const c of seeded) {
      const t = data().artifacts.find((a) => a.id === c.trackerRef)!;
      expect(t.ticket && t.projectId).toBe(c.projectId);
    }
    expect(AGENTS.verification.render({ input: { commitment: c03 }, ctx })).toMatch(/"trackerRef": \{\s*"artifactId": "A-15",\s*"key": "ATL-105"/);
    expect(AGENTS.verification.render({ input: { commitment: { ...c03, trackerRef: null } }, ctx })).toMatch(/"trackerRef": null/);
  });
  it("a cited artifact must come from this step's tool results", () => {
    const r = AGENTS.verification.postCheck(out("met", [{ artifactId: "A-03", version: "1.0", shareAt: null, ticketState: null }], "verified") as never, { input: { commitment: c03 }, ctx, ledger: [] });
    expect(r.result.perCriterion[0]!.status).toBe("unknown");
    expect(r.result.verdict).toBe("needs_human_review");
  });
  it("conflicting evidence forces a conflicting verdict", () => {
    const r = AGENTS.verification.postCheck(out("conflicting", [{ artifactId: "A-03", version: "0.9", shareAt: "2026-11-23T17:50:00+05:00", ticketState: null }], "not_verified") as never, { input: { commitment: c03 }, ctx, ledger: led([hist("A-03")]) });
    expect(r.itemErrors).toEqual([]);
    expect(r.result.verdict).toBe("conflicting");
  });
  it("a version that does not exist is rejected", () => {
    const r = AGENTS.verification.postCheck(out("met", [{ artifactId: "A-03", version: "1.0", shareAt: null, ticketState: null }], "verified") as never, { input: { commitment: c03 }, ctx, ledger: led([hist("A-03")]) });
    expect(r.itemErrors[0]!.reason).toContain("version 1.0 not seen");
    expect(r.result.verdict).not.toBe("verified");
  });
});

describe("drafting", () => {
  const c04 = data().seedCommitments.find((c) => c.id === "C-04")!;
  const ctx = ctxFor(null, "PR-HARBOR");
  const draft = (recipientPersonId: string, body = "Hi, a quick reminder about the revised timeline. Could you share an update?") =>
    ({ kind: "reminder", recipientPersonId, subject: "Revised timeline", body, reason: "Overdue", evidenceRefs: [{ commitmentId: "C-04" }] });
  const input = { kind: "reminder" as const, commitment: c04, flags: [] };
  it("a client contact is never a recipient", () => {
    expect(AGENTS.drafting.postCheck(draft("P-11"), { input, ctx, ledger: [] }).outputErrors[0]).toContain("internal person");
    expect(AGENTS.drafting.postCheck(draft("P-07"), { input, ctx, ledger: [] }).outputErrors).toEqual([]);
  });
  it("dates not in the input are rejected", () => {
    expect(AGENTS.drafting.postCheck(draft("P-07", "It was due on 20 Nov; please send by 3 Dec."), { input, ctx, ledger: [] }).outputErrors[0]).toContain("3 Dec");
  });
  it("an escalation goes to the owner's team manager", () => {
    const esc = { ...input, kind: "escalation" as const };
    expect(AGENTS.drafting.postCheck({ ...draft("P-07"), kind: "escalation" }, { input: esc, ctx, ledger: [] }).outputErrors[0]).toContain("team manager");
    expect(AGENTS.drafting.postCheck({ ...draft("P-01"), kind: "escalation" }, { input: esc, ctx, ledger: [] }).outputErrors).toEqual([]);
  });
});

describe("risk notes", () => {
  it("notes only for input commitments and never a risk level", () => {
    const c04 = data().seedCommitments.find((c) => c.id === "C-04")!;
    const r = AGENTS.riskEscalation.postCheck({ notes: [
      { commitmentId: "C-04", impact: "The client may lose confidence in the plan.", nextStep: "remind_owner", reason: "Overdue", evidenceRefs: [] },
      { commitmentId: "C-05", impact: "x", nextStep: "wait", reason: "y", evidenceRefs: [] },
      { commitmentId: "C-04", impact: "This is high risk.", nextStep: "wait", reason: "z", evidenceRefs: [] },
    ] } as never, { input: { items: [{ commitment: c04, flags: [] }], projectCommitments: [] }, ctx: ctxFor(null, "PR-HARBOR"), ledger: [] });
    expect(r.result.notes.map((n: { commitmentId: string }) => n.commitmentId)).toEqual(["C-04"]);
    expect(r.itemErrors).toHaveLength(2);
  });
});
