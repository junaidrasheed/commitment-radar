// specs/13 §8 — duplicate pre-filter. Nothing merges automatically.
import { DateTime } from "luxon";
import type { Deadline, OwnerRef } from "@/lib/schemas";
import { jaccard, tokens } from "./text";

export type DedupeItem = { id: string; projectId: string; owner: OwnerRef; deadline: Pick<Deadline, "date">; title: string; text: string };

const unresolvedOwner = (o: OwnerRef) => o.personId === null && o.teamId === null;
const sameOwner = (a: OwnerRef, b: OwnerRef) =>
  unresolvedOwner(a) || unresolvedOwner(b) || (a.personId !== null && a.personId === b.personId) || (a.teamId !== null && a.teamId === b.teamId);

function deadlinesClose(a: string | null, b: string | null): boolean {
  if (!a || !b) return true;
  const days = Math.abs(DateTime.fromISO(a).diff(DateTime.fromISO(b), "days").days);
  return days <= 7;
}

export function similarity(a: DedupeItem, b: DedupeItem): number {
  return jaccard(tokens(`${a.title} ${a.text}`), tokens(`${b.title} ${b.text}`));
}

export function isPossibleDuplicate(a: DedupeItem, b: DedupeItem): boolean {
  return a.projectId === b.projectId && sameOwner(a.owner, b.owner) && deadlinesClose(a.deadline.date, b.deadline.date) && similarity(a, b) >= 0.5;
}

/** IDs among `others` that may duplicate `item` (sorted, item itself excluded). */
export function possibleDuplicates(item: DedupeItem, others: DedupeItem[]): string[] {
  return others.filter((o) => o.id !== item.id && isPossibleDuplicate(item, o)).map((o) => o.id).sort();
}
