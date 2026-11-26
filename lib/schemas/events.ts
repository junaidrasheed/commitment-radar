// specs/11 §8 — run events (NDJSON lines).
import { z } from "zod";
import { AgentId, EngineStepId, RunMode, ToolMode, Workflow } from "./enums";
import { AppError } from "./errors";
import { ExtractionPlan } from "./agents";
import { CandidateId, CommitmentId, EpochMs, RelMs, RunId, SourceId, Text200, Text600, WorkspaceId } from "./primitives";

const StepActor = z.union([AgentId, EngineStepId]);
export const SubjectId = z.union([SourceId, CommitmentId, CandidateId, WorkspaceId]);

const base = { runId: RunId, stepId: z.string(), t: RelMs, seq: z.number().int().nonnegative() };
const ev = <T extends string, S extends z.ZodRawShape>(type: T, shape: S) =>
  z.strictObject({ type: z.literal(type), ...base, ...shape });

export const RunEvent = z.discriminatedUnion("type", [
  ev("run_header", {
    workflow: Workflow, mode: RunMode, subjectId: SubjectId, model: z.string().nullable(), toolMode: ToolMode.nullable(),
    commit: z.string(), promptVersion: z.string(), recordedAt: EpochMs.optional(), liveRunId: RunId.optional(),
  }),
  ev("step_started", { agent: StepActor, attempt: z.number().int().min(1) }),
  ev("plan", { plan: ExtractionPlan, defaulted: z.boolean(), droppedEntries: z.array(z.string()) }),
  ev("llm_call", {
    callIndex: z.number().int().nonnegative(), inputTokens: z.number().int().nullable(), outputTokens: z.number().int().nullable(),
    costUsd: z.number().nullable(), ms: z.number().int().nonnegative(),
  }),
  ev("tool_called", { callId: z.string(), tool: z.string(), argsSummary: Text200 }),
  ev("tool_result", { callId: z.string(), ok: z.boolean(), resultSummary: Text200, errorCode: z.string().optional() }),
  ev("validation_failed", { issues: Text600, willRetry: z.boolean() }),
  ev("dropped", { itemRef: z.string(), reason: Text200 }),
  ev("note", { message: Text200 }),
  ev("handoff", {
    from: StepActor, to: z.union([StepActor, z.literal("review_queue"), z.literal("manager")]), count: z.number().int().nonnegative(), summary: Text200,
  }),
  ev("output", { output: z.unknown() }), // validated against the step's own schema by the consumer
  ev("step_failed", { error: AppError }),
  ev("step_completed", { llmCalls: z.number().int().nonnegative(), toolCalls: z.number().int().nonnegative(), ms: z.number().int().nonnegative() }),
  ev("run_completed", { llmCalls: z.number().int(), toolCalls: z.number().int(), estimatedCostUsd: z.number().nullable(), error: AppError.optional() }),
  ev("run_failed", { llmCalls: z.number().int(), toolCalls: z.number().int(), estimatedCostUsd: z.number().nullable(), error: AppError.optional() }),
]);
export type RunEvent = z.infer<typeof RunEvent>;
export type EventType = RunEvent["type"];
