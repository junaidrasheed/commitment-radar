// specs/11 §9 — API bodies (StepInputs per step live beside the step handlers, specs/12 §2).
import { z } from "zod";
import { ErrorCode, ToolMode, Workflow } from "./enums";
import { SubjectId } from "./events";
import { IsoDateTime, LiveRunId } from "./primitives";

export const StepRequest = z.strictObject({
  runId: LiveRunId,
  workflow: Workflow,
  stepId: z.string().min(1).max(40),
  attempt: z.number().int().min(1).max(5),
  subjectId: SubjectId,
  clockNow: IsoDateTime,
  runLlmCallsSoFar: z.number().int().nonnegative(),
  allowedCalls: z.number().int().min(2).max(12),
  seqStart: z.number().int().nonnegative(),
  inputs: z.unknown(),
});
export const MAX_STEP_REQUEST_BYTES = 512 * 1024;

export const AccessRequest = z.strictObject({ code: z.string().min(1).max(64) });
export const Health = z.strictObject({
  ok: z.literal(true),
  version: z.string(),
  promptVersion: z.string(),
  liveEnabled: z.boolean(),
  toolMode: z.union([ToolMode, z.literal("auto")]),
  model: z.string().nullable(),
  llm: z.union([z.literal("ok"), ErrorCode]).optional(),
});

export type StepRequest = z.infer<typeof StepRequest>;
export type AccessRequest = z.infer<typeof AccessRequest>;
export type Health = z.infer<typeof Health>;
