// Bundled, fictional workspace data for the browser (never answer keys or recordings).
import workspaceFile from "@/data/datasets/kestrel/workspace.json";
import peopleFile from "@/data/datasets/kestrel/people.json";
import projectsFile from "@/data/datasets/kestrel/projects.json";
import artifactsFile from "@/data/datasets/kestrel/artifacts.json";
import seedFile from "@/data/seed/seed.json";
import S00 from "@/data/datasets/kestrel/sources/S-00.json";
import S01 from "@/data/datasets/kestrel/sources/S-01.json";
import T1 from "@/data/datasets/kestrel/sources/T1.json";
import T2 from "@/data/datasets/kestrel/sources/T2.json";
import T3 from "@/data/datasets/kestrel/sources/T3.json";
import T4 from "@/data/datasets/kestrel/sources/T4.json";
import T5 from "@/data/datasets/kestrel/sources/T5.json";
import type { Artifact, Client, Person, Project, Segment, Source, Team, Workspace } from "@/lib/schemas";
import type { SeedState } from "@/lib/engines/effective";

const ws = workspaceFile as unknown as { workspace: Workspace; clients: Client[]; teams: Team[] };
const sourceFiles = [S00, S01, T1, T2, T3, T4, T5] as unknown as { source: Source; segments: Segment[] }[];

export const workspace = ws.workspace;
export const clients = ws.clients;
export const teams = ws.teams;
export const people = peopleFile as unknown as Person[];
export const projects = projectsFile as unknown as Project[];
export const artifacts = artifactsFile as unknown as Artifact[];
export const sources = sourceFiles.map((f) => f.source).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
export const segmentsBySource = new Map(sourceFiles.map((f) => [f.source.id, f.segments] as const));
export const segments = new Map(sourceFiles.flatMap((f) => f.segments.map((s) => [s.id, s] as const)));
export const seed = seedFile as unknown as SeedState & { processedSources: Record<string, string[]>; fromRecording: string | null };

/** Recorded runs bundled with the app (specs/12 §9); a file may be missing until it has been recorded. */
export const RECORDED_RUNS: Record<string, { workflow: "extraction" | "verification"; subjectId: string; label: string }> = {
  "rec-wf1-t1": { workflow: "extraction", subjectId: "T1", label: "Weekly Client Delivery Review" },
  "rec-wf1-t2": { workflow: "extraction", subjectId: "T2", label: "Client Workshop" },
  "rec-wf2-c02": { workflow: "verification", subjectId: "C-02", label: "Verify the weekly status report" },
  "rec-wf2-c03": { workflow: "verification", subjectId: "C-03", label: "Verify the data migration runbook" },
};
export const recordedFor = (subjectId: string) => Object.entries(RECORDED_RUNS).find(([, r]) => r.subjectId === subjectId)?.[0] ?? null;

export const personById = (id: string | null | undefined) => (id ? people.find((p) => p.id === id) : undefined);
export const projectById = (id: string) => projects.find((p) => p.id === id);
export const clientById = (id: string) => clients.find((c) => c.id === id);
export const sourceById = (id: string) => sources.find((s) => s.id === id);
export const teamById = (id: string | null | undefined) => (id ? teams.find((t) => t.id === id) : undefined);
