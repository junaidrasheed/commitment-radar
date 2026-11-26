// In-process transport: the same step handler as POST /api/step, without HTTP (eval script, tests; specs/16 §3).
import "server-only";
import type { LlmClient, LlmFor } from "@/lib/agents/llm";
import type { RunEvent, ToolMode } from "@/lib/schemas";
import { TransportError, type Transport } from "@/lib/state/runner";
import { prepareStep, runStep } from "./steps";

export function inProcessTransport(llm: LlmClient | LlmFor, opts: { toolMode?: ToolMode | "auto"; env?: Record<string, string | undefined>; sleep?: (ms: number) => Promise<void> } = {}): Transport {
  return async function* (req, signal) {
    const p = prepareStep(req, opts.env ?? process.env);
    if (!p.ok) throw new TransportError(p.error);
    const events: RunEvent[] = [];
    await runStep(p.prepared, { llm, toolMode: opts.toolMode ?? "auto", signal, sleep: opts.sleep }, (e) => events.push(e));
    yield* events;
  };
}
