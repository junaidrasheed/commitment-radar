// specs/11 §7 — runs and the browser overlay.
import { z } from "zod";
import { AgentId, EngineStepId, RunMode, RunStatus, StepStatus, ToolMode, Workflow } from "./enums";
import { AppError } from "./errors";
import { ExtractionPlan } from "./agents";
import { RunEvent, SubjectId } from "./events";
import { EpochMs, RunId, SourceId, WorkspaceId } from "./primitives";
import { Candidate, Commitment, Draft, AuditEvent, Observation, UpdateProposal, VerificationRecord } from "./records";
import { DemoClock } from "./values";

export const StepState = z.strictObject({
  id: z.string(),
  agent: z.union([AgentId, EngineStepId]),
  status: StepStatus,
  attempt: z.number().int().min(1),
  output: z.unknown().nullable(),
  error: AppError.nullable(),
  startedAt: EpochMs.nullable(),
  endedAt: EpochMs.nullable(),
  llmCalls: z.number().int().nonnegative(),
  toolCalls: z.number().int().nonnegative(),
});

export const RunState = z.strictObject({
  id: RunId,
  workflow: Workflow,
  mode: RunMode,
  subjectId: SubjectId,
  plan: ExtractionPlan.nullable(),
  steps: z.array(StepState),
  events: z.array(RunEvent),
  status: RunStatus,
  startedAt: EpochMs,
  endedAt: EpochMs.nullable(),
  model: z.string().nullable(),
  toolMode: ToolMode.nullable(),
  llmCalls: z.number().int().nonnegative(),
  toolCalls: z.number().int().nonnegative(),
  estimatedCostUsd: z.number().nullable(),
  correlationId: z.string().regex(/^[0-9a-f]{16}$/),
});

export const Overlay = z.strictObject({
  schemaVersion: z.literal(1),
  workspaceId: WorkspaceId,
  seedVersion: z.string(),
  clock: DemoClock,
  candidates: z.record(z.string(), Candidate),
  observations: z.record(z.string(), Observation),
  commitments: z.record(z.string(), Commitment),
  updates: z.record(z.string(), UpdateProposal),
  verifications: z.record(z.string(), VerificationRecord),
  drafts: z.record(z.string(), Draft),
  audit: z.array(AuditEvent),
  runs: z.record(z.string(), RunState),
  processedSources: z.record(SourceId, z.array(RunId)),
  appliedRecordedRuns: z.array(RunId),
});

export type StepState = z.infer<typeof StepState>;
export type RunState = z.infer<typeof RunState>;
export type Overlay = z.infer<typeof Overlay>;
