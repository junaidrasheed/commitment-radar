// specs/10 §3.9 — Communication Drafting: internal recipients only; no dates absent from the input; never sent.
import "server-only";
import { DateTime } from "luxon";
import { DraftOutput, type DraftClarificationInput, type DraftRiskInput } from "@/lib/schemas";
import type { ToolContext } from "@/lib/tools/types";
import { inputBlock } from "./helpers";
import type { AgentDef, ItemError } from "./types";

export type DraftInput = DraftClarificationInput | DraftRiskInput;

/** Recipient facts the prompt says are "all given in your input". */
function people(input: DraftInput, ctx: ToolContext) {
  const project = ctx.data.projects.find((p) => p.id === ctx.projectId)!;
  const ownerId = input.kind === "clarification" ? input.candidate.ownerProposal.owner.personId : input.commitment.owner.personId;
  const ownerTeamId = input.kind === "clarification" ? input.candidate.ownerProposal.owner.teamId : input.commitment.owner.teamId;
  const counterpartyId = input.kind === "clarification" ? input.candidate.counterpartyPersonId : input.commitment.counterpartyPersonId;
  const person = (id: string | null) => (id ? ctx.data.people.find((p) => p.id === id) : undefined);
  const owner = person(ownerId);
  const teamId = ownerTeamId ?? owner?.teamIds.find((t) => ctx.data.teams.some((x) => x.id === t)) ?? project.teamId;
  const team = ctx.data.teams.find((t) => t.id === teamId);
  const view = (p: ReturnType<typeof person>) => (p ? { personId: p.id, name: p.name, organisation: p.organisation } : null);
  return { owner: view(owner), counterparty: view(person(counterpartyId)), projectManagerPersonId: project.managerPersonId, ownerTeamManagerPersonId: team?.managerPersonId ?? null };
}

/** Dates written in the body (ISO, "26 Nov", "Nov 26", "26 November") must all appear in the input. */
function datesIn(text: string): string[] {
  const out = [...text.matchAll(/\b\d{4}-\d{2}-\d{2}\b/g)].map((m) => m[0]);
  const MONTH = "(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*";
  for (const m of text.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? ${MONTH}\\b|\\b${MONTH} (\\d{1,2})(?:st|nd|rd|th)?\\b`, "g"))) out.push(m[0]);
  return out;
}
function allowedDateForms(inputJson: string): Set<string> {
  const forms = new Set<string>();
  for (const iso of inputJson.match(/\d{4}-\d{2}-\d{2}/g) ?? []) {
    const d = DateTime.fromISO(iso);
    if (!d.isValid) continue;
    forms.add(iso);
    for (const f of ["d LLL", "d LLLL", "LLL d", "LLLL d"]) forms.add(d.toFormat(f).toLowerCase());
  }
  return forms;
}
const normDate = (s: string) => s.toLowerCase().replace(/(\d)(st|nd|rd|th)/, "$1").replace("sept", "sep");

export const drafting: AgentDef<DraftInput, DraftOutput, DraftOutput> = {
  id: "drafting",
  tools: ["get_commitment", "lookup_person", "get_project_team"],
  toolCap: 3,
  maxTokens: 2500,
  output: DraftOutput,
  render: ({ input, ctx }) => {
    const base = { kind: input.kind, projectId: ctx.projectId, ...people(input, ctx) };
    if (input.kind === "clarification") {
      const c = input.candidate;
      return inputBlock({ ...base, question: input.question, candidate: { candidateId: c.id, title: c.title, action: c.action, quote: c.evidence[0]?.quote, deadline: { phrase: c.deadlineProposal.phrase, date: c.deadlineProposal.date } } });
    }
    const c = input.commitment;
    return inputBlock({ ...base, commitment: { commitmentId: c.id, title: c.title, description: c.description, owedBy: c.owedBy, deadline: { phrase: c.deadline.phrase, date: c.deadline.date }, state: c.state }, riskReasons: input.flags.map((f) => f.reason) });
  },
  postCheck: (out, { input, ctx }) => {
    const outputErrors: string[] = [];
    const itemErrors: ItemError[] = [];
    if (out.kind !== input.kind) outputErrors.push(`kind must be ${input.kind}`);
    const recipient = ctx.data.people.find((p) => p.id === out.recipientPersonId);
    if (!recipient) outputErrors.push(`unknown recipient ${out.recipientPersonId}`);
    else if (recipient.organisation !== "internal") outputErrors.push("the recipient must be an internal person, never a client contact");
    if (input.kind === "escalation") {
      const expected = people(input, ctx).ownerTeamManagerPersonId;
      if (out.recipientPersonId !== expected) outputErrors.push(`an escalation goes to the owner's team manager (${expected})`);
    }
    const allowed = allowedDateForms(JSON.stringify(input));
    const bad = datesIn(`${out.subject} ${out.body}`).filter((d) => !allowed.has(normDate(d)));
    if (bad.length) outputErrors.push(`dates not in the input: ${bad.join(", ")}`);
    const evidenceRefs = out.evidenceRefs.filter((r) => {
      const ok = "segmentId" in r ? ctx.data.segments.has(r.segmentId)
        : "commitmentId" in r ? ctx.commitments.some((c) => c.id === r.commitmentId) || (input.kind !== "clarification" && input.commitment.id === r.commitmentId)
        : ctx.data.artifacts.some((a) => a.id === r.artifactId && a.projectId === ctx.projectId);
      if (!ok) itemErrors.push({ itemRef: JSON.stringify(r), reason: "unknown evidence reference" });
      return ok;
    });
    return { result: { ...out, evidenceRefs }, outputErrors, itemErrors };
  },
};
