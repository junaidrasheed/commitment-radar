// specs/10 §3.3 — Classification. isCandidate is overridden by the deterministic rule (specs/13 §5).
import "server-only";
import { isCandidate } from "@/lib/engines/candidateRule";
import { resolveDate, toDeadline } from "@/lib/engines/dates";
import {
  ClassificationOutput, type ClassificationResult, type ClassifiedSpanResult, type ClassifyInput, type UpdateProposalResult,
} from "@/lib/schemas";
import { currentSource, FEATURES, inputBlock, segmentsBlock, verifyQuote } from "./helpers";
import type { AgentDef, ItemError } from "./types";

export const classification: AgentDef<ClassifyInput, ClassificationOutput, ClassificationResult> = {
  id: "classification",
  tools: [], // D-069: the transcript and spans are in its input
  toolCap: 0,
  maxTokens: 8000,
  output: ClassificationOutput,
  render: ({ input, ctx }) => {
    const src = currentSource(ctx);
    const followUps = input.plan.checks.includes("FOLLOWUP_UPDATES");
    return `${segmentsBlock(ctx, src.id)}\n${inputBlock({
      sourceId: src.id, checks: input.plan.checks,
      spans: input.spans.map(({ evidence: _e, ...s }) => s),
      ...(followUps ? { existingCommitments: input.projectCommitments } : {}),
    })}`;
  },
  postCheck: (out, { input, ctx }) => {
    const itemErrors: ItemError[] = [];
    const corrections: ClassificationResult["corrections"] = [];
    const byId = new Map(input.spans.map((s) => [s.spanId, s] as const));
    const got = new Map<string, ClassifiedSpanResult>();

    for (const s of out.spans) {
      const span = byId.get(s.spanId);
      if (!span) { itemErrors.push({ itemRef: s.spanId, reason: "not one of the discovered spans" }); continue; }
      if (got.has(s.spanId)) { itemErrors.push({ itemRef: s.spanId, reason: "classified more than once" }); continue; }
      let condition: ClassifiedSpanResult["condition"] = null;
      if (s.condition) {
        const ev = verifyQuote(ctx, s.condition.segmentId, s.condition.quote, "condition");
        if (typeof ev === "string") itemErrors.push({ itemRef: `${s.spanId}.condition`, reason: ev });
        else condition = { text: s.condition.text, evidence: ev, date: s.condition.date };
      }
      let trigger: ClassifiedSpanResult["trigger"] = null;
      if (s.trigger) {
        const ev = verifyQuote(ctx, s.trigger.segmentId, s.trigger.quote, "condition");
        if (typeof ev === "string") itemErrors.push({ itemRef: `${s.spanId}.trigger`, reason: ev });
        else trigger = { text: s.trigger.text, evidence: ev };
      }
      // Null or omitted acceptance reads as not applicable (specs/11 §5, D-064 amendment).
      const acc = s.acceptance ?? { status: "not_applicable" as const, segmentId: null, quote: null };
      let accEvidence = null;
      if (acc.segmentId && acc.quote) {
        const ev = verifyQuote(ctx, acc.segmentId, acc.quote, "acceptance");
        if (typeof ev === "string") itemErrors.push({ itemRef: `${s.spanId}.acceptance`, reason: ev });
        else accEvidence = ev;
      }
      const rule = isCandidate(s.speechAct, acc.status);
      if (rule !== s.isCandidate) corrections.push({ spanId: s.spanId, field: "isCandidate", from: String(s.isCandidate), to: String(rule) });
      if (rule && s.proposedCriteria.length === 0) { itemErrors.push({ itemRef: s.spanId, reason: "a commitment needs 1–3 proposed completion criteria" }); continue; }
      if (rule && (s.title === "" || s.action === "")) { itemErrors.push({ itemRef: s.spanId, reason: "a commitment needs a title and an action" }); continue; }
      got.set(s.spanId, {
        spanId: s.spanId, statement: span.evidence, speakerLabel: span.speakerLabel, speechAct: s.speechAct, condition, trigger,
        acceptance: { status: acc.status, evidence: accEvidence }, isCandidate: rule, title: s.title, action: s.action,
        proposedCriteria: rule ? s.proposedCriteria.slice(0, 3) : [], certainty: s.certainty, reason: s.reason,
      });
    }
    // Every discovered span classified exactly once; fallback: an unclear observation.
    for (const span of input.spans) {
      if (got.has(span.spanId)) continue;
      itemErrors.push({ itemRef: span.spanId, reason: "not classified" });
      got.set(span.spanId, {
        spanId: span.spanId, statement: span.evidence, speakerLabel: span.speakerLabel, speechAct: "unclear", condition: null, trigger: null,
        acceptance: { status: "not_applicable", evidence: null }, isCandidate: false, title: "Not classified", action: "Not classified",
        proposedCriteria: [], certainty: "low", reason: "The classifier returned no result for this statement.",
      });
    }

    const updates: UpdateProposalResult[] = [];
    const followUps = FEATURES.followUps && input.plan.checks.includes("FOLLOWUP_UPDATES");
    const known = new Set(input.projectCommitments.map((c) => c.id));
    for (const u of out.updateProposals) {
      if (!followUps) { itemErrors.push({ itemRef: `update:${u.commitmentId}`, reason: "follow-up updates were not requested" }); continue; }
      if (!known.has(u.commitmentId)) { itemErrors.push({ itemRef: `update:${u.commitmentId}`, reason: "unknown commitment" }); continue; }
      const ev = verifyQuote(ctx, u.segmentId, u.quote, "statement");
      if (typeof ev === "string") { itemErrors.push({ itemRef: `update:${u.commitmentId}`, reason: ev }); continue; }
      const src = currentSource(ctx);
      const r = u.newDeadlinePhrase ? resolveDate(u.newDeadlinePhrase, src.startedAt, src.timezone) : null;
      updates.push({ commitmentId: u.commitmentId, kind: u.kind, proposedChange: u.proposedChange, evidence: ev,
        newDeadline: r && u.newDeadlinePhrase ? toDeadline(u.newDeadlinePhrase, r, src.timezone, null) : null });
    }

    const spans = input.spans.map((s) => got.get(s.spanId)!);
    const notes = corrections.map((c) => `Corrected ${c.spanId} ${c.field} from ${c.from} to ${c.to} (candidate rule)`);
    return { result: { spans, updateProposals: updates, corrections, notes: out.notes }, outputErrors: [], itemErrors, notes };
  },
};
