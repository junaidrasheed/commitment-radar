import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Deadline, OwnerRef, RunEvent, SegmentId, IsoDate, Evidence } from "@/lib/schemas";
import { AnswerKey } from "@/lib/schemas/eval";

describe("schema refinements", () => {
  it("IsoDate rejects impossible dates", () => {
    expect(IsoDate.safeParse("2026-11-31").success).toBe(false);
    expect(IsoDate.safeParse("2026-11-30").success).toBe(true);
  });
  it("Deadline: precision none ⇔ date null; alternatives need an unresolved reason", () => {
    const base = { phrase: null, date: null, time: null, precision: "none", daypart: null, timezone: "Asia/Karachi", basis: null, evidence: null, certainty: "low", alternatives: [], unresolvedReason: "x" };
    expect(Deadline.safeParse(base).success).toBe(true);
    expect(Deadline.safeParse({ ...base, date: "2026-11-30" }).success).toBe(false);
    expect(Deadline.safeParse({ ...base, alternatives: ["2026-11-27"], unresolvedReason: null }).success).toBe(false);
  });
  it("OwnerRef allows at most one of person and team", () => {
    expect(OwnerRef.safeParse({ personId: "P-01", teamId: "TM-ATLAS" }).success).toBe(false);
  });
  it("objects are strict", () => {
    expect(Evidence.safeParse({ sourceId: "T1", segmentId: "T1-001", quote: "12345678", startOffset: 0, endOffset: 8, kind: "statement", extra: 1 }).success).toBe(false);
  });
  it("SegmentId format", () => {
    expect(SegmentId.safeParse("T1-002").success).toBe(true);
    expect(SegmentId.safeParse("T1-2").success).toBe(false);
  });
  it("run events discriminate on type", () => {
    expect(RunEvent.safeParse({ type: "note", runId: "run-0a1b2c3d", stepId: "plan", t: 0, seq: 0, message: "hello" }).success).toBe(true);
    expect(RunEvent.safeParse({ type: "note", runId: "run-0a1b2c3d", stepId: "plan", t: 0, seq: 0 }).success).toBe(false);
  });
  it("bundled answer keys parse", () => {
    const dir = join(process.cwd(), "data/answer-keys");
    const keys = readdirSync(dir).map((f) => AnswerKey.parse(JSON.parse(readFileSync(join(dir, f), "utf8"))));
    expect(keys.reduce((n, k) => n + k.candidates.length, 0)).toBe(15);
  });
});

// specs/17 tools/isolation: nothing under lib/tools or lib/agents imports answer keys, recordings or the eval matcher.
describe("answer-key isolation", () => {
  const files: string[] = [];
  const walk = (d: string) => {
    if (!existsSync(d)) return;
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(n)) files.push(p);
    }
  };
  walk(join(process.cwd(), "lib/agents"));
  walk(join(process.cwd(), "lib/tools"));
  it("no forbidden imports", () => {
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      expect(text, f).not.toMatch(/answer-keys|data\/recorded|engines\/evalMatch|schemas\/eval/);
    }
  });
});
