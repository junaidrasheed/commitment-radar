import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { AuditEvent, Commitment, Person, Segment, Source, VerificationRecord } from "@/lib/schemas";

const DS = join(process.cwd(), "data/datasets/kestrel");
const read = <T>(p: string): T => JSON.parse(readFileSync(join(DS, p), "utf8")) as T;

export const people = () => read<Person[]>("people.json");
export const seedBase = () => read<{ seedVersion: string; commitments: Commitment[]; verifications: VerificationRecord[]; audit: AuditEvent[] }>("seed-base.json");
export function sources(): Map<string, { source: Source; segments: Segment[] }> {
  const out = new Map<string, { source: Source; segments: Segment[] }>();
  for (const f of readdirSync(join(DS, "sources"))) {
    const s = read<{ source: Source; segments: Segment[] }>(`sources/${f}`);
    out.set(s.source.id, s);
  }
  return out;
}
export const segment = (id: string): Segment => {
  for (const { segments } of sources().values()) {
    const s = segments.find((x) => x.id === id);
    if (s) return s;
  }
  throw new Error(`no segment ${id}`);
};

let n = 0;
export const ctx = (now = "2026-11-25T18:00:00+05:00") => ({ now, realMs: Date.parse(now), newId: (p: string) => `${p}-t${String(++n).padStart(7, "0")}` });
