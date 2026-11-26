// Recorded runs (specs/16 §4, specs/12 §9): parse an NDJSON log and rebuild its RunState. Isomorphic.
import { RunEvent, type RunState, type StepState, type Workflow } from "@/lib/schemas";
import { GRAPHS } from "./graphs";
import { applyEvent } from "./reducer";

export function parseRecording(ndjson: string): RunEvent[] {
  const events = ndjson.split("\n").filter((l) => l.trim()).map((l, i) => {
    const p = RunEvent.safeParse(JSON.parse(l));
    if (!p.success) throw new Error(`Recorded run line ${i + 1} is not a valid event`);
    return p.data;
  });
  const h = events[0];
  if (!h || h.type !== "run_header" || h.mode !== "recorded") throw new Error("A recording must start with a recorded run_header");
  return events;
}

/** An empty RunState for a recording (status running, no events applied). */
export function recordedRunShell(header: Extract<RunEvent, { type: "run_header" }>): RunState {
  const graph = GRAPHS[header.workflow as Workflow];
  return {
    id: header.runId, workflow: header.workflow, mode: "recorded", subjectId: header.subjectId, plan: null, status: "running",
    startedAt: header.recordedAt ?? 0, endedAt: null, model: header.model, toolMode: header.toolMode, llmCalls: 0, toolCalls: 0, estimatedCostUsd: null,
    correlationId: "0000000000000000",
    steps: graph.map((s): StepState => ({ id: s.id, agent: s.agent, status: "waiting", attempt: 1, output: null, error: null, startedAt: null, endedAt: null, llmCalls: 0, toolCalls: 0 })),
    events: [],
  };
}

/** Apply events up to (and including) index `upto`; recorded runs mark skipped/degraded steps from their notes. */
export function replayTo(events: RunEvent[], upto = events.length - 1): RunState {
  const header = events[0] as Extract<RunEvent, { type: "run_header" }>;
  let run = recordedRunShell(header);
  for (const e of events.slice(0, upto + 1)) {
    const base = run.startedAt + e.t;
    run = applyEvent(run, e, base);
    if (e.type === "note" && /^Step degraded|^Context check not needed|^No candidates/.test(e.message)) {
      const status = e.message.startsWith("Step degraded") ? "degraded" : "skipped";
      run = { ...run, steps: run.steps.map((s) => (s.id === e.stepId && s.status !== "completed" ? { ...s, status } : s)) };
    }
  }
  return run;
}
