// specs/10 §2 — tool registry: argument validation, 12 KB truncation, ledger entries.
import "server-only";
import { z } from "zod";
import { peopleDateTools } from "./people-dates";
import { recordTools } from "./records";
import { sourceTools } from "./source";
import type { Tool, ToolContext, ToolResult } from "./types";

export const TOOLS: Record<string, Tool> = Object.fromEntries([...sourceTools, ...peopleDateTools, ...recordTools].map((t) => [t.name, t]));

export const MAX_RESULT_BYTES = 12 * 1024;

export type LedgerEntry = { callId: string; tool: string; args: unknown; result: ToolResult };

/** Run a tool by name with raw (model-supplied) args; never throws. */
export function runTool(name: string, rawArgs: unknown, ctx: ToolContext, allowed: string[]): ToolResult {
  const tool = TOOLS[name];
  if (!tool || !allowed.includes(name)) return { ok: false, error: { code: "BAD_ARGS", message: `Unknown tool ${name}` } };
  const parsed = tool.args.safeParse(rawArgs);
  if (!parsed.success) return { ok: false, error: { code: "BAD_ARGS", message: z.prettifyError(parsed.error).slice(0, 300) } };
  try {
    return tool.run(parsed.data as never, ctx);
  } catch {
    return { ok: false, error: { code: "BAD_ARGS", message: "The tool could not process these arguments" } };
  }
}

/** Serialise a result for the model, truncated to 12 KB with a note. */
export function serialiseResult(callId: string, result: ToolResult): string {
  const body = JSON.stringify({ callId, ...(result.ok ? { result: result.result } : { error: result.error }) });
  if (body.length <= MAX_RESULT_BYTES) return body;
  return body.slice(0, MAX_RESULT_BYTES - 80) + `… [truncated to 12 KB; narrow the request]`;
}

/** JSON schema of each tool's arguments (native tool calling) and a one-line list (JSON protocol). */
export function toolSpecs(names: string[]) {
  return names.map((n) => {
    const t = TOOLS[n]!;
    return { type: "function" as const, function: { name: t.name, description: t.description, parameters: z.toJSONSchema(t.args) as Record<string, unknown> } };
  });
}
export function toolList(names: string[]): string {
  return names.map((n) => {
    const t = TOOLS[n]!;
    const shape = Object.keys((t.args as z.ZodObject).shape ?? {}).join(", ");
    return `${t.name}(${shape}) — ${t.description}`;
  }).join("\n");
}
