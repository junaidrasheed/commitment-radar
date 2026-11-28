"use client";
// specs/15 §3.6 (D-078, D-079): the agents as a connected graph per workflow; clicking an agent shows its prompt, tools and limits.
import { Lock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { AgentId, Workflow } from "@/lib/schemas";
import type { AgentCatalogue } from "@/lib/server/agentCatalogue";
import { GRAPHS } from "@/lib/state/graphs";
import { AGENT, AGENT_ROLE, WORKFLOW } from "@/lib/client/format";
import { useStore } from "@/lib/client/store";
import { AgentAvatar, type AgentKey } from "./agents";
import { AccessCodeForm } from "./runLive";
import { Card, Chip, cx } from "./ui";

/** The workflows a visitor can start (risk review has no entry point in this build). */
const FLOWS: { workflow: Workflow; start: string; href: string; input: string; output: string }[] = [
  { workflow: "extraction", start: "Process a meeting from Sources", href: "/sources", input: "Meeting transcript", output: "Suggestions in the Review queue" },
  { workflow: "verification", start: "“Verify with agents” on a commitment", href: "/commitments", input: "Commitment reported done", output: "Verdict for you to accept" },
  { workflow: "clarification", start: "“Needs clarification” in the Review queue", href: "/review", input: "Suggestion needing clarification", output: "Draft — never sent" },
];

/** Steps grouped into rows: consecutive steps with the same dependencies run side by side. */
export function stages(workflow: Workflow): AgentKey[][] {
  const out: { deps: string; agents: AgentKey[] }[] = [];
  for (const s of GRAPHS[workflow]) {
    const deps = s.deps.join(",");
    const last = out.at(-1);
    if (last && last.deps === deps && deps !== "") last.agents.push(s.agent as AgentKey);
    else out.push({ deps, agents: [s.agent as AgentKey] });
  }
  return out.map((x) => x.agents);
}

/** Lines from every node of one row to every node of the next (node centres at 50%, or 25% and 75%). */
function Connector({ from, to }: { from: number; to: number }) {
  const xs = (n: number) => (n === 1 ? [50] : [25, 75]);
  return (
    <svg aria-hidden viewBox="0 0 100 24" preserveAspectRatio="none" className="block h-6 w-full text-muted">
      {xs(from).flatMap((a) => xs(to).map((b) => (
        <line key={`${a}-${b}`} x1={a} y1={0} x2={b} y2={24} stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      )))}
    </svg>
  );
}

const Endpoint = ({ children }: { children: string }) => (
  <div className="flex justify-center">
    <span className="rounded-full border border-dashed border-muted bg-bg px-3 py-1 text-[12.5px] text-muted-text">{children}</span>
  </div>
);

export function AgentGraph({ catalogue }: { catalogue: AgentCatalogue }) {
  const [flow, setFlow] = useState<Workflow>("extraction");
  const rows = stages(flow);
  const [selected, setSelected] = useState<AgentKey>(rows[0]![0]!);
  const f = FLOWS.find((x) => x.workflow === flow)!;
  const pick = (w: Workflow) => { setFlow(w); setSelected(stages(w)[0]![0]!); };
  return (
    <Card title="Meet the agents" testId="agent-roster">
      <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Workflow">
        {FLOWS.map((x) => (
          <button key={x.workflow} type="button" aria-pressed={flow === x.workflow} onClick={() => pick(x.workflow)}
            className={cx("rounded-full border px-3 py-1 text-[13px]", flow === x.workflow ? "border-accent bg-accent-soft font-medium text-accent-text" : "border-border bg-surface text-muted-text hover:text-text")}>
            {WORKFLOW[x.workflow]}
          </button>
        ))}
        <Link href={f.href} className="text-[12.5px] text-accent-text underline">Starts from: {f.start}</Link>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div data-testid="agent-graph" aria-label={`${WORKFLOW[flow]}: agents in the order they run`}>
          <Endpoint>{f.input}</Endpoint>
          {rows.map((row, i) => (
            <div key={row.join("+")}>
              <Connector from={i === 0 ? 1 : rows[i - 1]!.length} to={row.length} />
              <div className={cx("grid gap-2", row.length === 2 && "grid-cols-2")}>
                {row.map((agent) => (
                  <button key={agent} type="button" data-testid={`agent-node-${agent}`} aria-pressed={selected === agent} onClick={() => setSelected(agent)}
                    className={cx("mx-auto flex w-full max-w-[300px] items-start gap-2 rounded-[10px] border p-2 text-left transition-colors",
                      agent === "assemble" ? "border-dashed" : "",
                      selected === agent ? "border-accent bg-accent-soft ring-2 ring-accent/30" : "border-border bg-surface hover:bg-bg")}>
                    <AgentAvatar agent={agent} />
                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-semibold">{AGENT[agent]}{agent === "assemble" && <span className="font-normal text-muted-text"> (no AI)</span>}{row.length > 1 && <span className="ml-1 text-[11px] font-normal text-muted-text">side by side</span>}</span>
                      <span className="line-clamp-2 block text-[12px] leading-snug text-muted-text">{AGENT_ROLE[agent]}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          <Connector from={rows.at(-1)!.length} to={1} />
          <Endpoint>{f.output}</Endpoint>
        </div>
        <AgentDetails agent={selected} catalogue={catalogue} />
      </div>
    </Card>
  );
}

const TIER = { strong: "Strong model tier", fast: "Fast model tier" } as const;

function AgentDetails({ agent, catalogue }: { agent: AgentKey; catalogue: AgentCatalogue }) {
  const a = agent === "assemble" ? null : catalogue.agents[agent as AgentId];
  const { access } = useStore();
  const locked = !access.active;
  return (
    <section data-testid="agent-details" aria-live="polite" className="min-w-0 rounded-[8px] border border-border bg-bg p-3 lg:sticky lg:top-4 lg:self-start">
      <header className="flex items-start gap-3">
        <AgentAvatar agent={agent} size="md" />
        <div className="min-w-0">
          <h3 className="text-[16px] font-semibold">{AGENT[agent]}{agent === "assemble" && " (no AI)"}</h3>
          <p className="text-[13px] text-muted-text">{AGENT_ROLE[agent]}</p>
        </div>
      </header>
      {!a ? (
        <p className="mt-3 text-[13.5px]">Deterministic code that runs in your browser and calls no model. It combines the agents&apos; results into suggestions using fixed rules: owner and deadline from the agents&apos; proposals, the candidate rule, deduplication and review reasons. No prompt, no tools.</p>
      ) : (
        <div className="mt-3 space-y-4 text-[13.5px]">
          <div className="flex flex-wrap gap-1.5">
            <Chip>{TIER[a.tier]}</Chip>
            <Chip>{a.toolCap === 0 ? "No tool calls" : `Up to ${a.toolCap} tool calls`}</Chip>
            <Chip>Output up to {a.maxTokens.toLocaleString("en")} tokens</Chip>
          </div>
          {locked ? <LockedDetails /> : (<>
          <div data-testid="agent-tools">
            <h4 className="mb-1 text-[13px] font-semibold">Tools</h4>
            {a.tools.length === 0 ? <p className="text-muted-text">None: it works only from the input it is given.</p> : (
              <ul className="space-y-1.5">
                {a.tools.map((t) => (
                  <li key={t.name}>
                    <code className="font-mono text-[12.5px]">{t.name}({t.args.map((x) => `${x.name}${x.required ? "" : "?"}`).join(", ")})</code>
                    <span className="block text-[12.5px] text-muted-text">{t.description}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div data-testid="agent-prompt">
            <h4 className="mb-1 text-[13px] font-semibold">Prompt</h4>
            <div className="max-h-96 overflow-auto rounded-[8px] border border-border bg-surface p-3"><ReadableText text={a.prompt} /></div>
            <details className="mt-2">
              <summary className="cursor-pointer text-[12.5px] text-accent-text">Shared rules every agent gets</summary>
              <div className="mt-1 max-h-80 overflow-auto rounded-[8px] border border-border bg-surface p-3"><ReadableText text={catalogue.sharedRules} /></div>
            </details>
            <p className="mt-1 text-[12px] text-muted-text">The output schema and, without native tool calling, the JSON protocol are appended when it runs. Its answer is validated and checked by code before anything is used.</p>
          </div>
          <div>
            <h4 className="mb-1 text-[13px] font-semibold">Output</h4>
            <dl className="space-y-1">
              {a.output.map((x) => (
                <div key={x.name} className="flex flex-wrap gap-x-2"><dt><code className="font-mono text-[12.5px]">{x.name}</code></dt><dd className="text-[12.5px] text-muted-text">{x.detail}</dd></div>
              ))}
            </dl>
          </div>
          </>)}
        </div>
      )}
    </section>
  );
}

/**
 * specs/15 §3.6 (D-089): tools, prompt and output stay greyed out until this browser has entered the access code.
 * Presentation only — the repository is public and the page still carries the data.
 */
function LockedDetails() {
  const { access, liveBlocker } = useStore();
  const bar = (w: string) => <div className={cx("h-2.5 rounded bg-border", w)} />;
  return (
    <div data-testid="agent-locked" className="relative min-h-[340px] overflow-hidden rounded-[8px] border border-border bg-surface">
      <div aria-hidden className="space-y-4 p-3 opacity-60 blur-[1.5px] grayscale">
        {["Tools", "Prompt", "Output"].map((h, i) => (
          <div key={h} className="space-y-2">
            <div className="text-[13px] font-semibold text-muted-text">{h}</div>
            {bar("w-11/12")}{bar("w-3/4")}{i === 1 && <>{bar("w-full")}{bar("w-5/6")}{bar("w-2/3")}{bar("w-4/5")}</>}
          </div>
        ))}
      </div>
      <div className="absolute inset-0 flex items-center justify-center bg-surface/70 p-4">
        <div className="w-full max-w-[340px] rounded-[10px] border border-border bg-surface p-4 text-center shadow-sm">
          <span className="mx-auto mb-2 inline-flex size-9 items-center justify-center rounded-full bg-bg text-muted-text"><Lock className="size-4" aria-hidden /></span>
          <p className="text-[13.5px] font-medium">Enter the access code to see this agent&apos;s prompt, tools and output</p>
          <div className="mt-3 text-left">
            {!access.loaded ? <p className="text-center text-[12.5px] text-muted-text">Checking access…</p>
              : access.liveEnabled ? <AccessCodeForm />
              : <p className="text-center text-[12.5px] text-muted-text">{liveBlocker()}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** `code` spans in mono; everything else as plain text. */
function inline(text: string): React.ReactNode[] {
  return text.split(/(`[^`]+`)/g).map((part, i) =>
    part.startsWith("`") && part.endsWith("`") && part.length > 2
      ? <code key={i} className="break-words rounded-[4px] bg-bg px-1 py-px font-mono text-[12px]">{part.slice(1, -1)}</code>
      : part);
}

/** A short leading label ("Output:", "Verdicts:", "Rules:") in bold, then the rest of the line. */
function labelled(line: string): React.ReactNode {
  const m = /^([A-Z][A-Za-z ]{1,24}):(\s|$)/.exec(line);
  if (!m) return inline(line);
  return <><strong className="font-semibold">{m[1]}:</strong>{" "}{inline(line.slice(m[0].length))}</>;
}

/**
 * specs/15 §3.6 (D-080): a prompt formatted for reading, words unchanged —
 * paragraphs per line, consecutive "1. …" lines as a numbered list, "- …" lines as bullets.
 */
export function ReadableText({ text }: { text: string }) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const blocks: ({ kind: "p"; line: string } | { kind: "ol" | "ul"; items: string[] })[] = [];
  for (const line of lines) {
    const num = /^\d+\.\s+(.*)$/.exec(line);
    const bullet = /^[-•]\s+(.*)$/.exec(line);
    const kind = num ? "ol" : bullet ? "ul" : "p";
    const body = num?.[1] ?? bullet?.[1] ?? line;
    const last = blocks.at(-1);
    if (kind !== "p" && last && last.kind === kind) last.items.push(body);
    else blocks.push(kind === "p" ? { kind, line: body } : { kind, items: [body] });
  }
  return (
    <div className="space-y-2 text-[13px] leading-relaxed">
      {blocks.map((b, i) =>
        b.kind === "p" ? <p key={i}>{labelled(b.line)}</p>
        : b.kind === "ol" ? <ol key={i} className="list-decimal space-y-1 pl-5 marker:text-muted-text">{b.items.map((x, j) => <li key={j}>{labelled(x)}</li>)}</ol>
        : <ul key={i} className="list-disc space-y-1 pl-5 marker:text-muted-text">{b.items.map((x, j) => <li key={j}>{labelled(x)}</li>)}</ul>)}
    </div>
  );
}
