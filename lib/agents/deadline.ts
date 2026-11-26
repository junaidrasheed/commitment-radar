// specs/10 §3.6 — Deadline Resolution. Only resolve_date produces dates; code builds the Deadline from the cited call.
import "server-only";
import { noDeadline, toDeadline, type ResolvedDate } from "@/lib/engines/dates";
import { norm } from "@/lib/engines/text";
import { DeadlineOutput, type DeadlineInput, type DeadlineResult } from "@/lib/schemas";
import { currentSource, inputBlock, segmentsBlock, verifyQuote } from "./helpers";
import type { AgentDef, ItemError } from "./types";

export const deadline: AgentDef<DeadlineInput, DeadlineOutput, DeadlineResult> = {
  id: "deadline",
  tools: ["resolve_date", "get_source_metadata", "get_segments"],
  toolCap: 6,
  maxTokens: 1200,
  output: DeadlineOutput,
  render: ({ input, ctx }) => {
    const src = currentSource(ctx);
    return `${segmentsBlock(ctx, src.id)}\n${inputBlock({
      sourceId: src.id, meetingStart: src.startedAt, timezone: src.timezone,
      candidates: input.candidates.map((c) => ({
        spanId: c.spanId, segmentId: c.statement.segmentId, action: c.action,
        condition: c.condition ? { text: c.condition.text, segmentId: c.condition.evidence.segmentId } : null,
      })),
      contextFacts: input.contextFacts,
    })}`;
  },
  postCheck: (out, { input, ctx, ledger }) => {
    const src = currentSource(ctx);
    const tz = src.timezone;
    const itemErrors: ItemError[] = [];
    const wanted = new Set(input.candidates.map((c) => c.spanId));
    const seen = new Set<string>();
    const items: DeadlineResult["items"] = [];
    const unresolved = (spanId: string, reason: string, meeting = false) => items.push({ spanId, deadline: noDeadline(tz, reason), isMeetingDateNotDeadline: meeting });

    for (const it of out.items) {
      if (!wanted.has(it.spanId)) { itemErrors.push({ itemRef: it.spanId, reason: "not one of the candidates" }); continue; }
      if (seen.has(it.spanId)) { itemErrors.push({ itemRef: it.spanId, reason: "more than one deadline item" }); continue; }
      seen.add(it.spanId);
      if (!it.phrase) { unresolved(it.spanId, it.unresolvedReason ?? "No deadline stated", it.isMeetingDateNotDeadline); continue; }
      const call = ledger.find((l) => l.callId === it.resolveCallId && l.tool === "resolve_date" && l.result.ok);
      if (!call) { itemErrors.push({ itemRef: it.spanId, reason: `resolveCallId ${it.resolveCallId ?? "null"} is not a successful resolve_date call in this step` }); unresolved(it.spanId, "Deadline could not be verified"); continue; }
      const args = call.args as { phrase: string; sourceDateTime: string; timezone: string };
      if (Date.parse(args.sourceDateTime) !== Date.parse(src.startedAt) || args.timezone !== tz) {
        itemErrors.push({ itemRef: it.spanId, reason: "resolve_date must use the meeting's start time and timezone" }); unresolved(it.spanId, "Deadline could not be verified"); continue;
      }
      if (!it.segmentId || !it.quote) { itemErrors.push({ itemRef: it.spanId, reason: "deadline needs a segment ID and quote" }); unresolved(it.spanId, "Deadline evidence missing"); continue; }
      const ev = verifyQuote(ctx, it.segmentId, it.quote, "deadline");
      if (typeof ev === "string") { itemErrors.push({ itemRef: it.spanId, reason: ev }); unresolved(it.spanId, "Deadline evidence could not be verified"); continue; }
      const segText = norm(ctx.data.segments.get(it.segmentId)!.text).toLowerCase();
      if (!segText.includes(norm(args.phrase).toLowerCase())) {
        itemErrors.push({ itemRef: it.spanId, reason: `the resolved phrase does not occur in ${it.segmentId}` }); unresolved(it.spanId, "Deadline phrase not found in the cited segment"); continue;
      }
      const r = (call.result as { ok: true; result: ResolvedDate }).result;
      items.push({ spanId: it.spanId, deadline: toDeadline(it.phrase, r, tz, ev), isMeetingDateNotDeadline: it.isMeetingDateNotDeadline });
    }
    for (const id of wanted) if (!seen.has(id)) itemErrors.push({ itemRef: id, reason: "no deadline item returned" });
    return { result: { items, notes: out.notes }, outputErrors: [], itemErrors };
  },
};
