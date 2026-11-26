// specs/10 §3.7 — Challenger: exactly one verdict per candidate; reject/flag need evidence; cannot change fields.
import "server-only";
import { ChallengeOutput, type ChallengeInput, type ChallengeItem, type ChallengeStepResult } from "@/lib/schemas";
import { currentSource, inputBlock, segmentsBlock, verifyQuote } from "./helpers";
import type { AgentDef, ItemError } from "./types";

export const challenger: AgentDef<ChallengeInput, ChallengeOutput, ChallengeStepResult> = {
  id: "challenger",
  tools: ["get_segments", "search_source", "lookup_person", "resolve_date", "list_commitments"],
  toolCap: 8,
  maxTokens: 2000,
  output: ChallengeOutput,
  render: ({ input, ctx }) => {
    const src = currentSource(ctx);
    return `${segmentsBlock(ctx, src.id)}\n${inputBlock({
      sourceId: src.id, projectId: src.projectId, meetingStart: src.startedAt,
      candidates: input.candidates.map((c) => ({
        candidateId: c.id, title: c.title, action: c.action, speechAct: c.speechAct,
        statement: { segmentId: c.evidence[0]?.segmentId, quote: c.evidence[0]?.quote },
        acceptance: c.acceptance.status, owner: c.ownerProposal.owner, ownerAmbiguousBetween: c.ownerProposal.ambiguousBetween,
        ownerEvidence: c.ownerProposal.evidence ? { segmentId: c.ownerProposal.evidence.segmentId, quote: c.ownerProposal.evidence.quote } : null,
        counterpartyPersonId: c.counterpartyPersonId, owedBy: c.owedBy,
        deadline: { phrase: c.deadlineProposal.phrase, date: c.deadlineProposal.date, precision: c.deadlineProposal.precision, alternatives: c.deadlineProposal.alternatives },
        condition: c.condition?.text ?? null, trigger: c.trigger?.text ?? null, proposedCriteria: c.proposedCriteria,
        possibleDuplicates: c.possibleDuplicates, reviewReasons: c.reviewReasons,
      })),
      candidatePairs: input.candidatePairs, existingCommitments: input.projectCommitments,
    })}`;
  },
  postCheck: (out, { input, ctx }) => {
    const itemErrors: ItemError[] = [];
    const wanted = new Map(input.candidates.map((c) => [c.id, c] as const));
    const knownCommitments = new Set([...input.projectCommitments.map((c) => c.id), ...ctx.commitments.map((c) => c.id)]);
    const byId = new Map<string, ChallengeItem>();
    for (const raw of out.items) {
      if (!wanted.has(raw.candidateId)) { itemErrors.push({ itemRef: raw.candidateId, reason: "not one of the candidates" }); continue; }
      if (byId.has(raw.candidateId)) { itemErrors.push({ itemRef: raw.candidateId, reason: "more than one verdict" }); continue; }
      const evidence: ChallengeItem["evidence"] = [];
      for (const e of raw.evidence) {
        if ("commitmentId" in e) {
          if (knownCommitments.has(e.commitmentId)) evidence.push(e);
          else itemErrors.push({ itemRef: raw.candidateId, reason: `unknown commitment ${e.commitmentId}` });
          continue;
        }
        const ev = verifyQuote(ctx, e.segmentId, e.quote, "statement");
        if (typeof ev === "string") itemErrors.push({ itemRef: raw.candidateId, reason: ev });
        else evidence.push({ segmentId: e.segmentId, quote: ev.quote });
      }
      let item: ChallengeItem = { ...raw, evidence };
      if (item.verdict !== "uphold" && evidence.length === 0) {
        itemErrors.push({ itemRef: raw.candidateId, reason: `${item.verdict} needs evidence (a segment quote or commitment ID)` });
        if (item.verdict === "reject") item = { ...item, verdict: "flag", reason: `Rejection without verifiable evidence: ${item.reason}`.slice(0, 200) };
      }
      byId.set(raw.candidateId, item);
    }
    for (const id of wanted.keys()) {
      if (byId.has(id)) continue;
      itemErrors.push({ itemRef: id, reason: "no verdict returned" });
      byId.set(id, { candidateId: id, verdict: "flag", issues: [], evidence: [], reason: "No review returned" });
    }
    return { result: { items: input.candidates.map((c) => byId.get(c.id)!), notes: out.notes }, outputErrors: [], itemErrors };
  },
};
