// npm run eval -- [--sources T1,T2,T3,T4,T5] [--max-llm-calls 240] [--tool-mode native|json] (specs/16 §3)
// SPENDS MODEL BUDGET. Env from .env.local (never printed). The spend hook logs calls and cost to eval/SPEND.md.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { liveClients, liveEnv, modelMix } from "@/lib/agents/llm";
import type { ToolMode } from "@/lib/schemas";
import { gatewayKind, runEval, summaryLine } from "./eval-core";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  if (process.argv.includes("--followups")) throw new Error("--followups needs FR-18 (SHOULD), which is not built");
  const live = liveEnv();
  if (!live) throw new Error("LITELLM_BASE_URL, LITELLM_API_KEY and LITELLM_MODEL must be set in .env.local");
  const sources = (arg("sources") ?? "T1,T2,T3,T4,T5").split(",").map((s) => s.trim()).filter(Boolean);
  const maxLlmCalls = Number(arg("max-llm-calls") ?? 240);
  const toolMode = (arg("tool-mode") ?? process.env.AGENT_TOOL_MODE ?? "auto") as ToolMode | "auto";
  const commit = execFileSync("git", ["rev-parse", "--short=7", "HEAD"]).toString().trim();
  const dirty = execFileSync("git", ["status", "--porcelain", "--", "lib", "data/datasets", "data/answer-keys"]).toString().trim();

  // specs/16 §3 (D-066): a gateway on this machine is a local model (D-061); its reports are never evidence.
  const gateway = gatewayKind(live.baseURL);
  const { report, logs } = await runEval({ llm: liveClients(live), model: modelMix(live), gateway, sources, maxLlmCalls, toolMode, commit: dirty ? `${commit}-dirty` : commit, log: (l) => console.log(l) });
  const rel = gateway === "local" ? "eval/reports/local" : "eval/reports";
  const dir = join(process.cwd(), rel);
  mkdirSync(dir, { recursive: true });
  const stamp = `${report.startedAt.replace(/[:.]/g, "-")}-${commit}`;
  writeFileSync(join(dir, `${stamp}.json`), JSON.stringify(report, null, 2) + "\n");
  for (const [sourceId, events] of Object.entries(logs)) writeFileSync(join(dir, `${stamp}-${sourceId}.ndjson`), events.map((e) => JSON.stringify(e)).join("\n") + "\n");
  console.log(summaryLine(report));
  console.log(`report: ${rel}/${stamp}.json${gateway === "local" ? " (local model: not evidence, not committed)" : ""}`);
  process.exit(report.runs.some((r) => r.status !== "completed") ? 1 : 0);
}

main().catch((e) => {
  console.error(`eval failed: ${(e as Error).message}`);
  process.exit(1);
});
