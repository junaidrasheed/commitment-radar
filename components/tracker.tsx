"use client";
// Issue-tracker display shared by the Evidence tab and commitments (D-076, D-077; specs/15 §3.3–3.5).
import Link from "next/link";
import type { Artifact, TicketState } from "@/lib/schemas";
import { artifacts } from "@/lib/client/data";
import { fmtDay, personName } from "@/lib/client/format";
import { Card, Chip } from "./ui";

// Linear-style ticket states.
export const TICKET_STATE: Record<TicketState, { label: string; tone: "success" | "neutral" | "warning" | "info" }> = {
  backlog: { label: "Backlog", tone: "neutral" }, todo: { label: "Todo", tone: "neutral" }, in_progress: { label: "In Progress", tone: "info" },
  in_review: { label: "In Review", tone: "info" }, done: { label: "Done", tone: "success" }, canceled: { label: "Canceled", tone: "neutral" },
};

export const TicketStateChip = ({ state }: { state: TicketState }) => <Chip tone={TICKET_STATE[state].tone}>{TICKET_STATE[state].label}</Chip>;

/** The ticket's state as of the demo clock (the Auditor's tools apply the same rule), or null before it was created. */
export function ticketStateAt(a: Artifact, nowIso: string): TicketState | null {
  const now = new Date(nowIso).getTime();
  return a.ticket?.stateHistory.filter((s) => new Date(s.at).getTime() <= now).at(-1)?.state ?? null;
}

const ticketById = (id: string | null) => (id ? artifacts.find((a) => a.id === id && a.ticket) : undefined);

/** Compact "ATL-105 · Done" chip for the commitments list. */
export function TicketKeyChip({ artifactId, now }: { artifactId: string | null; now: string }) {
  const a = ticketById(artifactId);
  if (!a?.ticket) return null;
  const st = ticketStateAt(a, now);
  return (
    <span data-testid={`ticket-chip-${a.id}`} title={`${a.ticket.key} ${a.title}${st ? ` · ${TICKET_STATE[st].label}` : ""}`}
      className="inline-flex shrink-0 items-center gap-1 rounded-[6px] border border-border bg-bg px-1.5 py-0.5 font-mono text-[11px] text-muted-text">
      {a.ticket.key}{st && <span className="font-sans">· {TICKET_STATE[st].label}</span>}
    </span>
  );
}

/** Drawer panel: the ticket this commitment is tracked in. */
export function TrackerPanel({ artifactId, now }: { artifactId: string | null; now: string }) {
  const a = ticketById(artifactId);
  if (!a?.ticket) return null;
  const t = a.ticket;
  const st = ticketStateAt(a, now);
  const links = t.links.map((id) => artifacts.find((x) => x.id === id)).filter((x): x is Artifact => !!x);
  return (
    <Card title="Tracker" testId="commit-ticket">
      <div className="space-y-1 text-[13.5px]">
        <p className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[12px] text-muted-text">{t.key}</span>
          <span className="font-medium">{a.title}</span>
          {st ? <TicketStateChip state={st} /> : <Chip>Not created yet</Chip>}
          {t.labels.includes("blocked") && <Chip tone="warning">Blocked</Chip>}
        </p>
        <p className="text-[12.5px] text-muted-text">{t.assigneePersonId ? personName(t.assigneePersonId) : "Unassigned"}{t.dueDate ? ` · due ${fmtDay(t.dueDate)}` : ""}{links.length ? ` · linked: ${links.map((d) => d.title).join(", ")}` : " · no linked documents"}</p>
        <Link className="text-[12.5px] text-accent-text underline" href="/sources?tab=evidence">Open in Evidence</Link>
      </div>
    </Card>
  );
}
