// specs/10 §1a (D-073): what each agent did on one record, built only from what the record stores.
import type { AgentId, Candidate, Commitment, Draft, VerdictValue, VerificationRecord } from "@/lib/schemas";
import { fmtDeadline, ownerName, personName, SPEECH_ACT } from "./format";

const clip = (s: string, n = 90) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const BASIS: Record<string, string> = { speaker: "the speaker", explicit_assignment: "explicitly assigned", accepted_assignment: "accepted the request", context: "from context" };
const VERDICT: Record<VerdictValue, string> = { verified: "Verified", not_verified: "No completion evidence", conflicting: "Conflicting evidence", needs_human_review: "Needs your review" };
const CHALLENGE = { uphold: "Upheld", flag: "Flagged", reject: "Rejected" } as const;

type Records = { candidates: Candidate[]; verifications: VerificationRecord[]; drafts: Draft[] };

/** Contributions from the candidate's fields (also used for a commitment confirmed from it). */
export function candidateContributions(c: Candidate, drafts: Draft[] = []): Partial<Record<AgentId, string>> {
  const out: Partial<Record<AgentId, string>> = {};
  const st = c.evidence[0];
  if (st) out.discovery = `Found “${clip(st.quote, 70)}” (${st.segmentId})`;
  out.classification = `${SPEECH_ACT[c.speechAct]} · ${c.fieldCertainty.speechAct} certainty${c.condition ? ` · conditional: ${clip(c.condition.text, 50)}` : ""}${c.trigger ? ` · starts when: ${clip(c.trigger.text, 50)}` : ""}`;
  if (c.contextFacts.length) out.contextInvestigator = c.contextFacts.map((f) => `${clip(f.question, 50)} → ${f.answer ? clip(f.answer, 50) : "unknown"}`).join("; ");
  const o = c.ownerProposal;
  const who = ownerName(o.owner);
  out.ownership = who
    ? `Owner: ${who}${o.basis ? ` (${BASIS[o.basis] ?? o.basis})` : ""} · ${o.certainty} certainty`
    : o.ambiguousBetween.length ? `Owner left open: could be ${o.ambiguousBetween.map((p) => personName(p) ?? p).join(" or ")}`
    : `Owner unresolved: ${o.unresolvedReason ?? "not stated"}`;
  const d = c.deadlineProposal;
  out.deadline = d.date ? `${d.phrase ? `“${d.phrase}” → ` : ""}${fmtDeadline(d)}` : `No deadline: ${d.unresolvedReason ?? "not stated"}`;
  if (c.challenge) out.challenger = `${CHALLENGE[c.challenge.verdict]}: ${clip(c.challenge.issues.map((i) => i.problem).join("; ") || c.challenge.reason)}`;
  const draft = drafts.filter((x) => x.runId !== null && x.candidateId === c.id).at(-1);
  if (draft) out.drafting = `Drafted “${clip(draft.subject, 50)}” to ${personName(draft.recipientPersonId) ?? draft.recipientPersonId}`;
  return out;
}

export function commitmentContributions(c: Commitment, r: Records): Partial<Record<AgentId, string>> {
  const cand = c.candidateId ? r.candidates.find((x) => x.id === c.candidateId) : undefined;
  const out = cand ? candidateContributions(cand, r.drafts) : {};
  const v = r.verifications.filter((x) => x.commitmentId === c.id && x.runId !== null).at(-1);
  if (v) out.verification = `${VERDICT[v.verdict]}: ${clip(v.rationale)}`;
  const draft = r.drafts.filter((x) => x.runId !== null && x.commitmentId === c.id).at(-1);
  if (draft) out.drafting = `Drafted “${clip(draft.subject, 50)}” to ${personName(draft.recipientPersonId) ?? draft.recipientPersonId}`;
  return out;
}
