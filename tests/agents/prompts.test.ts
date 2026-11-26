import { describe, expect, it } from "vitest";
import { AgentId } from "@/lib/schemas";
import * as P from "@/lib/agents/prompts";
import { readPromptSpec } from "@/scripts/prompt-spec";

const spec = readPromptSpec();

describe("prompts match specs/14 word for word", () => {
  it("version", () => expect(P.PROMPT_VERSION).toBe(spec.version));
  it.each(Object.keys(spec.shared) as (keyof typeof spec.shared)[])("shared %s", (k) => expect(P[k]).toBe(spec.shared[k]));
  it.each(AgentId.options)("agent %s", (id) => {
    expect(spec.agents[id], `specs/14 has no prompt for ${id}`).toBeTruthy();
    expect(P.AGENT_PROMPTS[id]).toBe(spec.agents[id]);
  });
  it("templates substitute their placeholders", () => {
    expect(P.jsonProtocol("get_segments(sourceId)")).toContain("get_segments(sourceId)");
    expect(P.jsonProtocol("x")).not.toContain("<generated list");
    expect(P.repairMessage("bad quote")).toBe(P.REPAIR_TEMPLATE.replace("<issues>", "bad quote"));
    expect(P.repairMessage("x".repeat(900)).length).toBeLessThan(700);
  });
  it("prompts that must show the span ID format do", () => {
    expect(P.AGENT_PROMPTS.discovery).toContain("SP-001");
    expect(P.AGENT_PROMPTS.discovery).toContain("suspected injection");
    expect(P.AGENT_PROMPTS.classification).toContain("suspected injection");
  });
});
