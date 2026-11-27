// specs/12 §8 — the only module that talks to the model gateway. Server-only; secrets never leave it.
import "server-only";
import OpenAI from "openai";
import { MODEL_TIER, type ModelTier } from "@/lib/engines/budget";
import type { AgentId, ErrorCode } from "@/lib/schemas";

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

/** `model` is the strong tier; `fastModel` the fast tier (LITELLM_MODEL_FAST, falling back to `model`). */
export type LiveEnv = { baseURL: string; apiKey: string; model: string; fastModel: string };

/** The live env vars, or null when live runs are disabled (LIVE_DISABLED). Values are never logged or returned. */
export function liveEnv(env: Record<string, string | undefined> = process.env): LiveEnv | null {
  const baseURL = env.LITELLM_BASE_URL;
  const key = env.LITELLM_API_KEY;
  const model = env.LITELLM_MODEL;
  if (!baseURL || !key || !model) return null;
  return { baseURL, apiKey: key, model, fastModel: env.LITELLM_MODEL_FAST || model };
}

export const modelForTier = (env: LiveEnv, tier: ModelTier) => (tier === "fast" ? env.fastModel : env.model);
/** Display label for health and run headers: "strong + fast", or one name when both tiers use the same model. */
export const modelMix = (env: LiveEnv) => (env.fastModel === env.model ? env.model : `${env.model} + ${env.fastModel}`);

/** A client per agent: picks the agent's tier model (specs/10 §4). */
export type LlmFor = (agent: AgentId) => LlmClient;
export function liveClients(env: LiveEnv): LlmFor {
  const clients = new Map<string, LlmClient>();
  return (agent) => {
    const model = modelForTier(env, MODEL_TIER[agent]);
    let c = clients.get(model);
    if (!c) clients.set(model, (c = createLiveClient(env, model)));
    return c;
  };
}

/** Models that rejected `temperature` in this server instance; it is not sent to them again (specs/12 §8). */
const noTemperature = new Set<string>();

/** 401/403 messages that mean "this key cannot use that model" or "no such model" (LiteLLM wording varies by version). */
const MODEL_REFUSED = /not allowed to access model|can only access models|invalid model|model[^.]*not (found|exist|supported|available)|model_not_found|unknown model|no (deployment|model) (found|available)/;

export function mapGatewayError(e: unknown): LlmError {
  if (e instanceof LlmError) return e;
  if (e instanceof OpenAI.APIUserAbortError) return new LlmError("STEP_TIMEOUT", "The step was aborted");
  if (e instanceof OpenAI.APIConnectionError) return new LlmError("LLM_UNAVAILABLE", "The model gateway did not respond", { transient: true });
  if (e instanceof OpenAI.APIError) {
    const msg = String(e.message ?? "").toLowerCase();
    if (/budget|spend|exceeded your current quota|insufficient_quota|credit/.test(msg)) return new LlmError("LLM_BUDGET", "Model budget reached");
    // D-083: LiteLLM answers a model the key cannot use with 401; that is a wrong model name, not a bad key.
    if ((e.status === 401 || e.status === 403) && MODEL_REFUSED.test(msg)) return new LlmError("LLM_MODEL", "The gateway does not offer the configured model");
    if (e.status === 401 || e.status === 403) return new LlmError("LLM_AUTH", "The model key was rejected");
    if (e.status === 429) return new LlmError("LLM_RATE_LIMIT", "The model gateway is rate limiting", { transient: true });
    if (e.status === 400 && /\btools?\b|function|tool_choice/.test(msg)) return new LlmError("LLM_UNAVAILABLE", "Tool calling not supported", { toolsUnsupported: true });
    if (e.status === 400 && /temperature/.test(msg)) return new LlmError("LLM_UNAVAILABLE", "Temperature not supported", { temperatureRejected: true });
    if (e.status === 404 || (e.status === 400 && /model/.test(msg))) return new LlmError("LLM_MODEL", "The gateway does not offer the configured model");
    if ((e.status ?? 0) >= 500) return new LlmError("LLM_UNAVAILABLE", "The model gateway returned an error", { transient: true });
    return new LlmError("LLM_UNAVAILABLE", "The model gateway rejected the request");
  }
  return new LlmError("LLM_UNAVAILABLE", "The model call failed", { transient: true });
}

export function createLiveClient(env: LiveEnv, model: string = env.model): LlmClient {
  const client = new OpenAI({ baseURL: env.baseURL, apiKey: env.apiKey, timeout: 60_000, maxRetries: 0 });
  return {
    model,
    async complete(req) {
      try {
        const { data, response } = await client.chat.completions
          .create(
            {
              model, messages: req.messages, max_tokens: req.maxTokens,
              ...(req.temperature !== undefined && !noTemperature.has(model) ? { temperature: req.temperature } : {}),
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
        const err = mapGatewayError(e);
        if (err.flags.temperatureRejected) noTemperature.add(model);
        throw err;
      }
    },
  };
}
