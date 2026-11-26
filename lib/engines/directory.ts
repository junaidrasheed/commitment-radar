// specs/13 §4 — directory matcher. No project or meeting boosts.
import type { Person } from "@/lib/schemas";
import { nameTokens } from "./text";

export type PersonMatch = Pick<Person, "name" | "title" | "organisation" | "teamIds" | "projectIds"> & {
  personId: string;
  score: number;
  matchBasis: "full_name" | "alias" | "initial_last" | "first_name" | "last_name";
};

const TITLES = new Set(["mr", "ms", "mrs", "dr"]);
const ROLE_WORDS = new Set(["qa", "dev", "team", "someone", "somebody", "everyone", "devops", "design", "client", "we", "us", "they"]);
const clean = (s: string) => nameTokens(s).filter((t) => !TITLES.has(t));

export function lookupPerson(name: string, directory: Person[]): PersonMatch[] {
  const q = clean(name);
  if (q.length === 0 || q.every((t) => ROLE_WORDS.has(t) || t === "the")) return [];
  const qs = q.join(" ");
  const out: PersonMatch[] = [];
  for (const p of directory) {
    const full = clean(p.name);
    const first = full[0] ?? "";
    const last = full[full.length - 1] ?? "";
    let score = 0;
    let basis: PersonMatch["matchBasis"] = "full_name";
    const consider = (s: number, b: PersonMatch["matchBasis"]) => {
      if (s > score) { score = s; basis = b; }
    };
    if (qs === full.join(" ")) consider(1.0, "full_name");
    if (p.aliases.some((a) => clean(a).join(" ") === qs)) consider(0.9, "alias");
    if (q.length === 2 && q[0]!.length === 1 && q[0] === first[0] && q[1] === last) consider(0.8, "initial_last");
    if (q.length === 1 && q[0] === first) consider(0.7, "first_name");
    if (q.length === 1 && q[0] === last && full.length > 1) consider(0.6, "last_name");
    if (score >= 0.6) {
      out.push({ personId: p.id, name: p.name, title: p.title, organisation: p.organisation, teamIds: p.teamIds, projectIds: p.projectIds, score, matchBasis: basis });
    }
  }
  return out.sort((a, b) => b.score - a.score || a.personId.localeCompare(b.personId));
}

/** IDs tied for the top score when two or more people share it (the ambiguity rule); [] otherwise. */
export function ambiguousTop(matches: PersonMatch[]): string[] {
  if (matches.length < 2 || matches[0]!.score !== matches[1]!.score) return [];
  const top = matches[0]!.score;
  return matches.filter((m) => m.score === top).map((m) => m.personId);
}
