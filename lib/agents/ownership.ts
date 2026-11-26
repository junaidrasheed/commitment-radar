// specs/10 §3.5 — Ownership Resolution. Person IDs must come from tool results; ties are never resolved (specs/13 §4).
import "server-only";
import { OwnershipOutput, type OwnerInput, type OwnershipResult, type OwnershipResultItem } from "@/lib/schemas";
import { currentSource, inputBlock, ledgerPeople, segmentsBlock, verifyQuote } from "./helpers";
import type { AgentDef, ItemError } from "./types";

export const ownership: AgentDef<OwnerInput, OwnershipOutput, OwnershipResult> = {
  id: "ownership",
  tools: ["lookup_person", "get_project_team", "get_segments"],
  toolCap: 6,
  maxTokens: 4000,
  output: OwnershipOutput,
  render: ({ input, ctx }) => {
    const src = currentSource(ctx);
    return `${segmentsBlock(ctx, src.id)}\n${inputBlock({
      sourceId: src.id, projectId: src.projectId, participants: src.participants.map((p) => p.label),
      candidates: input.candidates.map((c) => ({
        spanId: c.spanId, segmentId: c.statement.segmentId, speaker: c.speakerLabel, speechAct: c.speechAct, acceptance: c.acceptance.status, action: c.action,
      })),
      contextFacts: input.contextFacts, participantsToResolve: input.participantsToResolve,
    })}`;
  },
  postCheck: (out, { input, ctx, ledger }) => {
    const itemErrors: ItemError[] = [];
    const notes: string[] = [];
    const wanted = new Set(input.candidates.map((c) => c.spanId));
    const people = ledgerPeople(ledger);
    const items: OwnershipResultItem[] = [];
    const seen = new Set<string>();
    const unresolved = (it: OwnershipResultItem, reason: string): OwnershipResultItem =>
      ({ ...it, owner: { personId: null, teamId: null }, basis: null, certainty: "low", unresolvedReason: reason });

    for (const raw of out.items) {
      if (!wanted.has(raw.spanId)) { itemErrors.push({ itemRef: raw.spanId, reason: "not one of the candidates" }); continue; }
      if (seen.has(raw.spanId)) { itemErrors.push({ itemRef: raw.spanId, reason: "more than one owner item" }); continue; }
      seen.add(raw.spanId);
      let it: OwnershipResultItem = { ...raw, evidence: null, ambiguousBetween: raw.ambiguousBetween.filter((id) => people.ids.has(id)) };
      if (raw.owner.personId && raw.owner.teamId) it = { ...it, owner: { personId: raw.owner.personId, teamId: null } };

      const pid = it.owner.personId;
      if (pid && !people.ids.has(pid)) { itemErrors.push({ itemRef: raw.spanId, reason: `owner ${pid} was not returned by a directory tool` }); it = unresolved(it, "Owner not confirmed by the directory"); }
      if (it.owner.teamId && !people.teams.has(it.owner.teamId)) { itemErrors.push({ itemRef: raw.spanId, reason: `team ${it.owner.teamId} was not returned by get_project_team` }); it = unresolved(it, "Team not confirmed by the directory"); }
      // Ambiguity rule: a person only ever returned as part of a tie is replaced by null with the tied IDs.
      const chosen = it.owner.personId;
      if (chosen && !people.uniqueTop.has(chosen)) {
        const group = people.tiedGroups.find((g) => g.includes(chosen));
        if (group) {
          notes.push(`${raw.spanId}: owner left unresolved because several people match equally`);
          it = { ...unresolved(it, "Several people match this name equally"), ambiguousBetween: group };
        }
      }
      if (it.counterpartyPersonId && !people.ids.has(it.counterpartyPersonId)) {
        itemErrors.push({ itemRef: raw.spanId, reason: `counterparty ${it.counterpartyPersonId} was not returned by a directory tool` });
        it = { ...it, counterpartyPersonId: null };
      }
      if (it.owner.personId || it.owner.teamId) {
        if (!raw.segmentId || !raw.quote) { itemErrors.push({ itemRef: raw.spanId, reason: "owner needs a segment ID and quote" }); it = unresolved(it, "Owner evidence missing"); }
        else {
          const ev = verifyQuote(ctx, raw.segmentId, raw.quote, "owner");
          if (typeof ev === "string") { itemErrors.push({ itemRef: raw.spanId, reason: ev }); it = unresolved(it, "Owner evidence could not be verified"); }
          else it = { ...it, evidence: ev, quote: ev.quote };
        }
      }
      // owedBy follows the owner's organisation.
      const person = it.owner.personId ? ctx.data.people.find((p) => p.id === it.owner.personId) : undefined;
      if (person) {
        const owedBy = person.organisation === "internal" ? "firm" : "client";
        if (owedBy !== it.owedBy) { notes.push(`${raw.spanId}: owed-by corrected to ${owedBy} (owner's organisation)`); it = { ...it, owedBy }; }
      }
      if (!it.owner.personId && !it.owner.teamId && !it.unresolvedReason) it = { ...it, unresolvedReason: "No owner stated" };
      items.push(it);
    }
    for (const id of wanted) if (!seen.has(id)) itemErrors.push({ itemRef: id, reason: "no owner item returned" });
    return { result: { items, notes: out.notes }, outputErrors: [], itemErrors, notes };
  },
};
