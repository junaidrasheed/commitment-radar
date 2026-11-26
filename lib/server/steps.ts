// specs/12 §2–§4 — server step handler: validate a StepRequest, run its agent, frame the NDJSON events.
// Used by POST /api/step and (in process) by the eval script.
import "server-only";
import { z } from "zod";
import { AGENTS } from "@/lib/agents";
import type { LlmClient, LlmFor } from "@/lib/agents/llm";
import { runAgent, StepFailure, type EmitBody } from "@/lib/agents/runtime";
import { locateQuote } from "@/lib/engines/quotes";
import {
  appError, ChallengeInput, ClassifyInput, ContextInput, DeadlineInput, DiscoverInput, DraftClarificationInput, OwnerInput, PlanInput,
  RunEvent, VerifyInput, type AgentId, type AppError, type Commitment, type CommitmentSummary, type StepRequest, type ToolMode,
} from "@/lib/schemas";
import { stepDef } from "@/lib/state/graphs";
import type { ToolContext } from "@/lib/tools/types";
import { stepBudget } from "./budget";
import { data } from "./data";

const INPUTS: Record<string, z.ZodType> = {
  plan: PlanInput, discover: DiscoverInput, classify: ClassifyInput, context: ContextInput, owner: OwnerInput, deadline: DeadlineInput,
  challenge: ChallengeInput, verify: VerifyInput, draft: DraftClarificationInput,
};

export type Prepared = { req: StepRequest; agent: AgentId; input: unknown; ctx: ToolContext; limit: number };
export type PrepareResult = { ok: true; prepared: Prepared } | { ok: false; status: number; error: AppError };

const bad = (message: string, status = 400): PrepareResult => ({ ok: false, status, error: appError("BAD_REQUEST", message) });
const notFound = (message: string): PrepareResult => ({ ok: false, status: 404, error: appError("NOT_FOUND", message) });

/** Every Evidence object, person ID and seed commitment ID inside client-supplied inputs must match bundled data (specs/09, specs/12 §2). */
function checkReferences(value: unknown): string | null {
  const d = data();
  const people = new Set(d.people.map((p) => p.id));
  const seed = new Set(d.seedCommitments.map((c) => c.id));
  let problem: string | null = null;
  const visit = (v: unknown, key: string): void => {
    if (problem) return;
    if (Array.isArray(v)) { v.forEach((x) => visit(x, key)); return; }
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      if (typeof o.segmentId === "string" && typeof o.quote === "string" && typeof o.startOffset === "number" && typeof o.kind === "string") {
        const seg = d.segments.get(o.segmentId);
        const r = locateQuote(seg, o.quote);
        if (!seg || seg.sourceId !== o.sourceId || !r.ok || r.startOffset !== o.startOffset || r.endOffset !== o.endOffset) { problem = `evidence in ${o.segmentId} does not match the source`; return; }
      }
      for (const [k, x] of Object.entries(o)) visit(x, k);
      return;
    }
    if (typeof v !== "string") return;
    if (/^P-\d{2}$/.test(v) && /person|recipient|reportedBy|ambiguous/i.test(key) && !people.has(v)) problem = `unknown person ${v}`;
    if (/^C-\d{2}$/.test(v) && !seed.has(v)) problem = `unknown commitment ${v}`;
  };
  visit(value, "");
  return problem;
}

function scope(req: StepRequest, input: Record<string, unknown>): { sourceId: string | null; projectId: string } | PrepareResult {
  const d = data();
  switch (req.workflow) {
    case "extraction": {
      const s = d.sources.get(req.subjectId);
      if (!s) return notFound(`Unknown source ${req.subjectId}`);
      if (s.source.contextOnly) return bad(`${req.subjectId} is context only and cannot be processed`);
      return { sourceId: s.source.id, projectId: s.source.projectId };
    }
    case "verification": {
      const c = input.commitment as Commitment;
      if (c.id !== req.subjectId) return bad("The commitment does not match the run subject");
      if (c.state !== "done_reported" && c.state !== "disputed") return bad("Only done-reported or disputed commitments can be verified");
      if (!d.projects.some((p) => p.id === c.projectId)) return notFound(`Unknown project ${c.projectId}`);
      const seedRow = d.seedCommitments.find((x) => x.id === c.id);
      if (seedRow && seedRow.projectId !== c.projectId) return bad("The commitment's project does not match bundled data");
      return { sourceId: null, projectId: c.projectId };
    }
    case "clarification": {
      const c = input.candidate as { id: string; sourceId: string };
      if (c.id !== req.subjectId) return bad("The candidate does not match the run subject");
      const s = d.sources.get(c.sourceId);
      if (!s) return notFound(`Unknown source ${c.sourceId}`);
      return { sourceId: s.source.id, projectId: s.source.projectId };
    }
    case "risk_review":
      // WF-4 is a SHOULD feature (PLAN §8) and is not built yet.
      return bad("Risk review is not available in this build");
  }
}

