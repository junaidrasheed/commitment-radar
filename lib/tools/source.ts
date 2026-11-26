// Source tools: get_source_outline, get_source_metadata, list_participants, get_segments, search_source, search_sources, find_related_sources.
import "server-only";
import { z } from "zod";
import { lookupPerson } from "@/lib/engines/directory";
import { tokens } from "@/lib/engines/text";
import type { Segment, Source } from "@/lib/schemas";
import { defineTool, fail, ok, type Tool, type ToolContext } from "./types";

const SourceArg = z.strictObject({ sourceId: z.string() });

/** A source is in scope when it belongs to the request's project and, for WF-1, is the current source or an earlier one. */
function inScope(ctx: ToolContext, id: string): { source: Source; segments: Segment[] } | "NOT_FOUND" | "OUT_OF_SCOPE" {
  const s = ctx.data.sources.get(id);
  if (!s) return "NOT_FOUND";
  if (s.source.projectId !== ctx.projectId) return "OUT_OF_SCOPE";
  if (ctx.sourceId && id !== ctx.sourceId) {
    const current = ctx.data.sources.get(ctx.sourceId);
    if (current && Date.parse(s.source.startedAt) >= Date.parse(current.source.startedAt)) return "OUT_OF_SCOPE";
  }
  return s;
}
const scoped = (ctx: ToolContext, id: string) => {
  const s = inScope(ctx, id);
  return typeof s === "string" ? fail(s, s === "NOT_FOUND" ? `Unknown source ${id}` : `Source ${id} is outside this task`) : s;
};
const seg = (s: Segment) => ({ segmentId: s.id, ordinal: s.ordinal, speaker: s.speakerLabel, speakerPersonId: s.speakerPersonId, text: s.text, startOffset: s.startOffset, endOffset: s.endOffset });

function participants(ctx: ToolContext, source: Source) {
  return source.participants.map((p) => {
    const person = p.personId ? ctx.data.people.find((x) => x.id === p.personId) : undefined;
    return { label: p.label, personId: p.personId, name: person?.name ?? null, organisation: person?.organisation ?? null };
  });
}

function search(segments: Segment[], query: string) {
  const q = tokens(query);
  if (q.length === 0) return [];
  return segments
    .map((s) => ({ s, hits: q.filter((t) => tokens(s.text).includes(t)).length }))
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits || a.s.ordinal - b.s.ordinal)
    .slice(0, 8)
    .map(({ s }) => ({ sourceId: s.sourceId, segmentId: s.id, speaker: s.speakerLabel, snippet: s.text.slice(0, 200) }));
}

export const sourceTools: Tool[] = [
  defineTool({
    name: "get_source_outline", description: "Title, start time, timezone, participants, segment count and speakers of a transcript.", args: SourceArg,
    run: ({ sourceId }, ctx) => {
      const s = scoped(ctx, sourceId);
      if ("ok" in s) return s;
      return ok({ title: s.source.title, startedAt: s.source.startedAt, timezone: s.source.timezone, participants: participants(ctx, s.source),
        segmentCount: s.segments.length, speakers: [...new Set(s.segments.map((x) => x.speakerLabel))] });
    },
  }),
  defineTool({
    name: "get_source_metadata", description: "Start time, timezone, project and follow-up link of a transcript.", args: SourceArg,
    run: ({ sourceId }, ctx) => {
      const s = scoped(ctx, sourceId);
      if ("ok" in s) return s;
      return ok({ startedAt: s.source.startedAt, timezone: s.source.timezone, projectId: s.source.projectId, isFollowUpOf: s.source.isFollowUpOf });
    },
  }),
  defineTool({
    name: "list_participants", description: "Participants of a transcript with their directory matches.", args: SourceArg,
    run: ({ sourceId }, ctx) => {
      const s = scoped(ctx, sourceId);
      if ("ok" in s) return s;
      return ok(s.source.participants.map((p) => ({ label: p.label, matches: lookupPerson(p.label, ctx.data.people) })));
    },
  }),
  defineTool({
    name: "get_segments", description: "Segments of a transcript by ordinal range (at most 40).",
    args: z.strictObject({ sourceId: z.string(), fromOrdinal: z.number().int().min(1), toOrdinal: z.number().int().min(1) }),
    run: ({ sourceId, fromOrdinal, toOrdinal }, ctx) => {
      if (toOrdinal < fromOrdinal || toOrdinal - fromOrdinal >= 40) return fail("BAD_ARGS", "Range must be ascending and at most 40 segments");
      const s = scoped(ctx, sourceId);
      if ("ok" in s) return s;
      return ok(s.segments.filter((x) => x.ordinal >= fromOrdinal && x.ordinal <= toOrdinal).map(seg));
    },
  }),
  defineTool({
    name: "search_source", description: "Case-insensitive keyword search within one transcript (at most 8 segments).",
    args: z.strictObject({ sourceId: z.string(), query: z.string().min(1).max(200) }),
    run: ({ sourceId, query }, ctx) => {
      const s = scoped(ctx, sourceId);
      if ("ok" in s) return s;
      return ok(search(s.segments, query));
    },
  }),
  defineTool({
    name: "search_sources", description: "Keyword search across earlier transcripts of a project (at most 8 matches).",
    args: z.strictObject({ projectId: z.string(), query: z.string().min(1).max(200) }),
    run: ({ projectId, query }, ctx) => {
      if (projectId !== ctx.projectId) return fail("OUT_OF_SCOPE", `Project ${projectId} is outside this task`);
      const earlier = [...ctx.data.sources.values()].filter((s) => typeof inScope(ctx, s.source.id) !== "string" && s.source.id !== ctx.sourceId);
      return ok(search(earlier.flatMap((s) => s.segments), query));
    },
  }),
  defineTool({
    name: "find_related_sources", description: "Earlier transcripts of the same project, newest first (at most 5).", args: SourceArg,
    run: ({ sourceId }, ctx) => {
      const s = scoped(ctx, sourceId);
      if ("ok" in s) return s;
      const start = Date.parse(s.source.startedAt);
      return ok([...ctx.data.sources.values()]
        .filter((x) => x.source.projectId === s.source.projectId && Date.parse(x.source.startedAt) < start)
        .sort((a, b) => Date.parse(b.source.startedAt) - Date.parse(a.source.startedAt))
        .slice(0, 5)
        .map((x) => ({ sourceId: x.source.id, title: x.source.title, startedAt: x.source.startedAt })));
    },
  }),
];
