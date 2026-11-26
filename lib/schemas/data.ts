// specs/11 §3 — bundled workspace data.
import { z } from "zod";
import {
  ArtifactId, ClientId, IsoDateTime, PersonId, ProjectId, SegmentId, SourceId, TeamId, Text600, Text80, Tz, WorkspaceId,
} from "./primitives";

export const Workspace = z.strictObject({
  id: WorkspaceId,
  name: Text80,
  timezone: Tz,
  demoDate: IsoDateTime,
  seedVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  personaPersonId: PersonId,
});
export const Client = z.strictObject({ id: ClientId, name: Text80 });
export const Team = z.strictObject({ id: TeamId, name: Text80, managerPersonId: PersonId });
export const Project = z.strictObject({
  id: ProjectId, clientId: ClientId, name: Text80, teamId: TeamId, managerPersonId: PersonId, clientContactIds: z.array(PersonId),
});
export const Person = z.strictObject({
  id: PersonId,
  name: Text80,
  aliases: z.array(z.string()),
  title: Text80,
  organisation: z.union([z.literal("internal"), ClientId]),
  teamIds: z.array(TeamId),
  projectIds: z.array(ProjectId),
  email: z.string().regex(/@[a-z0-9.-]+\.example$/),
});
export const Source = z.strictObject({
  id: SourceId,
  projectId: ProjectId,
  title: Text80,
  sourceType: z.literal("meeting_transcript"),
  startedAt: IsoDateTime,
  timezone: Tz,
  participants: z.array(z.strictObject({ label: z.string(), personId: PersonId.nullable() })),
  isFollowUpOf: SourceId.nullable(),
  checksum: z.string().regex(/^[0-9a-f]{64}$/),
  visibility: z.literal("project"),
  contextOnly: z.boolean(),
});
export const Segment = z.strictObject({
  id: SegmentId,
  sourceId: SourceId,
  ordinal: z.number().int().min(1),
  speakerLabel: z.string(),
  speakerPersonId: PersonId.nullable(),
  text: z.string().min(1),
  startOffset: z.number().int().nonnegative(),
  endOffset: z.number().int().nonnegative(),
});
export const Artifact = z.strictObject({
  id: ArtifactId,
  projectId: ProjectId,
  kind: z.enum(["document", "ticket"]),
  title: Text80,
  versions: z.array(z.strictObject({
    version: z.string(), status: z.enum(["draft", "in_review", "final"]), createdAt: IsoDateTime, authorPersonId: PersonId, excerpt: Text600,
  })),
  shares: z.array(z.strictObject({ toPersonId: PersonId, at: IsoDateTime })),
  ticket: z.strictObject({
    key: z.string(),
    stateHistory: z.array(z.strictObject({ state: z.enum(["to_do", "in_progress", "waiting_on_vendor", "done"]), at: IsoDateTime })),
    assigneePersonId: PersonId.nullable(),
  }).nullable(),
});

export type Workspace = z.infer<typeof Workspace>;
export type Client = z.infer<typeof Client>;
export type Team = z.infer<typeof Team>;
export type Project = z.infer<typeof Project>;
export type Person = z.infer<typeof Person>;
export type Source = z.infer<typeof Source>;
export type Segment = z.infer<typeof Segment>;
export type Artifact = z.infer<typeof Artifact>;
