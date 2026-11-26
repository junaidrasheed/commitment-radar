// specs/10 §3.4 — Context Investigator: citations must resolve; facts without citations are dropped.
import "server-only";
import { ContextOutput, type ContextFact, type ContextInput, type ContextResult } from "@/lib/schemas";
import { currentSource, inputBlock, segmentsBlock, verifyQuote } from "./helpers";
import type { AgentDef, ItemError } from "./types";

export const contextInvestigator: AgentDef<ContextInput, ContextOutput, ContextResult> = {
  id: "contextInvestigator",
  tools: ["find_related_sources", "search_sources", "list_commitments", "lookup_person"],
  toolCap: 6,
  maxTokens: 4000,
  output: ContextOutput,
  render: ({ input, ctx }) => {
    const src = currentSource(ctx);
    return `${segmentsBlock(ctx, src.id)}\n${inputBlock({
      sourceId: src.id, projectId: src.projectId, questions: input.questions,
      candidates: input.candidates.map((c) => ({ spanId: c.spanId, segmentId: c.statement.segmentId, title: c.title, action: c.action })),
    })}`;
  },
  postCheck: (out, { ctx }) => {
    const itemErrors: ItemError[] = [];
    const facts: ContextFact[] = [];
    out.facts.forEach((f, i) => {
      const citations: ContextFact["citations"] = [];
      for (const c of f.citations) {
        if ("commitmentId" in c) {
          const ok = ctx.commitments.some((x) => x.id === c.commitmentId && x.projectId === ctx.projectId);
          if (ok) citations.push(c);
          else itemErrors.push({ itemRef: `fact${i + 1}`, reason: `unknown commitment ${c.commitmentId}` });
          continue;
        }
        const seg = ctx.data.segments.get(c.segmentId);
        if (!seg || seg.sourceId !== c.sourceId) { itemErrors.push({ itemRef: `fact${i + 1}`, reason: `segment ${c.segmentId} is not in ${c.sourceId}` }); continue; }
        const ev = verifyQuote(ctx, c.segmentId, c.quote, "context", false);
        if (typeof ev === "string") { itemErrors.push({ itemRef: `fact${i + 1}`, reason: ev }); continue; }
        citations.push({ sourceId: c.sourceId, segmentId: c.segmentId, quote: ev.quote });
      }
      if (f.answer !== null && citations.length === 0) { itemErrors.push({ itemRef: `fact${i + 1}`, reason: "an answer needs at least one valid citation" }); return; }
      facts.push({ ...f, citations });
    });
    return { result: { facts, notes: out.notes }, outputErrors: [], itemErrors };
  },
};
