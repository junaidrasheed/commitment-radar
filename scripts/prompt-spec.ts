// Parses the quoted prompt text out of specs/14-prompts.md (shared by scripts/gen-prompts.ts and the sync test).
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const SHARED_SECTIONS = {
  PREAMBLE: "1.1",
  UNTRUSTED_DATA_LINE: "1.2",
  JSON_PROTOCOL_TEMPLATE: "1.3",
  BUDGET_MESSAGE: "1.4",
  REPAIR_TEMPLATE: "1.5",
  OUTPUT_SCHEMA_TEMPLATE: "1.6",
  REPEAT_CALL_TEMPLATE: "1.7",
  LAST_CHANCE_MESSAGE: "1.8",
} as const;

export type PromptSpec = { version: string; shared: Record<keyof typeof SHARED_SECTIONS, string>; agents: Record<string, string> };

export function readPromptSpec(root = process.cwd()): PromptSpec {
  const md = readFileSync(join(root, "specs/14-prompts.md"), "utf8");
  const version = md.match(/Prompt version: `(p\d+)`/)?.[1];
  if (!version) throw new Error("specs/14: prompt version not found");
  const sections = new Map<string, string>();
  for (const part of md.split(/^### /m).slice(1)) {
    const [head, ...lines] = part.split("\n");
    const quoted: string[] = [];
    let started = false;
    for (const l of lines) {
      if (l.startsWith(">")) {
        started = true;
        quoted.push(l.replace(/^> ?/, ""));
      } else if (started) break;
    }
    sections.set(head!, quoted.join("\n"));
  }
  const find = (num: string) => {
    for (const [h, t] of sections) if (h.startsWith(`${num} `)) return t;
    throw new Error(`specs/14: section ${num} not found`);
  };
  const shared = Object.fromEntries(Object.entries(SHARED_SECTIONS).map(([k, num]) => [k, find(num)])) as PromptSpec["shared"];
  const agents: Record<string, string> = {};
  for (const [h, t] of sections) {
    const m = h.match(/^2\.\d+ .*\(`(\w+)`\)/);
    if (m) agents[m[1]!] = t;
  }
  return { version, shared, agents };
}
