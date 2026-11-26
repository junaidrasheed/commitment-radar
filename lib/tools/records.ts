// list_commitments, get_commitment, search_artifacts, get_artifact, get_artifact_history, get_ticket.
// Artifact events after the demo clock are hidden (specs/10 §3.8).
import "server-only";
import { z } from "zod";
import { tokens } from "@/lib/engines/text";
import type { Artifact } from "@/lib/schemas";
import { defineTool, fail, ok, type Tool, type ToolContext } from "./types";

const summary = (c: ToolContext["commitments"][number]) => ({
  id: c.id, title: c.title, ownerPersonId: c.owner.personId, ownerTeamId: c.owner.teamId, owedBy: c.owedBy, deadlineDate: c.deadline.date, state: c.state,
});

/** The artifact as visible at the demo clock (versions, shares and ticket states after it removed). */
export function visibleArtifact(a: Artifact, clockNow: string): Artifact | null {
  const now = Date.parse(clockNow);
  const before = (t: string) => Date.parse(t) <= now;
  const versions = a.versions.filter((v) => before(v.createdAt));
  const ticket = a.ticket
    ? { ...a.ticket, stateHistory: a.ticket.stateHistory.filter((s) => before(s.at)), comments: a.ticket.comments.filter((c) => before(c.at)) }
    : null;
  if (versions.length === 0 && (!ticket || ticket.stateHistory.length === 0)) return null;
  return { ...a, versions, shares: a.shares.filter((s) => before(s.at)), ticket };
}

function artifactInScope(ctx: ToolContext, id: string) {
  const a = ctx.data.artifacts.find((x) => x.id === id);
  if (!a) return fail("NOT_FOUND", `Unknown artifact ${id}`);
  if (a.projectId !== ctx.projectId) return fail("OUT_OF_SCOPE", `Artifact ${id} is outside this task`);
  const v = visibleArtifact(a, ctx.clockNow);
  return v ?? fail("NOT_FOUND", `Artifact ${id} has no history before the check time`);
}

