import OpenAI from "openai";
import { describe, expect, it } from "vitest";
import { mapGatewayError } from "@/lib/agents/llm";
import { TERMINAL_CODES } from "@/lib/state/graphs";

const gw = (status: number, message: string) => mapGatewayError(OpenAI.APIError.generate(status, { error: { message } }, undefined, new Headers()));

// specs/12 §6 (D-083): a wrong model name is LLM_MODEL, never a "bad key".
describe("gateway error mapping", () => {
  it("a 401 saying the key cannot use the model is LLM_MODEL", () => {
    expect(gw(401, "Authentication Error - key not allowed to access model. This key can only access models=['claude-sonnet-5-5', 'claude-haiku']. Tried to access claude-haiku-5-5").code).toBe("LLM_MODEL");
    expect(gw(403, "Invalid model name passed in model=claude-haiku-5-5").code).toBe("LLM_MODEL");
  });
  it("404 and a 400 naming the model are LLM_MODEL, and it is terminal", () => {
    expect(gw(404, "The model `claude-x` does not exist").code).toBe("LLM_MODEL");
    expect(gw(400, "Invalid model name passed in model=claude-x").code).toBe("LLM_MODEL");
    expect(TERMINAL_CODES.has("LLM_MODEL")).toBe(true);
  });
  it("a plain 401 stays LLM_AUTH and a spend cap stays LLM_BUDGET", () => {
    expect(gw(401, "Authentication Error, Invalid proxy server token passed.").code).toBe("LLM_AUTH");
    expect(gw(400, "Budget has been exceeded! Current cost: 25.01, Max budget: 25.0").code).toBe("LLM_BUDGET");
  });
});
