// specs/10 §1a — which agents worked on a record, derived only from what the record shows (D-060). Isomorphic.
import type { AgentId, Candidate, Commitment, Draft, VerificationRecord } from "@/lib/schemas";
import { DEADLINE_RESOLUTION_FAILED, OWNER_RESOLUTION_FAILED } from "./assemble";

/** Display order: the order the agents work in. */
export const PROVENANCE_ORDER: AgentId[] = [
  "discovery", "classification", "contextInvestigator", "ownership", "deadline", "challenger", "verification", "drafting",
];
const ordered = (s: Set<AgentId>) => PROVENANCE_ORDER.filter((a) => s.has(a));

/** Agents that produced a candidate's fields. */
export function candidateAgents(c: Candidate, drafts: Draft[] = []): AgentId[] {
  const s = new Set<AgentId>(["discovery", "classification"]);
  if (c.contextFacts.length > 0) s.add("contextInvestigator");
  if (c.ownerProposal.unresolvedReason !== OWNER_RESOLUTION_FAILED) s.add("ownership");
  if (c.deadlineProposal.unresolvedReason !== DEADLINE_RESOLUTION_FAILED) s.add("deadline");
  if (c.challenge) s.add("challenger");
  if (drafts.some((d) => d.runId !== null && d.candidateId === c.id)) s.add("drafting");
  return ordered(s);
}

/**
 * Agents that worked on a commitment: those of the candidate it was confirmed from, plus Auditor for an
 * agent-run verification and Scribe for an agent-run draft. Bundled commitments with neither get [].
 */
export function commitmentAgents(
  c: Commitment,
  ctx: { candidates: Candidate[]; verifications: VerificationRecord[]; drafts: Draft[] },
): AgentId[] {
  const cand = c.candidateId ? ctx.candidates.find((x) => x.id === c.candidateId) : undefined;
  const s = new Set<AgentId>(cand ? candidateAgents(cand, ctx.drafts) : []);
  if (ctx.verifications.some((v) => v.commitmentId === c.id && v.runId !== null)) s.add("verification");
  if (ctx.drafts.some((d) => d.runId !== null && d.commitmentId === c.id)) s.add("drafting");
  return ordered(s);
}
