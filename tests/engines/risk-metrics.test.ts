import { describe, expect, it } from "vitest";
import { effective } from "@/lib/engines/effective";
import { computeMetrics } from "@/lib/engines/metrics";
import { evaluateRisk } from "@/lib/engines/risk";
import type { Commitment, Overlay } from "@/lib/schemas";
import { seedBase } from "../helpers";

const seed = seedBase();
const DEMO = "2026-11-25T18:00:00+05:00";
const byId = (id: string) => seed.commitments.find((c) => c.id === id)!;
const rules = (c: Commitment, now = DEMO) => evaluateRisk(c, now).flags.map((f) => f.rule).sort();

describe("risk rules on the seed at the demo date", () => {
  it.each([
    ["C-01", []], ["C-02", ["done_without_proof"]], ["C-03", ["done_without_proof"]], ["C-04", ["overdue"]],
    ["C-05", ["due_soon"]], ["C-06", ["no_owner"]], ["C-07", ["blocked", "due_soon"]], ["C-08", []], ["C-09", []], ["C-10", []],
  ])("%s", (id, want) => expect(rules(byId(id))).toEqual([...want].sort()));

  it("C-04 overdue reason uses the fixed template", () => {
    expect(evaluateRisk(byId("C-04"), DEMO).flags[0]!.reason).toBe("Due Fri 20 Nov — 4 days overdue");
  });
  it("C-07 becomes overdue after the clock passes end of day", () => {
    expect(rules(byId("C-07"), "2026-11-26T09:00:00+05:00")).toEqual(["blocked", "overdue"]);
    expect(evaluateRisk(byId("C-07"), "2026-11-26T09:00:00+05:00").level).toBe("high");
  });
  it("due_soon boundary is 48 hours, overdue starts after the end instant", () => {
    const c = byId("C-06"); // 27 Nov 23:59
    expect(rules(c, "2026-11-25T23:58:00+05:00")).not.toContain("due_soon");
    expect(rules(c, "2026-11-25T23:59:00+05:00")).toContain("due_soon");
    expect(rules(c, "2026-11-27T23:59:00+05:00")).toContain("due_soon");
    expect(rules(c, "2026-11-28T00:00:00+05:00")).toContain("overdue");
  });
  it("done without proof needs more than 24 hours", () => {
    const c = { ...byId("C-02"), doneReport: { ...byId("C-02").doneReport!, at: "2026-11-25T08:00:00+05:00" } };
    expect(rules(c)).not.toContain("done_without_proof");
  });
  it("condition at risk and rescheduled", () => {
    const c: Commitment = {
      ...byId("C-08"), rescheduleCount: 2,
      condition: { text: "Sandbox ready", date: "2026-11-24", evidence: byId("C-08").evidence[0]! },
    };
    const r = evaluateRisk(c, DEMO);
    expect(r.flags.map((f) => [f.rule, f.severity])).toEqual(expect.arrayContaining([["condition_at_risk", "medium"], ["rescheduled", "low"]]));
    expect(r.level).toBe("medium");
  });
  it("cancelled and verified never flag no_owner", () => {
    expect(rules({ ...byId("C-06"), state: "cancelled", stateReason: "x" })).toEqual([]);
  });
});

describe("metrics", () => {
  const eff = effective(seed, null);
  const m = computeMetrics(eff, DEMO);
  it("matches the seeded story at the demo date", () => {
    expect(m.open.recordIds).toEqual(["C-04", "C-05", "C-06", "C-07", "C-08"]);
    expect(m.overdue.recordIds).toEqual(["C-04"]);
    expect(m.dueSoon.recordIds).toEqual(["C-05", "C-07"]);
    expect(m.doneWithoutProof.recordIds).toEqual(["C-02", "C-03"]);
    expect(m.owedByClients.recordIds).toEqual(["C-08"]);
    expect(m.verifiedThisWeek.recordIds).toEqual(["C-01"]); // C-10 verified 18 Nov 16:00, outside (now − 7 d, now]
    expect(m.headline).toBe("6 client promises are at risk; 2 were reported done without proof.");
  });
  it("every metric value equals its drill-down length", () => {
    for (const v of Object.values(m)) if (typeof v === "object") expect(v.value).toBe(v.recordIds.length);
  });
  it("zero-case headline", () => {
    expect(computeMetrics({ commitments: [], candidates: [], verifications: [], audit: [] }, DEMO).headline)
      .toBe("No client promises are at risk; every reported completion is verified.");
  });
  it("is independent of input order", () => {
    const shuffled = { ...eff, commitments: [...eff.commitments].reverse() };
    expect(computeMetrics(shuffled, DEMO)).toEqual(m);
  });
});

describe("effective state", () => {
  it("overlay records override seed records; version mismatch discards the overlay", () => {
    const changed = { ...byId("C-04"), state: "in_progress" as const };
    const overlay = { seedVersion: seed.seedVersion, commitments: { "C-04": changed } } as unknown as Overlay;
    expect(effective(seed, overlay).commitments.find((c) => c.id === "C-04")!.state).toBe("in_progress");
    const stale = { ...overlay, seedVersion: "0.9.0" } as Overlay;
    const e = effective(seed, stale);
    expect(e.overlayDiscarded).toBe(true);
    expect(e.commitments.find((c) => c.id === "C-04")!.state).toBe("open");
  });
});
