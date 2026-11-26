"use client";
// specs/15 §3.6, specs/08 — Agent activity: run list and run view (plan, lanes, feed, replay controls, retry).
import { CheckCircle2, CircleDashed, CircleSlash, Download, Loader2, Pause, Play, RotateCcw, SkipForward, XCircle, AlertCircle } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { replaySaved } from "@/lib/state/replay";
import type { RunEvent, RunState, StepState } from "@/lib/schemas";
import { useStore } from "@/lib/client/store";
import { RECORDED_RUNS, sourceById } from "@/lib/client/data";
import { AGENT, AGENT_ROLE, errorMessage, fmtDateTime, personName, WORKFLOW } from "@/lib/client/format";
import { Button, Card, Chip, cx, Empty, PageHeader, ReasonButton } from "../ui";
import { AgentAvatar, type AgentKey } from "../agents";
import { GRAPHS } from "@/lib/state/graphs";
import type { Workflow } from "@/lib/schemas";

const subjectLabel = (r: Pick<RunState, "workflow" | "subjectId">) =>
  r.workflow === "extraction" ? sourceById(r.subjectId)?.title ?? r.subjectId : r.subjectId;

export function ActivityScreen() {
  const s = useStore();
  const router = useRouter();
  const runs = Object.values(s.overlay.runs).sort((a, b) => b.startedAt - a.startedAt);
  const notPlayed = Object.entries(RECORDED_RUNS).filter(([id]) => !s.overlay.runs[id] && id !== "rec-wf1-t2");
  return (
    <>
      <PageHeader title="Agent activity" subtitle="Every run of the agents: what each one did, which tools it called and what it handed on." />
      {runs.length === 0 && <AgentRoster />}
      {runs.length === 0 && <Empty>No runs yet in this browser. Watch a recorded run below or process a meeting from Sources.</Empty>}
      {runs.length > 0 && (
        <div className="mb-6 overflow-x-auto rounded-[12px] border border-border bg-surface">
          <table className="w-full text-[13px]">
            <thead className="bg-bg text-left text-[12px] text-muted-text"><tr><th className="px-3 py-2 font-medium">Workflow</th><th className="px-3 py-2 font-medium">Subject</th><th className="px-3 py-2 font-medium">Mode</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">Steps</th><th className="px-3 py-2 font-medium">Model calls</th></tr></thead>
            <tbody className="divide-y divide-border">
              {runs.map((r) => (
                <tr key={r.id} className="hover:bg-bg">
                  <td className="px-3 py-2"><Link href={`/activity/${r.id}`} className="font-medium hover:underline">{WORKFLOW[r.workflow]}</Link></td>
                  <td className="px-3 py-2">{subjectLabel(r)}</td>
                  <td className="px-3 py-2"><ModeBadge r={r} /></td>
                  <td className="px-3 py-2">{runStatus(r)}</td>
                  <td className="px-3 py-2">{r.steps.filter((x) => x.status === "completed").length}/{r.steps.length}</td>
                  <td className="px-3 py-2">{r.llmCalls}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Card title="Recorded runs">
        <ul className="space-y-2 text-[13.5px]">
          {notPlayed.length === 0 ? <li className="text-muted-text">All recorded runs have been played in this browser.</li> : notPlayed.map(([id, r]) => (
            <li key={id} className="flex items-center justify-between gap-2">
              <span>{WORKFLOW[r.workflow]} · {r.label}</span>
              <ReasonButton reason={s.recordingBlocker(id)} onClick={async () => { const x = await s.playRecorded(id); if (x) router.push(`/activity/${x}`); }}>Watch</ReasonButton>
            </li>
          ))}
        </ul>
      </Card>
      {runs.length > 0 && <div className="mt-6"><AgentRoster /></div>}
    </>
  );
}

/** specs/15 §3.6 (D-078): the workflows a visitor can start and their agents in step order, from the workflow graphs. */
const ROSTER: { workflow: Workflow; start: string; href: string }[] = [
  { workflow: "extraction", start: "Process a meeting from Sources", href: "/sources" },
  { workflow: "verification", start: "“Verify with agents” on a commitment", href: "/commitments" },
  { workflow: "clarification", start: "“Needs clarification” in the Review queue", href: "/review" },
];

/** Steps grouped into stages: consecutive steps with the same dependencies run side by side. */
function stages(workflow: Workflow): AgentKey[][] {
  const out: { deps: string; agents: AgentKey[] }[] = [];
  for (const s of GRAPHS[workflow]) {
    const deps = s.deps.join(",");
    const last = out.at(-1);
    if (last && last.deps === deps && deps !== "") last.agents.push(s.agent as AgentKey);
    else out.push({ deps, agents: [s.agent as AgentKey] });
  }
  return out.map((x) => x.agents);
}

function AgentRoster() {
  return (
    <Card title="The agents" testId="agent-roster">
      <div className="space-y-5">
        {ROSTER.map(({ workflow, start, href }) => (
          <section key={workflow} aria-labelledby={`roster-${workflow}`}>
            <h3 id={`roster-${workflow}`} className="flex flex-wrap items-baseline gap-x-2 text-[14px] font-semibold">
              {WORKFLOW[workflow]}<Link href={href} className="text-[12.5px] font-normal text-accent-text underline">{start}</Link>
            </h3>
            <ol className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {stages(workflow).map((group, i) => group.map((agent) => (
                <li key={agent} data-testid={`roster-${agent}`} className="flex gap-2.5 rounded-[10px] border border-border bg-bg p-2.5">
                  <AgentAvatar agent={agent} size="md" />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 text-[13.5px] font-semibold">
                      {stages(workflow).length > 1 && <span className="text-[11px] font-normal tabular-nums text-muted-text">{i + 1}{group.length > 1 ? " · side by side" : ""}</span>}
                      {AGENT[agent]}
                    </span>
                    <span className="block text-[12.5px] leading-snug text-muted-text">{AGENT_ROLE[agent]}</span>
                  </span>
                </li>
              )))}
            </ol>
          </section>
        ))}
      </div>
    </Card>
  );
}

const runStatus = (r: RunState) =>
  r.status === "running" && r.steps.some((x) => x.status === "failed") ? "Needs a retry" : r.status === "running" ? "Running" : r.status === "completed" ? "Completed" : r.status === "failed" ? "Failed" : "Cancelled";

function ModeBadge({ r }: { r: RunState }) {
  if (r.mode === "live") return <Chip tone="accent">Live</Chip>;
  return <Chip tone="violet">Recorded{r.startedAt ? ` · ${new Date(r.startedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : ""}{r.model ? ` · ${r.model}` : ""}</Chip>;
}

const STEP_LABEL: Record<StepState["status"], string> = { waiting: "Waiting", running: "Working", completed: "Done", skipped: "Skipped", degraded: "Continued without", failed: "Failed" };
function StepIcon({ status }: { status: StepState["status"] }) {
  const c = "size-4 shrink-0";
  switch (status) {
    case "completed": return <CheckCircle2 className={cx(c, "text-success")} aria-hidden />;
    case "running": return <Loader2 className={cx(c, "animate-spin text-accent")} aria-hidden />;
    case "failed": return <XCircle className={cx(c, "text-critical")} aria-hidden />;
    case "degraded": return <AlertCircle className={cx(c, "text-warning")} aria-hidden />;
    case "skipped": return <CircleSlash className={cx(c, "text-muted")} aria-hidden />;
    default: return <CircleDashed className={cx(c, "text-muted")} aria-hidden />;
  }
}

/** One human-readable line per event (specs/08). */
function feedLine(e: RunEvent): { text: string; detail?: string; tone?: string } | null {
  const who = (id: string) => AGENT[id as keyof typeof AGENT] ?? id;
  switch (e.type) {
    case "step_started": return { text: `Started${e.attempt > 1 ? ` (attempt ${e.attempt})` : ""}` };
    case "plan": return { text: `Plan: ${e.plan.checks.join(", ")}${e.defaulted ? " (default plan used)" : ""}`, detail: e.plan.reason };
    case "tool_called": return { text: `Called ${e.tool}`, detail: e.argsSummary };
    case "tool_result": return { text: `${e.ok ? "Result" : "Tool error"}: ${e.resultSummary}`, tone: e.ok ? undefined : "text-warning-text" };
    case "validation_failed": return { text: `Output failed checks${e.willRetry ? "; asked the agent to fix it" : ""}`, detail: e.issues, tone: "text-warning-text" };
    case "dropped": return { text: `Dropped ${e.itemRef}: ${e.reason}`, tone: "text-warning-text" };
    case "note": return { text: e.message, tone: "text-violet-text" };
    case "handoff": return { text: `${who(e.from)} → ${e.to === "review_queue" ? "review queue" : e.to === "manager" ? "you" : who(e.to)}: ${e.summary}`, tone: "font-medium" };
    case "step_failed": return { text: errorMessage(e.error.code), tone: "text-critical-text" };
    case "step_completed": return { text: `Finished in ${(e.ms / 1000).toFixed(1)} s · ${e.llmCalls} model call${e.llmCalls === 1 ? "" : "s"}, ${e.toolCalls} tool call${e.toolCalls === 1 ? "" : "s"}` };
    case "run_completed": return { text: `Run complete · ${e.llmCalls} model calls${e.estimatedCostUsd ? ` · ~$${e.estimatedCostUsd.toFixed(3)}` : ""}`, tone: "font-medium text-success-text" };
    case "run_failed": return { text: `Run stopped: ${e.error ? errorMessage(e.error.code) : "failed"}`, tone: "text-critical-text" };
    default: return null;
  }
}

type OwnReplay = { index: number; playing: boolean; speed: 1 | 4 };

export function RunView({ id }: { id: string }) {
  const s = useStore();
  const params = useSearchParams();
  const saved = s.overlay.runs[id];
  const pb = s.playback[id];
  // D-071: view-only replay of a finished live run from its saved events (no model calls, nothing re-applied).
  const canReplayOwn = !!saved && saved.mode === "live" && saved.status !== "running" && saved.events.length > 0;
  const [own, setOwn] = useState<OwnReplay | null>(() => (params.get("replay") === "1" ? { index: -1, playing: true, speed: 1 } : null));
  const ownActive = canReplayOwn && own !== null;
  useEffect(() => {
    if (!ownActive || !own!.playing || !saved) return;
    const last = saved.events.length - 1;
    const cur = saved.events[own!.index];
    const next = saved.events[own!.index + 1];
    const gap = cur && next ? Math.max(0, next.t - cur.t) : 300;
    const t = setTimeout(() => setOwn((v) => (v ? { ...v, index: v.index + 1, playing: v.index + 1 < last } : v)), Math.min(1500, gap / own!.speed));
    return () => clearTimeout(t);
  }, [ownActive, own, saved]);
  const run = ownActive && saved ? replaySaved(saved, own!.index) : saved;
  if (!run) {
    if (RECORDED_RUNS[id]) {
      const reason = s.recordingBlocker(id);
      return (
        <Empty>
          {reason ?? "This recorded run has not been played in this browser yet."}{" "}
          <ReasonButton reason={reason} onClick={() => void s.playRecorded(id)}>Play it</ReasonButton>
        </Empty>
      );
    }
    return <Empty>This run is not in this browser. <Link className="underline" href="/activity">Back to agent activity</Link></Empty>;
  }
  const newCandidates = run.status === "completed" && run.workflow === "extraction" ? s.eff.candidates.filter((c) => c.runId === run.id && c.status === "pending_review").length : 0;
  const download = () => {
    const blob = new Blob([run.events.map((e) => JSON.stringify(e)).join("\n") + "\n"], { type: "application/x-ndjson" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${run.id}.ndjson`;
    a.click();
  };

  return (
    <>
      <PageHeader title={`${WORKFLOW[run.workflow]} · ${subjectLabel(run)}`} subtitle={<span className="inline-flex flex-wrap items-center gap-2"><ModeBadge r={run} /> <span aria-live="polite">{runStatus(run)}</span> · {run.llmCalls} model calls · {run.toolCalls} tool calls</span>}
        actions={<>
          {run.mode === "recorded" && pb && <>
            <Button data-testid="replay-toggle" onClick={() => s.controlPlayback(id, pb.playing ? "pause" : "play")}>{pb.playing ? <><Pause className="size-4" aria-hidden /> Pause</> : <><Play className="size-4" aria-hidden /> Play</>}</Button>
            <Button data-testid="replay-speed" onClick={() => s.controlPlayback(id, pb.speed === 1 ? "speed4" : "speed1")}>{pb.speed}×</Button>
            <Button data-testid="replay-skip" onClick={() => s.controlPlayback(id, "skip")}><SkipForward className="size-4" aria-hidden /> Skip to end</Button>
            <Button data-testid="replay-restart" onClick={() => s.controlPlayback(id, "restart")}><RotateCcw className="size-4" aria-hidden /> Replay</Button>
          </>}
          {ownActive && <>
            <Button data-testid="replay-toggle" onClick={() => setOwn((v) => v && (v.index >= saved!.events.length - 1 ? { ...v, index: -1, playing: true } : { ...v, playing: !v.playing }))}>{own!.playing ? <><Pause className="size-4" aria-hidden /> Pause</> : <><Play className="size-4" aria-hidden /> Play</>}</Button>
            <Button data-testid="replay-speed" onClick={() => setOwn((v) => v && { ...v, speed: v.speed === 1 ? 4 : 1 })}>{own!.speed}×</Button>
            <Button data-testid="replay-skip" onClick={() => setOwn(null)}><SkipForward className="size-4" aria-hidden /> Skip to end</Button>
          </>}
          {canReplayOwn && !ownActive && <Button data-testid="act-watch-own" variant="primary" onClick={() => setOwn({ index: -1, playing: true, speed: 1 })}><Play className="size-4" aria-hidden /> Watch your run</Button>}
          {saved!.mode === "live" && saved!.status === "running" && <Button data-testid="act-cancel" variant="danger" onClick={() => s.cancelRun(id)}>Cancel run</Button>}
          {saved!.mode === "live" && saved!.status !== "running" && !ownActive && <Button onClick={download}><Download className="size-4" aria-hidden /> Download run log</Button>}
        </>} />
      {ownActive && <p data-testid="own-replay-note" className="mb-3 rounded-[8px] border border-violet/30 bg-violet/10 px-3 py-2 text-[13px] text-violet-text">Replaying your saved run — no model calls, nothing is applied again.</p>}
      {!ownActive && run.status === "running" && !run.steps.some((x) => x.status === "failed") && <p className="mb-3 text-[13px] text-muted-text">Agents are working — you can keep browsing; this page updates as they finish.</p>}
      {run.status === "completed" && run.workflow === "extraction" && (
        <div className="mb-4 flex items-center justify-between rounded-[10px] border border-success/30 bg-success/10 px-4 py-3">
          <span>{newCandidates > 0 ? `${newCandidates} new suggestions are waiting for your review.` : "No commitment-like statements were found in this meeting. See the observations on the source page."}</span>
          {newCandidates > 0 && <Link data-testid="goto-review" href="/review" className="font-medium text-accent-text underline">Open the review queue ({newCandidates} new)</Link>}
        </div>
      )}
      {run.plan && (
        <Card title="Plan" className="mb-4">
          <p className="text-[13.5px]"><strong>Checks:</strong> {run.plan.checks.join(", ")}{run.plan.notes === "Default plan used" && <Chip tone="warning">Default plan used</Chip>}</p>
          {run.plan.contextQuestions.length > 0 && <ul className="mt-1 list-disc pl-5 text-[13px]">{run.plan.contextQuestions.map((q) => <li key={q.segmentId}>&ldquo;{q.phrase}&rdquo; — {q.why}</li>)}</ul>}
          <p className="mt-1 text-[13px] text-muted-text">{run.plan.reason}</p>
          {run.plan.participantsToResolve.length > 0 && <p className="text-[12.5px] text-muted-text">Names to resolve: {run.plan.participantsToResolve.map((n) => personName(n) ?? n).join(", ")}</p>}
        </Card>
      )}
      <div className="grid gap-4 xl:grid-cols-[320px_1fr]">
        <Card title="Agents">
          <ol className="space-y-2">
            {run.steps.map((st) => (
              <li key={st.id} data-testid={`lane-${st.agent}`} className={cx("rounded-[8px] border px-3 py-2", st.status === "running" ? "border-accent bg-accent-soft" : "border-border")}>
                <div className="flex items-center gap-2"><AgentAvatar agent={st.agent} size="md" /><span className="min-w-0"><span className="block font-medium">{AGENT[st.agent]}{st.agent === "assemble" && <span className="font-normal text-muted-text"> (no AI)</span>}</span><span className="block truncate text-[12px] text-muted-text" title={AGENT_ROLE[st.agent]}>{AGENT_ROLE[st.agent]}</span></span><span className="ml-auto flex shrink-0 items-center gap-1 text-[12px] text-muted-text"><StepIcon status={st.status} />{STEP_LABEL[st.status]}</span></div>
                <div className="mt-1 pl-10 text-[12px] text-muted-text">{st.agent === "assemble" ? "Deterministic engine" : `${st.llmCalls} model · ${st.toolCalls} tool calls`}{st.startedAt && st.endedAt ? ` · ${((st.endedAt - st.startedAt) / 1000).toFixed(1)} s` : ""}</div>
                {st.status === "failed" && st.error && (
                  <div className="mt-1 text-[12.5px] text-critical-text">{errorMessage(st.error.code)}
                    {run.mode === "live" && run.status === "running" && <Button data-testid="act-retry" className="ml-2" onClick={() => void s.retryStep(run.id, st.id)}>{st.attempt >= 5 ? "Retry limit reached" : "Retry"}</Button>}
                  </div>
                )}
              </li>
            ))}
          </ol>
        </Card>
        <Card title="What happened">
          <ol data-testid="feed" className="space-y-1.5 text-[13px]" aria-live="polite">
            {run.events.map((e) => {
              const l = feedLine(e);
              if (!l) return null;
              const step = run.steps.find((x) => x.id === e.stepId);
              return (
                <li key={e.seq} className={cx(e.type === "handoff" && "border-l-2 border-violet pl-2", l.tone)}>
                  <span className="mr-2 font-mono text-[11.5px] text-muted-text">{(e.t / 1000).toFixed(1)}s</span>
                  {step && <span className="mr-1.5 inline-flex items-center gap-1 align-middle text-[12px] font-medium text-muted-text"><AgentAvatar agent={step.agent} size="xs" />{AGENT[step.agent]}</span>}
                  {l.detail ? <details className="inline"><summary className="inline cursor-pointer">{l.text}</summary><code className="mt-1 block rounded bg-bg px-2 py-1 font-mono text-[12px] text-text">{l.detail}</code></details> : l.text}
                </li>
              );
            })}
          </ol>
        </Card>
      </div>
      <p className="mt-3 text-[12px] text-muted-text">Started {run.startedAt ? fmtDateTime(new Date(run.startedAt).toISOString()) : "—"} · correlation {run.correlationId}</p>
    </>
  );
}
