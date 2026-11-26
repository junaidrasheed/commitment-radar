// specs/10 §3.10 — Risk & Escalation (SHOULD): notes only for input commitments; may not state a risk level.
import "server-only";
import { RiskNoteOutput, type RiskNotesInput } from "@/lib/schemas";
import { inputBlock } from "./helpers";
import type { AgentDef, ItemError } from "./types";

const RISK_LEVEL = /\b(high|medium|low|critical|severe)[- ](risk|severity|priority)\b|\brisk level\b|\bseverity\b/i;

export const riskEscalation: AgentDef<RiskNotesInput, RiskNoteOutput, RiskNoteOutput> = {
  id: "riskEscalation",
  tools: ["get_commitment", "get_segments", "list_commitments", "get_artifact_history"],
  toolCap: 6,
  maxTokens: 4000,
  output: RiskNoteOutput,
  render: ({ input, ctx }) => inputBlock({
    projectId: ctx.projectId,
    items: input.items.map(({ commitment: c, flags }) => ({
      commitmentId: c.id, title: c.title, owedBy: c.owedBy, ownerPersonId: c.owner.personId, deadline: c.deadline.date, state: c.state, reasons: flags.map((f) => f.reason),
    })),
  }),
  postCheck: (out, { input, ctx }) => {
    const itemErrors: ItemError[] = [];
    const wanted = new Set(input.items.map((i) => i.commitment.id));
    const seen = new Set<string>();
    const notes = out.notes.filter((n) => {
      if (!wanted.has(n.commitmentId)) { itemErrors.push({ itemRef: n.commitmentId, reason: "not one of the input commitments" }); return false; }
      if (seen.has(n.commitmentId)) { itemErrors.push({ itemRef: n.commitmentId, reason: "more than one note" }); return false; }
      if (RISK_LEVEL.test(`${n.impact} ${n.reason}`)) { itemErrors.push({ itemRef: n.commitmentId, reason: "notes may not state or re-rate a risk level" }); return false; }
      seen.add(n.commitmentId);
      return true;
    }).map((n) => ({
      ...n,
      evidenceRefs: n.evidenceRefs.filter((r) => {
        const ok = "segmentId" in r ? ctx.data.segments.has(r.segmentId) : "commitmentId" in r ? wanted.has(r.commitmentId) || ctx.commitments.some((c) => c.id === r.commitmentId) : ctx.data.artifacts.some((a) => a.id === r.artifactId);
        if (!ok) itemErrors.push({ itemRef: n.commitmentId, reason: `unknown evidence reference ${JSON.stringify(r)}` });
        return ok;
      }),
    }));
    return { result: { notes }, outputErrors: [], itemErrors };
  },
};
