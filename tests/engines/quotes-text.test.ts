import { describe, expect, it } from "vitest";
import { buildEvidence, isEvidence, locateQuote } from "@/lib/engines/quotes";
import { jaccard, norm, tokens } from "@/lib/engines/text";
import { segment, sources } from "../helpers";

describe("norm / tokens", () => {
  it("normalises quotes, dashes and whitespace", () => {
    expect(norm("  I’ll   send “it” — now ok ")).toBe(`I'll send "it" - now ok`);
  });
  it("drops stop-words and short tokens", () => {
    expect(tokens("I will send the plan to Daniel by Thursday")).toEqual(["send", "plan", "daniel", "thursday"]);
  });
  it("jaccard", () => {
    expect(jaccard(["a", "b"], ["b", "c"])).toBeCloseTo(1 / 3);
    expect(jaccard([], [])).toBe(0);
  });
});

describe("locateQuote (specs/13 §2)", () => {
  const seg = segment("T1-002");
  const canonical = (id: string) => {
    const s = sources().get(id)!;
    return s.segments.map((x) => `${x.speakerLabel}: ${x.text}`).join("\n\n");
  };

  it("verbatim quote passes with offsets into the canonical text", () => {
    const r = locateQuote(seg, "revised API integration plan");
    expect(r.ok).toBe(true);
    if (r.ok) expect(canonical("T1").slice(r.startOffset, r.endOffset)).toBe("revised API integration plan");
  });
  it("curly quotes and double spaces pass", () => {
    const s = segment("T1-006");
    const r = locateQuote(s, "Yes,  I’ll take that.");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.quote).toBe("Yes, I'll take that.");
  });
  it("ellipsis fails", () => {
    expect(locateQuote(seg, "I'll send the revised ... plan")).toMatchObject({ ok: false, reason: "QUOTE_HAS_ELLIPSIS" });
    expect(locateQuote(seg, "I'll send the revised…")).toMatchObject({ ok: false, reason: "QUOTE_HAS_ELLIPSIS" });
  });
  it("one changed word fails", () => {
    expect(locateQuote(seg, "I'll send the updated API integration plan")).toMatchObject({ ok: false, reason: "QUOTE_NOT_FOUND" });
  });
  it("short quote fails", () => {
    expect(locateQuote(seg, "I'll")).toMatchObject({ ok: false, reason: "QUOTE_TOO_SHORT" });
  });
  it("quote from another segment fails", () => {
    expect(locateQuote(seg, "complete the regression test report")).toMatchObject({ ok: false, reason: "QUOTE_NOT_FOUND" });
  });
  it("unknown segment fails", () => {
    expect(locateQuote(undefined, "anything at all")).toMatchObject({ ok: false, reason: "UNKNOWN_SEGMENT" });
  });
  it("buildEvidence fills source and segment", () => {
    const e = buildEvidence(seg, "by Thursday afternoon", "deadline");
    expect(isEvidence(e) && e).toMatchObject({ sourceId: "T1", segmentId: "T1-002", kind: "deadline" });
  });
});
