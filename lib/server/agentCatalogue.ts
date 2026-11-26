// specs/15 §3.6 (D-079): what each agent is told and can do, read from the code the agents run with.
// Server-only: the page passes this plain data to the client, so there is no second copy to drift.
import "server-only";
import { z } from "zod";
import { AGENTS } from "@/lib/agents";
import { AGENT_PROMPTS, PREAMBLE } from "@/lib/agents/prompts";
import { MODEL_TIER } from "@/lib/engines/budget";
import { TOOLS } from "@/lib/tools/registry";
import type { AgentId } from "@/lib/schemas";

export type CatalogueTool = { name: string; description: string; args: { name: string; required: boolean }[] };
export type CatalogueField = { name: string; detail: string };
export type CatalogueAgent = {
  id: AgentId; tier: "strong" | "fast"; toolCap: number; maxTokens: number;
  prompt: string; tools: CatalogueTool[]; output: CatalogueField[];
};
export type AgentCatalogue = { sharedRules: string; agents: Record<AgentId, CatalogueAgent> };

type Schema = { type?: string | string[]; properties?: Record<string, Schema>; items?: Schema; enum?: unknown[]; anyOf?: Schema[] };

/** One-line type description of a JSON Schema node ("list of {spanId, speechAct, …}", "one of: uphold, flag, reject"). */
function describe(s: Schema | undefined, depth = 0): string {
  if (!s) return "any";
  if (s.anyOf) return s.anyOf.map((x) => describe(x, depth)).filter((x) => x !== "null").join(" or ") + (s.anyOf.some((x) => x.type === "null") ? " (or null)" : "");
  if (s.enum) return `one of: ${s.enum.join(", ")}`;
  const type = Array.isArray(s.type) ? s.type.filter((t) => t !== "null").join(" or ") : s.type;
  if (type === "array") return `list of ${describe(s.items, depth)}`;
  if (type === "object" && s.properties) return depth > 0 ? `{${Object.keys(s.properties).join(", ")}}` : "object";
  return type ?? "any";
}

function outputFields(def: (typeof AGENTS)[AgentId]): CatalogueField[] {
  const schema = z.toJSONSchema(def.output, { io: "input", unrepresentable: "any" }) as Schema;
  return Object.entries(schema.properties ?? {}).map(([name, s]) => ({ name, detail: describe(s, 1) }));
}

function tool(name: string): CatalogueTool {
  const t = TOOLS[name]!;
  const js = z.toJSONSchema(t.args) as { properties?: Record<string, unknown>; required?: string[] };
  return { name, description: t.description, args: Object.keys(js.properties ?? {}).map((a) => ({ name: a, required: (js.required ?? []).includes(a) })) };
}

export function agentCatalogue(): AgentCatalogue {
  const agents = Object.fromEntries(Object.values(AGENTS).map((def) => [def.id, {
    id: def.id, tier: MODEL_TIER[def.id], toolCap: def.toolCap, maxTokens: def.maxTokens,
    prompt: AGENT_PROMPTS[def.id], tools: def.tools.map(tool), output: outputFields(def),
  } satisfies CatalogueAgent])) as Record<AgentId, CatalogueAgent>;
  return { sharedRules: PREAMBLE, agents };
}
