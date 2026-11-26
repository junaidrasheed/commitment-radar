// specs/13 §13 — effective state = seed records overridden by overlay records with the same ID, plus overlay-only records.
import type { AuditEvent, Candidate, Commitment, Draft, Observation, Overlay, UpdateProposal, VerificationRecord } from "@/lib/schemas";

export type SeedState = {
  seedVersion: string;
  commitments: Commitment[];
  verifications: VerificationRecord[];
  audit: AuditEvent[];
  candidates?: Candidate[];
  observations?: Observation[];
};

export type EffectiveState = {
  candidates: Candidate[];
  commitments: Commitment[];
  observations: Observation[];
  verifications: VerificationRecord[];
  drafts: Draft[];
  updates: UpdateProposal[];
  audit: AuditEvent[];
  overlayDiscarded: boolean;
};

function merge<T extends { id: string }>(seed: T[], overlay: Record<string, T> | undefined): T[] {
  const byId = new Map(seed.map((r) => [r.id, r] as const));
  for (const [id, r] of Object.entries(overlay ?? {})) byId.set(id, r);
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function effective(seed: SeedState, overlay: Overlay | null): EffectiveState {
  const discarded = overlay !== null && overlay.seedVersion !== seed.seedVersion;
  const o = discarded ? null : overlay;
  return {
    candidates: merge(seed.candidates ?? [], o?.candidates),
    commitments: merge(seed.commitments, o?.commitments),
    observations: merge(seed.observations ?? [], o?.observations),
    verifications: merge(seed.verifications, o?.verifications),
    drafts: merge([], o?.drafts),
    updates: merge([], o?.updates),
    audit: [...seed.audit, ...(o?.audit ?? [])].sort((a, b) => a.atReal - b.atReal || a.id.localeCompare(b.id)),
    overlayDiscarded: discarded,
  };
}
