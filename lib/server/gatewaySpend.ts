// specs/12 §4 GET /api/budget (D-089): what the gateway has charged the live key, and its cap.
// Never calls a model; never returns or logs the key or the gateway URL.
import "server-only";
import { liveEnv } from "@/lib/agents/llm";

export type Budget = { available: false } | { available: true; spent: number; cap: number | null };

const TTL_MS = 60_000;
let cached: { at: number; value: Budget } | null = null;

const isLocal = (host: string) => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(host) || host.endsWith(".localhost");

/** Reads the gateway's key info (LiteLLM `/key/info`), trying the base URL with and without a trailing /v1. */
export async function fetchBudget(
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<Budget> {
  const live = liveEnv(env);
  if (!live) return { available: false };
  let host: string;
  try { host = new URL(live.baseURL).hostname; } catch { return { available: false }; }
  if (isLocal(host)) return { available: false };
  const base = live.baseURL.replace(/\/+$/, "");
  for (const root of [...new Set([base.replace(/\/v1$/, ""), base])]) {
    try {
      const res = await fetchImpl(`${root}/key/info`, { headers: { Authorization: `Bearer ${live.apiKey}` }, signal: AbortSignal.timeout(5000) });
      if (!res.ok) continue;
      const info = ((await res.json()) as { info?: { spend?: unknown; max_budget?: unknown } }).info;
      if (!info || typeof info.spend !== "number" || !Number.isFinite(info.spend)) continue;
      const cap = typeof info.max_budget === "number" && Number.isFinite(info.max_budget) ? info.max_budget : null;
      return { available: true, spent: info.spend, cap };
    } catch { /* try the next root */ }
  }
  return { available: false };
}

/** fetchBudget with a 60 s in-memory cache, so page loads don't each hit the gateway. */
export async function budget(now = Date.now()): Promise<Budget> {
  if (cached && now - cached.at < TTL_MS) return cached.value;
  const value = await fetchBudget();
  cached = { at: now, value };
  return value;
}
