// specs/10 §2 — tool contract. Tools are read-only and deterministic.
import "server-only";
import type { z } from "zod";
import type { Commitment, CommitmentSummary } from "@/lib/schemas";
import type { BundledData } from "@/lib/server/data";

export type ToolErrorCode = "BAD_ARGS" | "NOT_FOUND" | "OUT_OF_SCOPE";
export type ToolResult = { ok: true; result: unknown } | { ok: false; error: { code: ToolErrorCode; message: string } };

/** What a tool may see: bundled data plus the commitments sent in the step input (specs/12 §2). */
export type ToolContext = {
  data: BundledData;
  sourceId: string | null; // the source being processed (WF-1)
  projectId: string;
  clockNow: string; // demo clock; artifact events after it are hidden
  commitments: Commitment[]; // seed + full commitments from the step input (effective view for this request)
  summaries?: CommitmentSummary[]; // project commitment summaries from the step input; override seed rows with the same ID
};

export type ToolDef<A extends z.ZodType> = {
  name: string;
  description: string;
  args: A;
  run: (args: z.infer<A>, ctx: ToolContext) => ToolResult;
};
/** Type-erased tool (args are validated by the registry before `run`). */
export type Tool = { name: string; description: string; args: z.ZodType; run: (args: never, ctx: ToolContext) => ToolResult };
export const defineTool = <A extends z.ZodType>(t: ToolDef<A>): Tool => t as unknown as Tool;

export const ok = (result: unknown): ToolResult => ({ ok: true, result });
export const fail = (code: ToolErrorCode, message: string): ToolResult => ({ ok: false, error: { code, message } });
