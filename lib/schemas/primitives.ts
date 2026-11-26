// specs/11 §1 — primitives. Isomorphic (browser, server, scripts).
import { z } from "zod";

const isValidDate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  if (!y || !m || !d) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

export const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidDate, "invalid calendar date");
export const IsoDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?([+-]\d{2}:\d{2}|Z)$/, "ISO 8601 with offset");
export const TimeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const Tz = z.string().min(1);
export const EpochMs = z.number().int().nonnegative();
export const RelMs = z.number().int().nonnegative();

export const WorkspaceId = z.string().regex(/^ws-[a-z0-9-]+$/);
export const PersonId = z.string().regex(/^P-\d{2}$/);
export const TeamId = z.string().regex(/^TM-[A-Z]+$/);
export const ClientId = z.string().regex(/^CL-[A-Z]+$/);
export const ProjectId = z.string().regex(/^PR-[A-Z]+$/);
export const SourceId = z.string().regex(/^(S-\d{2}|T\d)$/);
export const SegmentId = z.string().regex(/^(S-\d{2}|T\d)-\d{3}$/);
export const ArtifactId = z.string().regex(/^A-\d{2}$/);
export const SeedCommitmentId = z.string().regex(/^C-\d{2}$/);
export const RunId = z.string().regex(/^(run-[0-9a-f]{8}|rec-[a-z0-9-]+)$/);
export const LiveRunId = z.string().regex(/^run-[0-9a-f]{8}$/);
export const CandidateId = z.string().regex(/^CD-[0-9a-z]{8}-\d{2}$/);
export const CreatedCommitmentId = z.string().regex(/^CM-[0-9a-z]{8}-\d{2}$/);
export const CommitmentId = z.union([SeedCommitmentId, CreatedCommitmentId]);
export const SpanId = z.string().regex(/^SP-\d{3}$/);
export const ObservationId = z.string().regex(/^OB-[0-9a-z]{8}-\d{2}$/);
export const DraftId = z.string().regex(/^DR-[0-9a-z]{8}$/);
export const VerificationId = z.string().regex(/^VR-[0-9a-z]{8}$/);
export const UpdateId = z.string().regex(/^UP-[0-9a-z]{8}$/);
export const AuditId = z.string().regex(/^AU-[0-9a-z]{8}$/);

const trimmed = (max: number) => z.string().trim().min(1).max(max);
export const Text80 = trimmed(80);
export const Text200 = trimmed(200);
export const Text300 = trimmed(300);
export const Text600 = trimmed(600);

export type IsoDate = z.infer<typeof IsoDate>;
export type IsoDateTime = z.infer<typeof IsoDateTime>;
export type PersonId = z.infer<typeof PersonId>;
export type SourceId = z.infer<typeof SourceId>;
export type SegmentId = z.infer<typeof SegmentId>;
export type CommitmentId = z.infer<typeof CommitmentId>;
export type CandidateId = z.infer<typeof CandidateId>;
export type RunId = z.infer<typeof RunId>;
