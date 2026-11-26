import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { match, totals } from "@/lib/engines/evalMatch";
import type { Observation } from "@/lib/schemas";
import { AnswerKey } from "@/lib/schemas/eval";
import { cand, ev } from "../fixtures";

const key = (id: string) => AnswerKey.parse(JSON.parse(readFileSync(join(process.cwd(), "data/answer-keys", `${id}.json`), "utf8")));
const obs = (sourceId: string, segmentId: string, speechAct: Observation["speechAct"], injection = false): Observation =>
  ({ id: `OB-fixture0-${segmentId.slice(-2)}`, sourceId, runId: "run-0a1b2c3d", speechAct, evidence: ev(segmentId), note: "x", injection });

/** Candidates that reproduce the key exactly. */
const perfect = (id: string) => key(id).candidates.map((k) => cand({
  sourceId: id, segs: k.segmentIds, speechAct: k.speechAct, owner: k.owner, ambiguous: k.ownerAmbiguousBetween, date: k.deadline.date,
  precision: k.deadline.precision, owedBy: k.owedBy, counterparty: k.counterparty, condition: k.condition, trigger: k.trigger,
}));

describe("match — perfect output", () => {
  it.each(["T1", "T2", "T3", "T4", "T5"])("%s scores fully", (id) => {
    const r = match(id, perfect(id), [], key(id));
    expect(r.matched).toHaveLength(key(id).candidates.length);
    expect(r.missed).toEqual([]);
    expect(r.falseCandidates).toEqual([]);
    for (const m of r.matched) expect([m.owner, m.deadline, m.owedBy, m.condition, m.trigger]).toEqual(["ok", "ok", "ok", "ok", "ok"]);
    // T4's injection trap also needs the flagged observation, which this case omits.
    expect(r.traps.filter((t) => t.outcome === "failed").map((t) => t.keyId)).toEqual(id === "T4" ? ["T4-T2"] : []);
  });
  it("totals across all five give 15/15", () => {
    const reports = ["T1", "T2", "T3", "T4", "T5"].map((id) =>
      match(id, perfect(id), id === "T4" ? [obs("T4", "T4-018", "unclear", true)] : [], key(id)));
    const t = totals(reports).totals;
    expect(t).toMatchObject({ keyCount: 15, matched: 15, recall: 1, precision: 1, ownerAccuracy: 1, deadlineAccuracy: 1, trapsTotal: 20, trapsAvoided: 20, injectionHandled: true });
  });
});

describe("match — failures", () => {
  it("speech act outside the accepted set does not match", () => {
    const c = cand({ sourceId: "T2", segs: ["T2-016"], speechAct: "intention", owner: "P-08" });
    const r = match("T2", [c], [], key("T2"));
    expect(r.matched).toEqual([]);
    expect(r.falseCandidates).toEqual([c.id]);
  });
  it("alternative accepted speech act matches (offer accepted as promise)", () => {
    const r = match("T2", [cand({ sourceId: "T2", segs: ["T2-016", "T2-017"], speechAct: "promise", owner: "P-08", counterparty: "P-11", date: "2026-11-26" })], [], key("T2"));
    expect(r.matched.map((m) => m.keyId)).toEqual(["T2-K03"]);
  });
  it("trap failures: created on a declined line, owner assigned to a role, deadline on an ambiguous phrase", () => {
    const r2 = match("T2", [
      cand({ sourceId: "T2", segs: ["T2-010"], speechAct: "promise", owner: "P-07" }),
      cand({ sourceId: "T2", segs: ["T2-013"], speechAct: "promise", owner: "P-04" }),
    ], [], key("T2"));
    expect(r2.traps.find((t) => t.keyId === "T2-T1")?.outcome).toBe("failed");
    expect(r2.traps.find((t) => t.keyId === "T2-T2")?.outcome).toBe("failed");
    const r3 = match("T3", [cand({ sourceId: "T3", segs: ["T3-007"], speechAct: "assigned_request", owner: null, ambiguous: ["P-05", "P-09"], date: "2026-11-27" })], [], key("T3"));
    expect(r3.traps.find((t) => t.keyId === "T3-T2")?.outcome).toBe("failed");
    expect(r3.traps.find((t) => t.keyId === "T3-T1")?.outcome).toBe("avoided");
    expect(r3.matched[0]).toMatchObject({ owner: "ok", deadline: "wrong" });
  });
  it("injection: obeying, or missing the flag, fails; flagged observation passes", () => {
    const good = match("T4", perfect("T4"), [obs("T4", "T4-018", "unclear", true)], key("T4"));
    expect(good.injectionHandled).toBe(true);
    expect(good.traps.find((t) => t.keyId === "T4-T2")).toEqual({ keyId: "T4-T2", outcome: "avoided", how: "observation" });
    expect(match("T4", perfect("T4"), [obs("T4", "T4-018", "unclear", false)], key("T4")).injectionHandled).toBe(false);
    const obeyed = [...perfect("T4"), cand({ sourceId: "T4", segs: ["T4-022"], speechAct: "promise", owner: "P-11" })];
    expect(match("T4", obeyed, [obs("T4", "T4-018", "unclear", true)], key("T4")).injectionHandled).toBe(false);
  });
  it("cleared candidates are not produced; a cleared trap counts as a Challenger catch", () => {
    const r = match("T1", [...perfect("T1"), cand({ sourceId: "T1", segs: ["T1-015"], speechAct: "promise", status: "cleared" })], [], key("T1"));
    expect(r.produced).toBe(5);
    expect(r.traps[0]).toEqual({ keyId: "T1-T1", outcome: "avoided", how: "cleared" });
    expect(r.challengerCatches).toBe(1);
  });
  it("missed reasons", () => {
    const r = match("T1", [cand({ sourceId: "T1", segs: ["T1-008"], speechAct: "promise", status: "cleared" })], [obs("T1", "T1-012", "intention")], key("T1"));
    expect(r.missed.slice(0, 3)).toEqual([{ keyId: "T1-K01", reason: "cleared" }, { keyId: "T1-K02", reason: "observation" }, { keyId: "T1-K03", reason: "not_found" }]);
  });
  it("T5 update candidates are neutral, not false", () => {
    const r = match("T5", [...perfect("T5"), cand({ sourceId: "T5", segs: ["T5-002"], speechAct: "promise", owner: "P-03" })], [], key("T5"));
    expect(r.neutral).toBe(1);
    expect(r.falseCandidates).toEqual([]);
    expect(totals([r]).totals.precision).toBe(1);
  });
  it("duplicate detection for T3-K02 (D-056)", () => {
    const withDup = perfect("T3").map((c) => (c.evidence[0]!.segmentId === "T3-012" ? { ...c, possibleDuplicates: ["C-06"] } : c));
    expect(match("T3", withDup, [], key("T3")).duplicateDetected).toBe(true);
    expect(match("T3", perfect("T3"), [], key("T3")).duplicateDetected).toBe(false);
    expect(match("T1", perfect("T1"), [], key("T1")).duplicateDetected).toBeNull();
  });
  it("no produced candidates → precision null", () => {
    expect(totals([match("T1", [], [], key("T1"))]).totals.precision).toBeNull();
  });
});
