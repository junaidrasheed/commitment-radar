// specs/10 §3.8 — Verification: cited artifacts must come from this step's tool results; verdict rule enforced.
import "server-only";
import { VerificationOutput, type ArtifactEvidence, type VerifyInput } from "@/lib/schemas";
import { inputBlock, okResults, sameText } from "./helpers";
import type { AgentDef, ItemError } from "./types";

type History = { artifactId: string; versions: { version: string }[]; shares: { at: string }[] };
type Ticket = { artifactId: string; stateHistory: { state: string }[] };

export const verification: AgentDef<VerifyInput, VerificationOutput, VerificationOutput> = {
  id: "verification",
  tools: ["search_artifacts", "get_artifact", "get_artifact_history", "get_ticket", "get_commitment"],
  toolCap: 8,
  maxTokens: 6000,
  output: VerificationOutput,
  render: ({ input, ctx }) => {
    const c = input.commitment;
    return inputBlock({
      commitmentId: c.id, projectId: c.projectId, title: c.title, description: c.description, completionCriteria: c.completionCriteria,
      ownerPersonId: c.owner.personId, counterpartyPersonId: c.counterpartyPersonId, doneReport: c.doneReport, checkTime: ctx.clockNow,
      // D-077: the ticket it is tracked in, if linked; the Auditor opens it with get_ticket.
      trackerRef: c.trackerRef ? { artifactId: c.trackerRef, key: ctx.data.artifacts.find((a) => a.id === c.trackerRef)?.ticket?.key ?? null } : null,
    });
  },
  postCheck: (out, { input, ledger }) => {
    const itemErrors: ItemError[] = [];
    const notes: string[] = [];
    if (out.commitmentId !== input.commitment.id) return { result: out, outputErrors: [`commitmentId must be ${input.commitment.id}`], itemErrors };

    const seenArtifacts = new Set<string>();
    for (const t of ["search_artifacts", "get_artifact", "get_artifact_history", "get_ticket"]) {
      for (const r of okResults(ledger, t)) {
        const list = Array.isArray(r) ? r : [r];
        for (const x of list as { artifactId?: string }[]) if (x.artifactId) seenArtifacts.add(x.artifactId);
      }
    }
    const histories = okResults(ledger, "get_artifact_history") as History[];
    const tickets = okResults(ledger, "get_ticket") as Ticket[];
    const validEvidence = (e: ArtifactEvidence): string | null => {
      if (!seenArtifacts.has(e.artifactId)) return `${e.artifactId} was not returned by an artifact tool`;
      const h = histories.filter((x) => x.artifactId === e.artifactId);
      if (e.version !== null && !h.some((x) => x.versions.some((v) => v.version === e.version))) return `${e.artifactId} version ${e.version} not seen in its history`;
      if (e.shareAt !== null && !h.some((x) => x.shares.some((s) => Date.parse(s.at) === Date.parse(e.shareAt!)))) return `${e.artifactId} share at ${e.shareAt} not seen in its history`;
      if (e.ticketState !== null && !tickets.some((x) => x.artifactId === e.artifactId && x.stateHistory.some((s) => s.state === e.ticketState))) return `${e.artifactId} ticket state ${e.ticketState} not seen`;
      return null;
    };

    const perCriterion: VerificationOutput["perCriterion"] = [];
    for (const criterion of input.commitment.completionCriteria) {
      const got = out.perCriterion.find((p) => sameText(p.criterion, criterion));
      if (!got) {
        itemErrors.push({ itemRef: criterion.slice(0, 60), reason: "criterion not assessed" });
        perCriterion.push({ criterion, status: "unknown", evidence: [], note: "Not assessed." });
        continue;
      }
      const evidence = got.evidence.filter((e) => {
        const bad = validEvidence(e);
        if (bad) itemErrors.push({ itemRef: criterion.slice(0, 60), reason: bad });
        return !bad;
      });
      let status = got.status;
      if (status === "met" && evidence.length === 0) {
        itemErrors.push({ itemRef: criterion.slice(0, 60), reason: "met needs artifact evidence" });
        status = "unknown";
      }
      perCriterion.push({ criterion, status, evidence, note: got.note });
    }
    for (const p of out.perCriterion) {
      if (!input.commitment.completionCriteria.some((c) => sameText(c, p.criterion))) itemErrors.push({ itemRef: p.criterion.slice(0, 60), reason: "not one of the commitment's criteria" });
    }

    const statuses = perCriterion.map((p) => p.status);
    let verdict = out.verdict;
    const forced = statuses.includes("conflicting") ? "conflicting" : statuses.every((s) => s === "met") ? "verified" : null;
    if (forced === "conflicting" && verdict !== "conflicting") verdict = "conflicting";
    else if (verdict === "verified" && forced !== "verified") verdict = statuses.includes("not_met") ? "not_verified" : "needs_human_review";
    else if (verdict === "conflicting" && forced !== "conflicting") verdict = "needs_human_review";
    if (verdict !== out.verdict) notes.push(`Verdict corrected from ${out.verdict} to ${verdict} (verdict rule)`);
    return { result: { commitmentId: out.commitmentId, perCriterion, verdict, rationale: out.rationale }, outputErrors: [], itemErrors, notes };
  },
};
