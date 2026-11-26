// Shared rendering and post-check helpers for agent definitions.
import "server-only";
import { buildEvidence, isEvidence } from "@/lib/engines/quotes";
import type { Evidence, Source } from "@/lib/schemas";
import type { LedgerEntry } from "@/lib/tools/registry";
import type { ToolContext } from "@/lib/tools/types";

export const FEATURES = { followUps: false } as const; // FR-18 (SHOULD) not built yet

/** specs/14 §1.2: one line per segment inside a data block. */
export function segmentsBlock(ctx: ToolContext, sourceId: string): string {
  const s = ctx.data.sources.get(sourceId);
  if (!s) return "";
  const lines = s.segments.map((x) => `[${x.id}] ${x.speakerLabel}: ${x.text}`).join("\n");
  return `<data kind="segments" source="${sourceId}">\n${lines}\n</data>`;
}
export const inputBlock = (obj: unknown) => `<input>\n${JSON.stringify(obj, null, 1)}\n</input>`;

export function currentSource(ctx: ToolContext): Source {
  const s = ctx.sourceId ? ctx.data.sources.get(ctx.sourceId) : undefined;
  if (!s) throw new Error("No current source for this step");
  return s.source;
}

/** Sources a citation may come from: the current source and earlier sources of the same project. */
export function citableSource(ctx: ToolContext, sourceId: string): boolean {
  const s = ctx.data.sources.get(sourceId);
  if (!s || s.source.projectId !== ctx.projectId) return false;
  if (!ctx.sourceId || sourceId === ctx.sourceId) return true;
  const cur = ctx.data.sources.get(ctx.sourceId);
  return !!cur && Date.parse(s.source.startedAt) < Date.parse(cur.source.startedAt);
}

/** Verify a quote in a segment of an allowed source; returns Evidence or an error reason. */
export function verifyQuote(ctx: ToolContext, segmentId: string, quote: string, kind: Evidence["kind"], onlyCurrent = true): Evidence | string {
  const seg = ctx.data.segments.get(segmentId);
  if (!seg) return `unknown segment ${segmentId}`;
  if (onlyCurrent ? seg.sourceId !== ctx.sourceId : !citableSource(ctx, seg.sourceId)) return `segment ${segmentId} is outside this source`;
  const e = buildEvidence(seg, quote, kind);
  return isEvidence(e) ? e : `quote not found in ${segmentId} (${e.error})`;
}

export const okResults = (ledger: LedgerEntry[], tool: string) =>
  ledger.filter((l) => l.tool === tool && l.result.ok).map((l) => (l.result as { ok: true; result: unknown }).result);

/** Person IDs returned by lookup_person / get_project_team in this step; and for each lookup, whether it was a tie. */
export function ledgerPeople(ledger: LedgerEntry[]) {
  const ids = new Set<string>();
  const uniqueTop = new Set<string>();
  const tiedGroups: string[][] = [];
  for (const r of okResults(ledger, "lookup_person") as { personId: string; score: number }[][]) {
    r.forEach((m) => ids.add(m.personId));
    if (r.length === 0) continue;
    const top = r[0]!.score;
    const tied = r.filter((m) => m.score === top).map((m) => m.personId);
    if (tied.length === 1) uniqueTop.add(tied[0]!);
    else tiedGroups.push(tied);
  }
  const teams = new Set<string>();
  for (const r of okResults(ledger, "get_project_team") as { team: { teamId: string } | null; people: { personId: string }[] }[]) {
    r.people.forEach((p) => { ids.add(p.personId); uniqueTop.add(p.personId); });
    if (r.team) teams.add(r.team.teamId);
  }
  return { ids, uniqueTop, tiedGroups, teams };
}

export const sameText = (a: string, b: string) => a.trim().toLowerCase().replace(/\s+/g, " ") === b.trim().toLowerCase().replace(/\s+/g, " ");
