// specs/10 §3.2 — Discovery: high-recall span detection; offsets computed by the quote verifier.
import "server-only";
import { DiscoveryOutput, type DiscoverInput, type DiscoveryResult, type VerifiedSpan } from "@/lib/schemas";
import { currentSource, inputBlock, segmentsBlock, verifyQuote } from "./helpers";
import type { AgentDef, ItemError } from "./types";

export const discovery: AgentDef<DiscoverInput, DiscoveryOutput, DiscoveryResult> = {
  id: "discovery",
  tools: ["get_segments", "search_source"],
  toolCap: 6,
  maxTokens: 2000,
  output: DiscoveryOutput,
  render: ({ input, ctx }) => {
    const src = currentSource(ctx);
    return `${segmentsBlock(ctx, src.id)}\n${inputBlock({ sourceId: src.id, checks: input.plan.checks, contextQuestions: input.plan.contextQuestions })}`;
  },
  postCheck: (out, { ctx }) => {
    const itemErrors: ItemError[] = [];
    const notes: string[] = [];
    const spans: VerifiedSpan[] = [];
    const seenIds = new Set<string>();
    const seenLoc = new Map<string, string>();
    for (const s of out.spans) {
      if (seenIds.has(s.spanId)) { itemErrors.push({ itemRef: s.spanId, reason: "duplicate span ID" }); continue; }
      seenIds.add(s.spanId);
      const ev = verifyQuote(ctx, s.segmentId, s.quote, "statement");
      if (typeof ev === "string") { itemErrors.push({ itemRef: s.spanId, reason: ev }); continue; }
      const loc = `${ev.segmentId}:${ev.startOffset}:${ev.endOffset}`;
      if (seenLoc.has(loc)) { notes.push(`Merged ${s.spanId} into ${seenLoc.get(loc)} (identical span)`); continue; }
      seenLoc.set(loc, s.spanId);
      spans.push({ ...s, quote: ev.quote, evidence: ev });
    }
    const kept = new Set(spans.map((s) => s.spanId));
    for (const s of spans) s.relatedSpanIds = s.relatedSpanIds.filter((r) => kept.has(r) && r !== s.spanId);
    return { result: { spans, injectionSuspected: out.injectionSuspected, notes: out.notes }, outputErrors: [], itemErrors, notes };
  },
};
