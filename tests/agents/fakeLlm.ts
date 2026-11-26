import type { ChatMessage, LlmClient, LlmError, LlmRequest, LlmResponse } from "@/lib/agents/llm";
import type { EmitBody } from "@/lib/agents/runtime";
import { data } from "@/lib/server/data";
import type { ToolContext } from "@/lib/tools/types";

export type Scripted = LlmResponse | LlmError | ((req: LlmRequest) => LlmResponse);

/** Fake model: returns scripted responses in order and records every request. */
export function fakeLlm(script: Scripted[]): LlmClient & { requests: LlmRequest[] } {
  const requests: LlmRequest[] = [];
  let i = 0;
  return {
    model: "fake-model",
    requests,
    async complete(req) {
      requests.push({ ...req, messages: [...req.messages] as ChatMessage[] });
      const next = script[i++];
      if (next === undefined) throw new Error("fake LLM script exhausted");
      if (next instanceof Error) throw next;
      return typeof next === "function" ? next(req) : next;
    },
  };
}

const base = { inputTokens: 10, outputTokens: 5, costUsd: null };
export const text = (obj: unknown): LlmResponse => ({ ...base, content: typeof obj === "string" ? obj : JSON.stringify(obj), toolCalls: [] });
export const toolCall = (name: string, args: unknown, id = `tc_${name}`): LlmResponse => ({ ...base, content: null, toolCalls: [{ id, name, arguments: JSON.stringify(args) }] });

export function ctxFor(sourceId: string | null, projectId: string, clockNow = "2026-11-25T18:00:00+05:00"): ToolContext {
  const d = data();
  return { data: d, sourceId, projectId, clockNow, commitments: d.seedCommitments };
}

export function collector() {
  const events: EmitBody[] = [];
  return { events, emit: (e: EmitBody) => events.push(e), types: () => events.map((e) => e.type) };
}