export const recordTools: Tool[] = [
  defineTool({
    name: "list_commitments", description: "Existing commitments of a project (at most 20, summary fields).",
    args: z.strictObject({ projectId: z.string(), filter: z.string().max(80).optional() }),
    run: ({ projectId, filter }, ctx) => {
      if (projectId !== ctx.projectId) return fail("OUT_OF_SCOPE", `Project ${projectId} is outside this task`);
      const q = filter ? tokens(filter) : [];
      const rows = new Map(ctx.commitments.filter((c) => c.projectId === projectId).map((c) => [c.id, { ...summary(c), text: `${c.title} ${c.description}` as string }] as const));
      for (const s of ctx.summaries ?? []) rows.set(s.id, { ...s, ownerTeamId: rows.get(s.id)?.ownerTeamId ?? null, text: s.title });
      return ok([...rows.values()]
        .filter((c) => q.length === 0 || q.some((t) => tokens(c.text).includes(t)))
        .sort((a, b) => a.id.localeCompare(b.id))
        .slice(0, 20)
        .map(({ text: _t, ...c }) => c));
    },
  }),
  defineTool({
    name: "get_commitment", description: "A commitment with its completion criteria, done report and evidence.",
    args: z.strictObject({ commitmentId: z.string() }),
    run: ({ commitmentId }, ctx) => {
      const c = ctx.commitments.find((x) => x.id === commitmentId);
      if (!c) {
        const s = ctx.summaries?.find((x) => x.id === commitmentId);
        return s ? ok(s) : fail("NOT_FOUND", `Unknown commitment ${commitmentId}`);
      }
      if (c.projectId !== ctx.projectId) return fail("OUT_OF_SCOPE", `Commitment ${commitmentId} is outside this task`);
      return ok(c);
    },
  }),
  defineTool({
    name: "search_artifacts", description: "Documents and tickets of a project matching a query (at most 8).",
    args: z.strictObject({ projectId: z.string(), query: z.string().min(1).max(200), kind: z.enum(["document", "ticket"]).optional() }),
    run: ({ projectId, query, kind }, ctx) => {
      if (projectId !== ctx.projectId) return fail("OUT_OF_SCOPE", `Project ${projectId} is outside this task`);
      const q = tokens(query);
      return ok(ctx.data.artifacts
        .filter((a) => a.projectId === projectId && (!kind || a.kind === kind))
        .map((a) => visibleArtifact(a, ctx.clockNow))
        .filter((a): a is Artifact => a !== null)
        .map((a) => ({ a, hits: q.filter((t) => tokens(`${a.ticket?.key ?? ""} ${a.title}`).includes(t)).length }))
        .filter((x) => x.hits > 0)
        .sort((x, y) => y.hits - x.hits || x.a.id.localeCompare(y.a.id))
        .slice(0, 8)
        .map(({ a }) => ({ artifactId: a.id, key: a.ticket?.key ?? null, title: a.title, kind: a.kind, latestVersion: a.versions.at(-1)?.version ?? null,
          latestStatus: a.versions.at(-1)?.status ?? null, ticketState: a.ticket?.stateHistory.at(-1)?.state ?? null })));
    },
  }),
  defineTool({
    name: "get_artifact", description: "Artifact metadata and the latest content excerpt.",
    args: z.strictObject({ artifactId: z.string() }),
    run: ({ artifactId }, ctx) => {
      const a = artifactInScope(ctx, artifactId);
      if ("ok" in a) return a;
      const latest = a.versions.at(-1);
      return ok({ artifactId: a.id, title: a.title, kind: a.kind, latestVersion: latest?.version ?? null, latestStatus: latest?.status ?? null,
        authorPersonId: latest?.authorPersonId ?? null, excerpt: latest?.excerpt.slice(0, 2048) ?? null });
    },
  }),
  defineTool({
    name: "get_artifact_history", description: "Versions (status, author, time) and share events (recipient, time) of an artifact.",
    args: z.strictObject({ artifactId: z.string() }),
    run: ({ artifactId }, ctx) => {
      const a = artifactInScope(ctx, artifactId);
      if ("ok" in a) return a;
      return ok({ artifactId: a.id, versions: a.versions.map(({ excerpt: _e, ...v }) => v), shares: a.shares });
    },
  }),
  defineTool({
    name: "get_ticket",
    description: "An issue-tracker ticket: key, title, description, state, assignee, due date, labels, state history, blocking tickets, linked documents and comments.",
    args: z.strictObject({ artifactId: z.string() }),
    run: ({ artifactId }, ctx) => {
      const a = artifactInScope(ctx, artifactId);
      if ("ok" in a) return a;
      if (!a.ticket) return fail("BAD_ARGS", `${artifactId} is not a ticket`);
      const t = a.ticket;
      const visible = (id: string) => {
        const x = ctx.data.artifacts.find((y) => y.id === id && y.projectId === a.projectId);
        return x ? visibleArtifact(x, ctx.clockNow) : null;
      };
      const blockedBy = t.blockedBy.flatMap((id) => {
        const b = visible(id);
        return b?.ticket ? [{ artifactId: b.id, key: b.ticket.key, title: b.title, state: b.ticket.stateHistory.at(-1)?.state ?? null }] : [];
      });
      const links = t.links.flatMap((id) => { const d = visible(id); return d ? [{ artifactId: d.id, title: d.title, kind: d.kind }] : []; });
      return ok({
        artifactId: a.id, key: t.key, title: a.title, description: t.description, state: t.stateHistory.at(-1)?.state ?? null,
        assigneePersonId: t.assigneePersonId, dueDate: t.dueDate, labels: t.labels, stateHistory: t.stateHistory, blockedBy, links, comments: t.comments,
      });
    },
  }),
];
