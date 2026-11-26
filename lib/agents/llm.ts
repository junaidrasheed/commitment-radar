// specs/12 §8 — the only module that talks to the model gateway. Server-only; secrets never leave it.
import "server-only";
import OpenAI from "openai";
import type { ErrorCode } from "@/lib/schemas";

export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[] }
  | { role: "tool"; tool_call_id: string; content: string };

export type ToolSpec = { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } };

export type LlmRequest = { messages: ChatMessage[]; tools?: ToolSpec[]; maxTokens: number; temperature?: number; signal?: AbortSignal };
export type LlmResponse = {
  content: string | null;
  toolCalls: { id: string; name: string; arguments: string }[];
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
};

/** Gateway errors mapped to app codes. `toolsUnsupported` / `temperatureRejected` let the runtime adapt instead of failing. */
export class LlmError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly flags: { toolsUnsupported?: boolean; temperatureRejected?: boolean; transient?: boolean } = {},
  ) {
    super(message);
  }
}

export interface LlmClient {
  readonly model: string;
  complete(req: LlmRequest): Promise<LlmResponse>;
}

export type LiveEnv = { baseURL: string; apiKey: string; model: string };

/** The live env vars, or null when live runs are disabled (LIVE_DISABLED). Values are never logged or returned. */
export function liveEnv(env: Record<string, string | undefined> = process.env): LiveEnv | null {
  const baseURL = env.LITELLM_BASE_URL;
  const key = env.LITELLM_API_KEY;
  const model = env.LITELLM_MODEL;
  if (!baseURL || !key || !model) return null;
  return { baseURL, apiKey: key, model };
}

export function mapGatewayError(e: unknown): LlmError {
  if (e instanceof LlmError) return e;
  if (e instanceof OpenAI.APIUserAbortError) return new LlmError("STEP_TIMEOUT", "The step was aborted");
  if (e instanceof OpenAI.APIConnectionError) return new LlmError("LLM_UNAVAILABLE", "The model gateway did not respond", { transient: true });
  if (e instanceof OpenAI.APIError) {
    const msg = String(e.message ?? "").toLowerCase();
    if (/budget|spend|exceeded your current quota|insufficient_quota|credit/.test(msg)) return new LlmError("LLM_BUDGET", "Model budget reached");
    if (e.status === 401 || e.status === 403) return new LlmError("LLM_AUTH", "The model key was rejected");
    if (e.status === 429) return new LlmError("LLM_RATE_LIMIT", "The model gateway is rate limiting", { transient: true });
    if (e.status === 400 && /\btools?\b|function|tool_choice/.test(msg)) return new LlmError("LLM_UNAVAILABLE", "Tool calling not supported", { toolsUnsupported: true });
    if (e.status === 400 && /temperature/.test(msg)) return new LlmError("LLM_UNAVAILABLE", "Temperature not supported", { temperatureRejected: true });
    if (e.status === 404 || (e.status === 400 && /model/.test(msg))) return new LlmError("LLM_UNAVAILABLE", "The model is not enabled on the gateway");
    if ((e.status ?? 0) >= 500) return new LlmError("LLM_UNAVAILABLE", "The model gateway returned an error", { transient: true });
    return new LlmError("LLM_UNAVAILABLE", "The model gateway rejected the request");
  }
  return new LlmError("LLM_UNAVAILABLE", "The model call failed", { transient: true });
}

export function createLiveClient(env: LiveEnv): LlmClient {
  const client = new OpenAI({ baseURL: env.baseURL, apiKey: env.apiKey, timeout: 60_000, maxRetries: 0 });
  return {
    model: env.model,
    async complete(req) {
      try {
        const { data, response } = await client.chat.completions
          .create(
            {
              model: env.model, messages: req.messages, max_tokens: req.maxTokens,
              ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
              ...(req.tools?.length ? { tools: req.tools } : {}),
            },
            { signal: req.signal },
          )
          .withResponse();
        const msg = data.choices[0]?.message;
        const cost = Number(response.headers.get("x-litellm-response-cost"));
        return {
          content: msg?.content ?? null,
          toolCalls: (msg?.tool_calls ?? []).flatMap((t) => (t.type === "function" ? [{ id: t.id, name: t.function.name, arguments: t.function.arguments }] : [])),
          inputTokens: data.usage?.prompt_tokens ?? null,
          outputTokens: data.usage?.completion_tokens ?? null,
          costUsd: Number.isFinite(cost) && cost > 0 ? cost : null,
        };
      } catch (e) {
        throw mapGatewayError(e);
      }
    },
  };
}
