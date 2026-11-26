// Bundled workspace data (specs/12 §2: the server loads sources, segments, directory, projects and artifacts by ID).
// Never imports answer keys or recorded runs.
import "server-only";
import workspaceFile from "@/data/datasets/kestrel/workspace.json";
import peopleFile from "@/data/datasets/kestrel/people.json";
import projectsFile from "@/data/datasets/kestrel/projects.json";
import artifactsFile from "@/data/datasets/kestrel/artifacts.json";
import seedBaseFile from "@/data/datasets/kestrel/seed-base.json";
import S00 from "@/data/datasets/kestrel/sources/S-00.json";
import S01 from "@/data/datasets/kestrel/sources/S-01.json";
import T1 from "@/data/datasets/kestrel/sources/T1.json";
import T2 from "@/data/datasets/kestrel/sources/T2.json";
import T3 from "@/data/datasets/kestrel/sources/T3.json";
import T4 from "@/data/datasets/kestrel/sources/T4.json";
import T5 from "@/data/datasets/kestrel/sources/T5.json";
import type { Artifact, Client, Commitment, Person, Project, Segment, Source, Team, Workspace } from "@/lib/schemas";

export type BundledData = {
  workspace: Workspace;
  clients: Client[];
  teams: Team[];
  projects: Project[];
  people: Person[];
  artifacts: Artifact[];
  sources: Map<string, { source: Source; segments: Segment[] }>;
  segments: Map<string, Segment>;
  seedCommitments: Commitment[];
};

let cached: BundledData | null = null;

/** Bundled data is validated at build time by check:data; here it is only typed and indexed. */
export function data(): BundledData {
  if (cached) return cached;
  const sourceFiles = [S00, S01, T1, T2, T3, T4, T5] as unknown as { source: Source; segments: Segment[] }[];
  const sources = new Map(sourceFiles.map((f) => [f.source.id, f] as const));
  const segments = new Map(sourceFiles.flatMap((f) => f.segments.map((s) => [s.id, s] as const)));
  const ws = workspaceFile as unknown as { workspace: Workspace; clients: Client[]; teams: Team[] };
  cached = {
    workspace: ws.workspace, clients: ws.clients, teams: ws.teams,
    projects: projectsFile as unknown as Project[], people: peopleFile as unknown as Person[],
    artifacts: artifactsFile as unknown as Artifact[], sources, segments,
    seedCommitments: (seedBaseFile as unknown as { commitments: Commitment[] }).commitments,
  };
  return cached;
}
