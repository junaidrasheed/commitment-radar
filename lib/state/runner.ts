// specs/12 §5 — run driver (browser; also used in process by scripts). Schedules steps, retries, applies the
// failure policy (§1a), runs the client `assemble` step, enforces the run cap, and keeps RunState current.
import { assemble, type AssembleOutput } from "@/lib/engines/assemble";
import { allowedCalls, canStart, stepCap, WORKFLOW_CAPS } from "@/lib/engines/budget";
import { defaultPlan } from "@/lib/engines/plan";
import {
  appError, ChallengeStepResult, ClassificationResult, ContextResult, DeadlineResult, DiscoveryResult, DraftOutput, OwnershipResult,
  PlanResult, VerificationOutput, type AgentId, type AppError, type Candidate, type Commitment, type CommitmentSummary, type RunEvent,
  type RunState, type StepRequest, type StepState, type Workflow,
} from "@/lib/schemas";
import type { z } from "zod";
import { AUTO_RETRY_CODES, GRAPHS, TERMINAL_CODES, type StepDef } from "./graphs";
import { applyEvent } from "./reducer";

/** One step request → its events (server `t` relative to the step start). Throws `{ error: AppError }` before streaming. */
export type Transport = (req: StepRequest, signal: AbortSignal) => AsyncIterable<RunEvent>;
export class TransportError extends Error {
  constructor(readonly error: AppError) { super(error.message); }
}

export type Subject =
  | { workflow: "extraction"; sourceId: string; projectId: string; workspaceId: string; timezone: string; projectCommitments: Commitment[] }
  | { workflow: "verification"; commitment: Commitment }
  | { workflow: "clarification"; candidate: Candidate; question: string; projectCommitments: Commitment[] };

export type RunnerOptions = {
  subject: Subject;
  transport: Transport;
  clockNow: string;
  onUpdate?: (run: RunState) => void;
  runCap?: number;
  meta?: { commit: string; promptVersion: string; model: string | null };
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  randomHex?: (n: number) => string;
  retryDelayMs?: number;
  /** Resume a run saved before a reload: running steps become failed with INTERRUPTED (§5). */
  resume?: RunState;
};

const OUTPUT_SCHEMAS: Record<string, z.ZodType> = {
  plan: PlanResult, discover: DiscoveryResult, classify: ClassificationResult, context: ContextResult, owner: OwnershipResult,
  deadline: DeadlineResult, challenge: ChallengeStepResult, verify: VerificationOutput, draft: DraftOutput,
};
const DONE = new Set(["completed", "skipped", "degraded"]);

const summaries = (cs: Commitment[]): CommitmentSummary[] =>
  cs.slice(0, 50).map((c) => ({ id: c.id, title: c.title, ownerPersonId: c.owner.personId, owedBy: c.owedBy, deadlineDate: c.deadline.date, state: c.state }));

function defaultHex(n: number): string {
  const bytes = new Uint8Array(Math.ceil(n / 2));
  globalThis.crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, n);
}

type Body = RunEvent extends infer E ? (E extends RunEvent ? Omit<E, "runId" | "t" | "seq"> : never) : never;

export class WorkflowRun {
  run: RunState;
  private readonly graph: StepDef[];
  private readonly o: Required<Omit<RunnerOptions, "onUpdate" | "meta" | "runCap" | "resume">> & Pick<RunnerOptions, "onUpdate" | "meta"> & { runCap: number };
  private readonly abort = new AbortController();
  private inFlight = new Map<string, Promise<void>>();
  private wake: (() => void) | null = null;
  private stopped = false;
  private looping = false;

