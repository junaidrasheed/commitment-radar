// specs/10 §4, specs/12 §8, D-062 — model tiers, the mix label and temperature handling, against a local fake gateway.
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLiveClient, liveClients, liveEnv, LlmError, modelMix } from "@/lib/agents/llm";
import { MODEL_TIER } from "@/lib/engines/budget";
import { AgentId } from "@/lib/schemas";

const base = { LITELLM_BASE_URL: "http://localhost:1/v1", LITELLM_API_KEY: "test-key", LITELLM_MODEL: "strong-model" };

describe("model tiers", () => {
  it("every agent has a tier; judgement agents are strong", () => {
    for (const a of AgentId.options) expect(MODEL_TIER[a]).toMatch(/^(strong|fast)$/);
    expect(AgentId.options.filter((a) => MODEL_TIER[a] === "strong")).toEqual(["classification", "challenger", "verification"]);
  });
  it("the fast tier falls back to the strong model; the label shows the mix", () => {
    const one = liveEnv(base)!;
    expect(one.fastModel).toBe("strong-model");
    expect(modelMix(one)).toBe("strong-model");
    const two = liveEnv({ ...base, LITELLM_MODEL_FAST: "fast-model" })!;
    expect(modelMix(two)).toBe("strong-model + fast-model");
    const pick = liveClients(two);
    expect(pick("classification").model).toBe("strong-model");
    expect(pick("discovery").model).toBe("fast-model");
    expect(pick("discovery")).toBe(pick("ownership")); // one client per model
  });
});

describe("temperature (specs/12 §8)", () => {
  const bodies: Record<string, unknown>[] = [];
  let server: Server;
  let url = "";
  beforeAll(async () => {
    server = createServer((req, res) => {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        const body = JSON.parse(raw) as Record<string, unknown>;
        bodies.push(body);
        res.setHeader("content-type", "application/json");
        if ("temperature" in body) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: { message: "temperature: only the default value is supported for this model", type: "invalid_request_error" } }));
          return;
        }
        res.end(JSON.stringify({
          id: "x", object: "chat.completion", created: 0, model: body.model,
          choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "OK" } }],
          usage: { prompt_tokens: 3, completion_tokens: 1, total_tokens: 4 },
        }));
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  it("is dropped for a model once that model rejects it", async () => {
    const env = liveEnv({ ...base, LITELLM_BASE_URL: url, LITELLM_MODEL: "rejects-temperature" })!;
    const c = createLiveClient(env);
    const req = { messages: [{ role: "user" as const, content: "hi" }], maxTokens: 10, temperature: 0 };
    const err = await c.complete(req).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(LlmError);
    expect((err as LlmError).flags.temperatureRejected).toBe(true);
    // A fresh client for the same model (the next step) no longer sends it.
    const res = await createLiveClient(env).complete(req);
    expect(res.content).toBe("OK");
    expect(bodies.map((b) => "temperature" in b)).toEqual([true, false]);
    expect(bodies[1]).toMatchObject({ model: "rejects-temperature", max_tokens: 10 });
  });
});

describe("output schema in the system prompt (specs/14 §1.6, D-063)", () => {
  it("every agent's schema is generated, names its keys and stays compact", async () => {
    const { AGENTS } = await import("@/lib/agents");
    const { outputSchemaFor } = await import("@/lib/agents/runtime");
    for (const a of AgentId.options) {
      const t = outputSchemaFor(AGENTS[a]);
      expect(t).toMatch(/^Your final output must be one JSON object/);
      expect(t).not.toContain("<generated output schema>");
      expect(t.length, a).toBeLessThan(9000);
    }
    expect(outputSchemaFor(AGENTS.discovery)).toContain('"speakerLabel"');
    expect(outputSchemaFor(AGENTS.discovery)).toContain('"schedule_change"');
  });
});
