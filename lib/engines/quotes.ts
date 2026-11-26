// specs/13 §2 — quote verifier. Agents never supply offsets; this module computes them.
import type { Evidence, Segment } from "@/lib/schemas";
import { norm, normWithMap } from "./text";

export type LocateResult =
  | { ok: true; startOffset: number; endOffset: number; quote: string }
  | { ok: false; reason: "QUOTE_TOO_SHORT" | "QUOTE_HAS_ELLIPSIS" | "QUOTE_NOT_FOUND" | "UNKNOWN_SEGMENT" };

/** Locate `quote` inside one segment. Offsets are into the canonical source text. */
export function locateQuote(segment: Pick<Segment, "text" | "startOffset"> | undefined, quote: string): LocateResult {
  if (!segment) return { ok: false, reason: "UNKNOWN_SEGMENT" };
  const q = norm(quote);
  if (q.length < 8) return { ok: false, reason: "QUOTE_TOO_SHORT" };
  if (q.includes("...") || q.includes("…")) return { ok: false, reason: "QUOTE_HAS_ELLIPSIS" };
  const { text, map } = normWithMap(segment.text);
  const idx = text.indexOf(q);
  if (idx < 0) return { ok: false, reason: "QUOTE_NOT_FOUND" };
  const rawStart = map[idx];
  const rawLast = map[idx + q.length - 1];
  if (rawStart === undefined || rawLast === undefined) return { ok: false, reason: "QUOTE_NOT_FOUND" };
  const rawEnd = rawLast + 1;
  return {
    ok: true,
    startOffset: segment.startOffset + rawStart,
    endOffset: segment.startOffset + rawEnd,
    quote: segment.text.slice(rawStart, rawEnd),
  };
}

export function buildEvidence(segment: Segment | undefined, quote: string, kind: Evidence["kind"]): Evidence | { error: string } {
  const r = locateQuote(segment, quote);
  if (!r.ok || !segment) return { error: r.ok ? "UNKNOWN_SEGMENT" : r.reason };
  return { sourceId: segment.sourceId, segmentId: segment.id, quote: r.quote, startOffset: r.startOffset, endOffset: r.endOffset, kind };
}

export function isEvidence(x: Evidence | { error: string }): x is Evidence {
  return !("error" in x);
}