  constructor(opts: RunnerOptions) {
    const workflow: Workflow = opts.subject.workflow;
    this.graph = GRAPHS[workflow];
    this.o = {
      ...opts,
      // Explicit fallbacks: an option passed as `undefined` must not erase the default.
      now: opts.now ?? Date.now, sleep: opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms))), randomHex: opts.randomHex ?? defaultHex,
      retryDelayMs: opts.retryDelayMs ?? 3000, runCap: Math.min(opts.runCap ?? WORKFLOW_CAPS[workflow], WORKFLOW_CAPS[workflow]),
    };
    const subjectId = opts.subject.workflow === "extraction" ? opts.subject.sourceId : opts.subject.workflow === "verification" ? opts.subject.commitment.id : opts.subject.candidate.id;
    const now = this.o.now();
    this.run = {
      id: `run-${this.o.randomHex(8)}`, workflow, mode: "live", subjectId, plan: null, status: "running", startedAt: now, endedAt: null,
      steps: this.graph.map((s): StepState => ({ id: s.id, agent: s.agent, status: "waiting", attempt: 1, output: null, error: null, startedAt: null, endedAt: null, llmCalls: 0, toolCalls: 0 })),
      events: [], model: opts.meta?.model ?? null, toolMode: null, llmCalls: 0, toolCalls: 0, estimatedCostUsd: null, correlationId: this.o.randomHex(16),
    };
    if (opts.resume) {
      const interrupted = appError("INTERRUPTED");
      this.run = {
        ...opts.resume,
        steps: opts.resume.steps.map((s) => (s.status === "running" ? { ...s, status: "failed", error: interrupted } : s)),
      };
    }
  }

  /** True when a resumed run has a failed step the user can retry. */
  get needsRetry(): boolean {
    return this.run.status === "running" && this.run.steps.some((s) => s.status === "failed");
  }

  // ---------------- events ----------------
  private push(e: Body) {
    const full = { ...e, runId: this.run.id, t: Math.max(0, this.o.now() - this.run.startedAt), seq: this.run.events.length } as RunEvent;
    this.run = applyEvent(this.run, full, this.o.now());
    this.o.onUpdate?.(this.run);
  }
  private note(stepId: string, message: string) { this.push({ type: "note", stepId, message: message.slice(0, 200) }); }
  private step(id: string) { return this.run.steps.find((s) => s.id === id)!; }
  private setStep(id: string, patch: Partial<StepState>) {
    this.run = { ...this.run, steps: this.run.steps.map((s) => (s.id === id ? { ...s, ...patch } : s)) };
    this.o.onUpdate?.(this.run);
  }
  private output<T>(id: string): T | null { return (this.run.steps.find((s) => s.id === id)?.output as T | null | undefined) ?? null; }

  // ---------------- public API ----------------
  async start(): Promise<RunState> {
    this.push({ type: "run_header", stepId: "run", workflow: this.run.workflow, mode: "live", subjectId: this.run.subjectId, model: this.o.meta?.model ?? null, toolMode: null, commit: this.o.meta?.commit ?? "dev", promptVersion: this.o.meta?.promptVersion ?? "unknown" });
    if (this.o.subject.workflow === "verification" && !["done_reported", "disputed"].includes(this.o.subject.commitment.state)) {
      return this.finishFailed(appError("BAD_REQUEST", "Only done-reported or disputed commitments can be verified"));
    }
    await this.loop();
    return this.run;
  }

  /** Manual retry (attempt + 1, up to 5). */
  async retry(stepId: string): Promise<RunState> {
    const s = this.step(stepId);
    if (s.attempt >= 5) { this.note(stepId, "Retry limit reached"); return this.run; }
    if (s.status !== "failed" && s.status !== "degraded") return this.run;
    if (this.run.status !== "running") return this.run;
    this.setStep(stepId, { status: "waiting", attempt: s.attempt + 1, error: null });
    if (this.looping) this.wake?.();
    else await this.loop();
    return this.run;
  }

  cancel(): RunState {
    this.abort.abort();
    this.stopped = true;
    for (const s of this.run.steps) if (s.status === "running") this.push({ type: "step_failed", stepId: s.id, error: appError("CANCELLED") });
    this.run = { ...this.run, status: "cancelled", endedAt: this.o.now() };
    this.o.onUpdate?.(this.run);
    return this.run;
  }

  // ---------------- scheduling ----------------
  private ready(): StepDef[] {
    return this.graph.filter((d) => this.step(d.id).status === "waiting" && d.deps.every((dep) => DONE.has(this.step(dep).status)));
  }

  private async loop(): Promise<void> {
    this.looping = true;
    try { await this.loopInner(); } finally { this.looping = false; }
  }

  private async loopInner(): Promise<void> {
    while (!this.stopped && this.run.status === "running") {
      for (const d of this.ready()) {
        if (this.inFlight.size >= 3) break;
        const skip = this.skipReason(d);
        if (skip) { this.setStep(d.id, { status: "skipped" }); this.note(d.id, skip); continue; }
        if (d.runsOn === "client") { this.runClient(d); continue; }
        const others = this.graph.filter((x) => x.runsOn === "server" && x.id !== d.id && !DONE.has(this.step(x.id).status)).length;
        const allowed = allowedCalls(stepCap(d.agent as AgentId), this.o.runCap, this.run.llmCalls, others);
        if (!canStart(allowed)) { await this.finishFailed(appError("RUN_CAP", "This run reached its model-call limit.")); return; }
        const p = this.runServer(d, allowed).finally(() => { this.inFlight.delete(d.id); this.wake?.(); });
        this.inFlight.set(d.id, p);
      }
      if (this.run.steps.every((s) => DONE.has(s.status))) { this.complete(); return; }
      if (this.inFlight.size === 0) {
        if (this.ready().length > 0) continue;
        return; // a blocking step failed: the run stays open until retried or cancelled
      }
      await new Promise<void>((r) => { this.wake = r; });
    }
  }

  private skipReason(d: StepDef): string | null {
    if (d.id === "context") {
      const plan = this.output<z.infer<typeof PlanResult>>("plan")?.plan;
      if (!plan || !plan.checks.includes("CONTEXT") || plan.contextQuestions.length === 0) return "Context check not needed for this source";
    }
    if (d.id === "assemble") {
      const cls = this.output<z.infer<typeof ClassificationResult>>("classify");
      if (!cls || !cls.spans.some((s) => s.isCandidate)) return "No candidates found; nothing to assemble or challenge";
    }
    if (d.id === "challenge") {
      const a = this.output<AssembleOutput>("assemble");
      if (!a || a.candidates.length === 0) return "No candidates to challenge";
    }
    return null;
  }

  // ---------------- steps ----------------
  private runClient(d: StepDef) {
    if (d.id !== "assemble" || this.o.subject.workflow !== "extraction") return;
    const s = this.o.subject;
    this.push({ type: "step_started", stepId: d.id, agent: "assemble", attempt: this.step(d.id).attempt });
    const plan = this.output<z.infer<typeof PlanResult>>("plan")!.plan;
    const out = assemble({
      runKey: this.run.id.slice(-8), runId: this.run.id, workspaceId: s.workspaceId, sourceId: s.sourceId, projectId: s.projectId, timezone: s.timezone,
      now: this.o.clockNow, plan,
      discovery: this.output("discover")!, classification: this.output("classify")!, context: this.output("context"), contextStatus: this.step("context").status,
      ownership: this.output("owner") ?? { items: [], notes: "" }, deadline: this.output("deadline") ?? { items: [], notes: "" },
      projectCommitments: plan.checks.includes("DUPLICATES") ? s.projectCommitments : [],
    });
    this.push({ type: "handoff", stepId: d.id, from: "assemble", to: "challenger", count: out.candidates.length, summary: `${out.candidates.length} candidates assembled, ${out.observations.length} observations` });
    this.push({ type: "output", stepId: d.id, output: out });
    this.push({ type: "step_completed", stepId: d.id, llmCalls: 0, toolCalls: 0, ms: 0 });
  }

  private inputs(stepId: string): unknown {
    const s = this.o.subject;
    const plan = this.output<z.infer<typeof PlanResult>>("plan")?.plan;
    const cls = this.output<z.infer<typeof ClassificationResult>>("classify");
    const candidates = cls?.spans.filter((x) => x.isCandidate) ?? [];
    const facts = this.output<z.infer<typeof ContextResult>>("context")?.facts ?? [];
    switch (stepId) {
      case "plan": return { projectCommitments: s.workflow === "extraction" ? summaries(s.projectCommitments) : [] };
      case "discover": return { plan };
      case "classify": return { plan, spans: this.output<z.infer<typeof DiscoveryResult>>("discover")!.spans, projectCommitments: s.workflow === "extraction" ? summaries(s.projectCommitments) : [] };
      case "context": return { questions: plan!.contextQuestions, candidates, projectCommitments: s.workflow === "extraction" ? summaries(s.projectCommitments) : [] };
      case "owner": return { candidates, contextFacts: facts, participantsToResolve: plan?.participantsToResolve ?? [] };
      case "deadline": return { candidates, contextFacts: facts };
      case "challenge": {
        const a = this.output<AssembleOutput>("assemble")!;
        return { candidates: a.candidates, candidatePairs: a.candidatePairs, projectCommitments: s.workflow === "extraction" && plan?.checks.includes("DUPLICATES") ? summaries(s.projectCommitments) : [] };
      }
      case "verify": return { commitment: (s as Extract<Subject, { workflow: "verification" }>).commitment };
      case "draft": {
        const c = s as Extract<Subject, { workflow: "clarification" }>;
        return { kind: "clarification", candidate: c.candidate, question: c.question, projectCommitments: summaries(c.projectCommitments) };
      }
      default: throw new Error(`No inputs for ${stepId}`);
    }
  }

  private async runServer(d: StepDef, allowed: number, autoRetried = false): Promise<void> {
    const attempt = this.step(d.id).attempt;
    this.setStep(d.id, { status: "running" });
    let inputs: unknown;
    try {
      inputs = this.inputs(d.id);
    } catch {
      // Never leave a step `waiting` after a failed start: the scheduler would restart it forever.
      this.push({ type: "step_failed", stepId: d.id, error: appError("INTERNAL", "Could not build the step inputs") });
      this.setStep(d.id, { status: "failed" });
      return;
    }
    const req: StepRequest = {
      runId: this.run.id, workflow: this.run.workflow, stepId: d.id, attempt, subjectId: this.run.subjectId, clockNow: this.o.clockNow,
      runLlmCallsSoFar: this.run.llmCalls, allowedCalls: Math.min(12, Math.max(2, allowed)), seqStart: this.run.events.length, inputs,
    };
    const stepStart = this.o.now() - this.run.startedAt;
    let failure: AppError | null = null;
    let sawEnd = false;
    try {
      for await (const e of this.o.transport(req, this.abort.signal)) {
        if (this.stopped) return;
        let ev = { ...e, runId: this.run.id, t: stepStart + e.t, seq: this.run.events.length } as RunEvent;
        if (ev.type === "output") {
          const schema = OUTPUT_SCHEMAS[d.id];
          const check = schema?.safeParse(ev.output);
          if (check && !check.success) {
            const issue = check.error.issues[0];
            failure = appError("OUTPUT_INVALID", `The step output failed validation in the browser${issue ? ` (${issue.path.join(".")}: ${issue.message})` : ""}`.slice(0, 200));
            continue;
          }
        }
        if (ev.type === "step_completed" && failure) ev = { ...ev, type: "step_failed", error: failure } as unknown as RunEvent;
        if (ev.type === "step_failed") failure = ev.error;
        if (ev.type === "step_completed" || ev.type === "step_failed") sawEnd = true;
        this.run = applyEvent(this.run, ev, this.o.now());
        this.o.onUpdate?.(this.run);
      }
      if (!sawEnd) failure = appError("INTERRUPTED", "The step stream ended early");
    } catch (e) {
      if (this.stopped) return;
      failure = e instanceof TransportError ? e.error : appError("INTERRUPTED", "The connection to the server was lost");
    }
    if (!failure) return;
    if (this.step(d.id).status !== "failed") this.push({ type: "step_failed", stepId: d.id, error: failure });
    await this.handleFailure(d, failure, allowed, autoRetried);
  }

  private async handleFailure(d: StepDef, error: AppError, allowed: number, autoRetried: boolean): Promise<void> {
    if (TERMINAL_CODES.has(error.code)) { await this.finishFailed(error); return; }
    if (!autoRetried && AUTO_RETRY_CODES.has(error.code) && this.step(d.id).attempt < 5) {
      await this.o.sleep(this.o.retryDelayMs);
      if (this.stopped) return;
      this.setStep(d.id, { attempt: this.step(d.id).attempt + 1 });
      await this.runServer(d, allowed, true);
      return;
    }
    if (d.policy === "degradable") {
      this.setStep(d.id, { status: "degraded", output: this.fallback(d.id, error) });
      this.note(d.id, `Step degraded (${error.code}); continuing with a fallback`);
    }
    // blocking: stays failed; dependants stay waiting until a manual retry
  }

  private fallback(stepId: string, error: AppError): unknown {
    switch (stepId) {
      case "plan": return defaultPlan(`Default plan used: the planner failed (${error.code})`);
      case "context": return { facts: [], notes: "" };
      case "owner": case "deadline": case "challenge": return { items: [], notes: "" };
      case "verify": {
        const c = (this.o.subject as Extract<Subject, { workflow: "verification" }>).commitment;
        return { commitmentId: c.id, perCriterion: c.completionCriteria.map((criterion) => ({ criterion, status: "unknown", evidence: [], note: "Not checked." })),
          verdict: "needs_human_review", rationale: `Verification did not finish: ${error.message}`.slice(0, 600) };
      }
      default: return null; // draft: the UI offers a blank draft
    }
  }

  private complete() {
    this.push({ type: "run_completed", stepId: "run", llmCalls: this.run.llmCalls, toolCalls: this.run.toolCalls, estimatedCostUsd: this.run.estimatedCostUsd });
  }

  private async finishFailed(error: AppError): Promise<RunState> {
    this.stopped = true;
    this.abort.abort();
    this.push({ type: "run_failed", stepId: "run", llmCalls: this.run.llmCalls, toolCalls: this.run.toolCalls, estimatedCostUsd: this.run.estimatedCostUsd, error });
    return this.run;
  }
}

/** HTTP transport: POST <base>/api/step and parse the NDJSON stream line by line (browser: same origin; recorder: deployed URL + cookie). */
export function httpTransport(baseUrl = "", headers: Record<string, string> = {}): Transport {
  return (req, signal) => streamStep(`${baseUrl}/api/step`, req, signal, headers);
}
export const fetchTransport: Transport = httpTransport();

async function* streamStep(url: string, req: StepRequest, signal: AbortSignal, headers: Record<string, string>): AsyncIterable<RunEvent> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(req), signal });
  if (!res.ok || !res.body) {
    const body = (await res.json().catch(() => null)) as { error?: AppError } | null;
    throw new TransportError(body?.error ?? appError("INTERNAL"));
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) yield JSON.parse(line) as RunEvent;
    }
  }
  if (buf.trim()) yield JSON.parse(buf) as RunEvent;
}
