import { describe, expect, it } from "vitest";
import { AGENTS } from "@/lib/agents";
import { AGENT_PROMPTS, PREAMBLE } from "@/lib/agents/prompts";
import { agentCatalogue } from "@/lib/server/agentCatalogue";

// specs/15 §3.6 (D-079): the agent details on the Agents page come from the code the agents run with.
describe("agent catalogue", () => {
  const cat = agentCatalogue();
  it("covers every agent with its own prompt, tools and limits", () => {
    expect(Object.keys(cat.agents).sort()).toEqual(Object.keys(AGENTS).sort());
    for (const a of Object.values(cat.agents)) {
      expect(a.prompt).toBe(AGENT_PROMPTS[a.id]);
      expect(a.tools.map((t) => t.name)).toEqual(AGENTS[a.id].tools);
      expect(a.toolCap).toBe(AGENTS[a.id].toolCap);
      expect(a.output.length).toBeGreaterThan(0);
    }
    expect(cat.sharedRules).toBe(PREAMBLE);
  });
  it("describes tools and output fields in plain terms", () => {
    const auditor = cat.agents.verification;
    expect(auditor.tier).toBe("strong");
    expect(auditor.tools.find((t) => t.name === "get_ticket")).toMatchObject({ args: [{ name: "artifactId", required: true }] });
    expect(auditor.output.find((f) => f.name === "verdict")?.detail).toBe("one of: verified, not_verified, conflicting, needs_human_review");
    expect(cat.agents.classification.tools).toEqual([]);
  });
  it("never includes model names or environment values", () => {
    const text = JSON.stringify(cat);
    expect(text).not.toMatch(/LITELLM|sonnet|haiku|claude-/i);
  });
});