export function prepareStep(req: StepRequest, env: Record<string, string | undefined> = process.env): PrepareResult {
  const def = stepDef(req.workflow, req.stepId);
  if (!def || def.runsOn !== "server") return bad(`Unknown server step ${req.stepId} for ${req.workflow}`);
  const schema = INPUTS[req.stepId];
  if (!schema) return bad(`Step ${req.stepId} is not available in this build`);
  const parsed = schema.safeParse(req.inputs);
  if (!parsed.success) return bad(`Invalid inputs: ${z.prettifyError(parsed.error)}`.slice(0, 200));
  const input = parsed.data as Record<string, unknown>;
  const refProblem = checkReferences(input);
  if (refProblem) return refProblem.startsWith("unknown") ? notFound(refProblem) : bad(refProblem);
  const sc = scope(req, input);
  if ("ok" in sc) return sc;

  const agent = def.agent as AgentId;
  const budget = stepBudget(req.workflow, agent, req.runLlmCallsSoFar, req.allowedCalls, env);
  if (!budget.ok) return { ok: false, status: 429, error: appError("RUN_CAP") };

  const d = data();
  const full = [input.commitment, ...((input.items as { commitment: Commitment }[] | undefined) ?? []).map((i) => i.commitment)].filter(Boolean) as Commitment[];
  const commitments = [...d.seedCommitments.filter((c) => !full.some((f) => f.id === c.id)), ...full];
  const ctx: ToolContext = {
    data: d, sourceId: sc.sourceId, projectId: sc.projectId, clockNow: req.clockNow, commitments,
    summaries: (input.projectCommitments as CommitmentSummary[] | undefined) ?? [],
  };
  return { ok: true, prepared: { req, agent, input, ctx, limit: budget.limit } };
}

function handoff(stepId: string, output: unknown): EmitBody | null {
  const o = output as Record<string, unknown[] & unknown>;
  const n = (k: string) => (Array.isArray(o[k]) ? (o[k] as unknown[]).length : 0);
  switch (stepId) {
    case "plan": return { type: "handoff", from: "supervisor", to: "discovery", count: 1, summary: "Plan ready" };
    case "discover": return { type: "handoff", from: "discovery", to: "classification", count: n("spans"), summary: `${n("spans")} statements to classify` };
    case "classify": {
      const cands = (o.spans as { isCandidate: boolean }[]).filter((s) => s.isCandidate).length;
      return { type: "handoff", from: "classification", to: "ownership", count: cands, summary: `${cands} candidates, ${n("spans") - cands} observations` };
    }
    case "context": return { type: "handoff", from: "contextInvestigator", to: "ownership", count: n("facts"), summary: `${n("facts")} context facts` };
    case "owner": return { type: "handoff", from: "ownership", to: "assemble", count: n("items"), summary: `${n("items")} owners proposed` };
    case "deadline": return { type: "handoff", from: "deadline", to: "assemble", count: n("items"), summary: `${n("items")} deadlines proposed` };
    case "challenge": return { type: "handoff", from: "challenger", to: "review_queue", count: n("items"), summary: `${n("items")} verdicts` };
    case "verify": return { type: "handoff", from: "verification", to: "manager", count: 1, summary: `Verdict: ${String(o.verdict).replace(/_/g, " ")}` };
    case "draft": return { type: "handoff", from: "drafting", to: "manager", count: 1, summary: "Draft ready for the manager (never sent)" };
    default: return null;
  }
}

/** `llm` is one client for every agent (tests, a single local model) or a per-agent picker (model tiers, D-062). */
export type StepDeps = { llm: LlmClient | LlmFor; toolMode: ToolMode | "auto"; signal?: AbortSignal; sleep?: (ms: number) => Promise<void>; now?: () => number };

/** Run a prepared step; every event is passed to `write` already framed (runId, stepId, seq; t = ms since step start). */
export async function runStep(p: Prepared, deps: StepDeps, write: (e: RunEvent) => void): Promise<{ status: "completed" | "failed" }> {
  const now = deps.now ?? Date.now;
  const started = now();
  let seq = p.req.seqStart;
  const emit = (e: EmitBody) => write(RunEvent.parse({ ...e, runId: p.req.runId, stepId: p.req.stepId, t: Math.max(0, now() - started), seq: seq++ }));
  emit({ type: "step_started", agent: p.agent, attempt: p.req.attempt });
  try {
    const r = await runAgent(AGENTS[p.agent], {
      input: p.input, ctx: p.ctx, llm: typeof deps.llm === "function" ? deps.llm(p.agent) : deps.llm, emit, callLimit: p.limit, toolMode: deps.toolMode, signal: deps.signal, sleep: deps.sleep,
    });
    if (p.req.stepId === "plan") {
      const pr = r.output as { plan: never; defaulted: boolean; droppedEntries: string[] };
      emit({ type: "plan", plan: pr.plan, defaulted: pr.defaulted, droppedEntries: pr.droppedEntries });
    }
    const h = handoff(p.req.stepId, r.output);
    if (h) emit(h);
    emit({ type: "output", output: r.output });
    emit({ type: "step_completed", llmCalls: r.llmCalls, toolCalls: r.toolCalls, ms: now() - started });
    return { status: "completed" };
  } catch (e) {
    const error = e instanceof StepFailure ? e.error : appError("INTERNAL");
    if (!(e instanceof StepFailure)) console.error("INTERNAL", p.req.stepId);
    emit({ type: "step_failed", error });
    return { status: "failed" };
  }
}
