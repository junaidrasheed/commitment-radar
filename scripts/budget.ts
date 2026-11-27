// npm run budget — what the gateway has charged this key and how much is left (LiteLLM /key/info).
// Makes no model call and spends nothing. Reads LITELLM_BASE_URL / LITELLM_API_KEY from .env.local; never prints either.
// Also totals our own spend log (eval/SPEND.md) for comparison; browser live runs are not in that log.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

type KeyInfo = { spend?: number; max_budget?: number | null; budget_duration?: string | null; budget_reset_at?: string | null; models?: string[]; key_alias?: string | null };

const usd = (n: number) => `$${n.toFixed(2)}`;
const fail = (msg: string): never => { console.error(`budget: ${msg}`); process.exit(1); };

function loggedSpend(): { organizer: number; local: number; rows: number } {
  const path = join(process.cwd(), "eval/SPEND.md");
  if (!existsSync(path)) return { organizer: 0, local: 0, rows: 0 };
  let organizer = 0, local = 0, rows = 0;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const cells = line.split("|").map((c) => c.trim());
    if (cells.length < 6 || !/^\d{4}-\d{2}-\d{2}/.test(cells[1] ?? "")) continue;
    const cost = Number(cells[5]);
    if (!Number.isFinite(cost)) continue;
    rows++;
    if (/local/i.test(cells[2] ?? "")) local += cost; else organizer += cost;
  }
  return { organizer, local, rows };
}

async function main() {
  const base = process.env.LITELLM_BASE_URL?.replace(/\/+$/, "");
  const key = process.env.LITELLM_API_KEY;
  if (!base || !key) fail("LITELLM_BASE_URL and LITELLM_API_KEY must be set in .env.local");
  let host = "";
  try { host = new URL(base!).hostname; } catch { fail("LITELLM_BASE_URL is not a valid URL"); }
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(host) || host.endsWith(".localhost")) {
    fail(".env.local points at a local model (Ollama), which has no budget. Put the organizer gateway values in .env.local to check the budget.");
  }

  // /key/info usually sits at the gateway root; try it with and without a trailing /v1.
  const roots = [...new Set([base!.replace(/\/v1$/, ""), base!])];
  let info: KeyInfo | null = null;
  let lastStatus = 0;
  for (const root of roots) {
    const res = await fetch(`${root}/key/info`, { headers: { Authorization: `Bearer ${key}` } }).catch(() => null);
    if (!res) continue;
    lastStatus = res.status;
    if (res.ok) {
      const body = (await res.json().catch(() => null)) as { info?: KeyInfo } | null;
      info = body?.info ?? null;
      if (info) break;
    }
  }
  if (!info) {
    fail(lastStatus === 401 || lastStatus === 403
      ? `the gateway refused /key/info (HTTP ${lastStatus}): it doesn't let team keys read their own spend. Ask the organizers for the figure.`
      : `the gateway has no /key/info endpoint we can reach${lastStatus ? ` (last HTTP ${lastStatus})` : ""}. Ask the organizers for the figure.`);
  }

  const spend = info!.spend ?? 0;
  const cap = info!.max_budget ?? null;
  console.log(`Gateway spend on this key: ${usd(spend)}`);
  if (cap === null) console.log("Budget cap on this key:     none set at the gateway (the $25 limit is not enforced there)");
  else {
    console.log(`Budget cap on this key:     ${usd(cap)}`);
    console.log(`Remaining:                  ${usd(Math.max(0, cap - spend))} (${Math.round((spend / cap) * 100)}% used)`);
  }
  if (info!.budget_duration) console.log(`Budget resets:              every ${info!.budget_duration}${info!.budget_reset_at ? `, next ${info!.budget_reset_at}` : ""}`);
  if (info!.models?.length) console.log(`Models this key may use:    ${info!.models.join(", ")}`);

  const log = loggedSpend();
  console.log(`\nOur spend log (eval/SPEND.md): ${usd(log.organizer)} on the organizer key over ${log.rows} entries${log.local ? `, plus ${usd(log.local)} local` : ""}.`);
  const gap = spend - log.organizer;
  if (gap > 0.05) console.log(`Not in our log: ${usd(gap)} — live runs from browsers, and any difference between our cost estimate and the gateway's.`);
}

main().catch((e) => fail((e as Error).message));
