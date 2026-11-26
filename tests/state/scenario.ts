// A scripted "model" that answers per agent, for in-process workflow tests (no network, no budget).
import type { LlmClient, LlmRequest, LlmResponse } from "@/lib/agents/llm";
import { AGENT_PROMPTS } from "@/lib/agents/prompts";
import type { AgentId } from "@/lib/schemas";

export type Turn = { req: LlmRequest; turn: number; user: string };
export type Handlers = Partial<Record<AgentId, (t: Turn) => LlmResponse>>;

const base = { inputTokens: 100, outputTokens: 50, costUsd: 0.001 };
export const final = (obj: unknown): LlmResponse => ({ ...base, content: JSON.stringify(obj), toolCalls: [] });
export const tools = (...calls: [string, unknown][]): LlmResponse => ({
  ...base, content: null, toolCalls: calls.map(([name, args], i) => ({ id: `t${i}_${name}`, name, arguments: JSON.stringify(args) })),
});

export function agentLlm(handlers: Handlers): LlmClient & { calls: AgentId[] } {
  const calls: AgentId[] = [];
  return {
    model: "scripted",
    calls,
    async complete(req) {
      const system = String(req.messages[0]?.content ?? "");
      const id = (Object.keys(AGENT_PROMPTS) as AgentId[]).find((a) => system.includes(AGENT_PROMPTS[a]));
      if (!id) throw new Error("unknown agent prompt");
      calls.push(id);
      const h = handlers[id];
      if (!h) throw new Error(`no scripted answer for ${id}`);
      const turn = req.messages.filter((m) => m.role === "assistant").length;
      return h({ req, turn, user: String(req.messages[1]?.content ?? "") });
    },
  };
}

/** Candidate IDs that appear in the Challenger's input. */
export const candidateIdsIn = (user: string) => [...new Set(user.match(/CD-[0-9a-z]{8}-\d{2}/g) ?? [])];
