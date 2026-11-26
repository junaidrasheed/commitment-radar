// npm run prompts — regenerates lib/agents/prompts/** verbatim from specs/14-prompts.md.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readPromptSpec } from "./prompt-spec";

const OUT = join(process.cwd(), "lib/agents/prompts");
const HEADER = '// GENERATED VERBATIM FROM specs/14-prompts.md — edit the spec first, then `npm run prompts` (tests/agents/prompts.test.ts checks they match).\nimport "server-only";\n\n';
const lit = (s: string) => JSON.stringify(s);

const spec = readPromptSpec();
mkdirSync(OUT, { recursive: true });

let shared = `${HEADER}export const PROMPT_VERSION = ${lit(spec.version)};\n\n`;
for (const [k, v] of Object.entries(spec.shared)) shared += `export const ${k} = ${lit(v)};\n\n`;
shared += `/** §1.3 with the generated tool list. */
export const jsonProtocol = (toolList: string) => JSON_PROTOCOL_TEMPLATE.replace("<generated list with argument schemas>", toolList);
/** §1.5 with the validation issues (≤ 600 chars). */
export const repairMessage = (issues: string) => REPAIR_TEMPLATE.replace("<issues>", issues.slice(0, 600));
/** §1.6 with the agent's generated output JSON Schema. */
export const outputSchemaLine = (schema: string) => OUTPUT_SCHEMA_TEMPLATE.replace("<generated output schema>", schema);
/** §1.7 naming the earlier call. */
export const repeatCallReply = (callId: string) => REPEAT_CALL_TEMPLATE.replace("<callId>", callId);
`;
writeFileSync(join(OUT, "shared.ts"), shared);

const ids = Object.keys(spec.agents);
for (const id of ids) writeFileSync(join(OUT, `${id}.ts`), `${HEADER}export const PROMPT = ${lit(spec.agents[id]!)};\n`);
writeFileSync(
  join(OUT, "index.ts"),
  `${HEADER}${ids.map((a) => `import { PROMPT as ${a} } from "./${a}";\n`).join("")}import type { AgentId } from "@/lib/schemas";\n\n` +
    `/** Agent-specific prompt text (specs/14 §2), keyed by agent ID. */\nexport const AGENT_PROMPTS: Record<AgentId, string> = { ${ids.join(", ")} };\n\nexport * from "./shared";\n`,
);
console.log(`prompts: wrote ${ids.length} agent prompts + shared pieces (${spec.version})`);
