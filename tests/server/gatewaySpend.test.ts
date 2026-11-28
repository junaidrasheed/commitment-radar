import { describe, expect, it, vi } from "vitest";
import { fetchBudget } from "@/lib/server/gatewaySpend";

// specs/12 §4 GET /api/budget (D-089).
const env = { LITELLM_BASE_URL: "https://gateway.example/v1", LITELLM_API_KEY: "test-key", LITELLM_MODEL: "m" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("gateway budget", () => {
  it("returns spent and cap from key info, trying the root before /v1", async () => {
    const f = vi.fn(async () => json({ info: { spend: 1.06, max_budget: 25 } }));
    expect(await fetchBudget(env, f as unknown as typeof fetch)).toEqual({ available: true, spent: 1.06, cap: 25 });
    expect(String((f.mock.calls[0] as unknown[])[0])).toBe("https://gateway.example/key/info");
  });
  it("falls back to /v1 and reports a missing cap as null", async () => {
    const f = vi.fn(async (url: string) => (url.includes("/v1/") ? json({ info: { spend: 2 } }) : json({}, 404)));
    expect(await fetchBudget(env, f as unknown as typeof fetch)).toEqual({ available: true, spent: 2, cap: null });
  });
  it("is unavailable without live config, on a local gateway, or when the gateway refuses", async () => {
    const f = vi.fn(async () => json({}, 401));
    expect(await fetchBudget({}, f as unknown as typeof fetch)).toEqual({ available: false });
    expect(await fetchBudget({ ...env, LITELLM_BASE_URL: "http://localhost:11434/v1" }, f as unknown as typeof fetch)).toEqual({ available: false });
    expect(await fetchBudget(env, f as unknown as typeof fetch)).toEqual({ available: false });
    expect(await fetchBudget(env, (async () => { throw new Error("down"); }) as unknown as typeof fetch)).toEqual({ available: false });
  });
  it("never puts the key or the URL in the result", async () => {
    const f = vi.fn(async () => json({ info: { spend: 1, max_budget: 25, key_alias: "x", token: "test-key" } }));
    const text = JSON.stringify(await fetchBudget(env, f as unknown as typeof fetch));
    expect(text).not.toMatch(/test-key|gateway\.example/);
  });
});
