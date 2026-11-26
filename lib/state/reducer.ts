// specs/12 §7 — run events → RunState, and completed runs → overlay. Isomorphic and deterministic (ids injected).
import { applyChallenge, type AssembleOutput } from "@/lib/engines/assemble";
import type {
  AuditEvent, Candidate, ChallengeStepResult, DraftOutput, Overlay, RunEvent, RunState, StepState, VerificationOutput,
} from "@/lib/schemas";

export type Ids = { audit: () => string };

export function emptyOverlay(workspaceId: string, seedVersion: string, clockBase: string): Overlay {
  return {
    schemaVersion: 1, workspaceId, seedVersion, clock: { base: clockBase, offsetDays: 0 }, candidates: {}, observations: {}, commitments: {},
    updates: {}, verifications: {}, drafts: {}, audit: [], runs: {}, processedSources: {}, appliedRecordedRuns: [],
  };
}

/** Apply one (already re-based and re-sequenced) event to a run's state. */
export function applyEvent(run: RunState, e: RunEvent, realNow: number): RunState {
  const steps = run.steps.map((s) => (s.id === e.stepId ? stepAfter(s, e, realNow) : s));
  const next: RunState = { ...run, steps, events: [...run.events, e] };
  switch (e.type) {
    case "run_header": return { ...next, model: e.model, toolMode: e.toolMode };
    case "plan": return { ...next, plan: e.plan };
    case "llm_call": return { ...next, llmCalls: next.llmCalls + 1, estimatedCostUsd: e.costUsd === null ? next.estimatedCostUsd : (next.estimatedCostUsd ?? 0) + e.costUsd };
    case "tool_called": return { ...next, toolCalls: next.toolCalls + 1 };
    case "run_completed": return { ...next, status: "completed", endedAt: realNow };
    case "run_failed": return { ...next, status: "failed", endedAt: realNow };
    default: return next;
  }
}

function stepAfter(s: StepState, e: RunEvent, realNow: number): StepState {
  switch (e.type) {
    case "step_started": return { ...s, status: "running", attempt: e.attempt, error: null, startedAt: realNow, endedAt: null, output: null };
    case "llm_call": return { ...s, llmCalls: s.llmCalls + 1 };
    case "tool_called": return { ...s, toolCalls: s.toolCalls + 1 };
    case "output": return { ...s, output: e.output };
    case "step_completed": return { ...s, status: "completed", endedAt: realNow };
    case "step_failed": return { ...s, status: "failed", error: e.error, endedAt: realNow };
    default: return s;
  }
}

const stepOutput = <T>(run: RunState, id: string): T | null => (run.steps.find((s) => s.id === id)?.output as T | undefined) ?? null;

export type ApplyCtx = { ids: Ids; nowDemo: string; realNow: number; candidates: Candidate[] /* effective, for WF-3 */ };

/** On run_completed: apply results (incl. fallbacks) to the overlay. Failed/cancelled runs only keep the run record. */
export function applyRun(overlay: Overlay, run: RunState, c: ApplyCtx): Overlay {
  const o: Overlay = { ...overlay, runs: { ...overlay.runs, [run.id]: run } };
  if (run.status !== "completed") return o;
  const audit: AuditEvent[] = [];
  const add = (e: Omit<AuditEvent, "id" | "atDemo" | "atReal">) => audit.push({ id: c.ids.audit(), atDemo: c.nowDemo, atReal: c.realNow, ...e });
  const actor = "system" as const;

  if (run.workflow === "extraction") {
    const assembled = stepOutput<AssembleOutput>(run, "assemble");
    const challengeStep = run.steps.find((s) => s.id === "challenge");
    const challenge = challengeStep?.status === "completed" ? stepOutput<ChallengeStepResult>(run, "challenge") : null;
    const candidates = assembled ? applyChallenge(assembled.candidates, challenge) : [];
    o.candidates = { ...o.candidates };
    for (const cand of candidates) {
      o.candidates[cand.id] = cand;
      add({ actor, action: cand.status === "cleared" ? "candidate_cleared" : "candidate_created", subjectType: "candidate", subjectId: cand.id, before: null,
        after: { status: cand.status, title: cand.title }, reason: cand.status === "cleared" ? cand.challenge?.reason ?? null : null });
    }
    o.observations = { ...o.observations, ...Object.fromEntries((assembled?.observations ?? []).map((x) => [x.id, x])) };
    o.processedSources = { ...o.processedSources, [run.subjectId]: [...(o.processedSources[run.subjectId] ?? []), run.id] };
  }

  if (run.workflow === "verification") {
    const v = stepOutput<VerificationOutput>(run, "verify");
    if (v) {
      const id = `VR-${run.id.slice(-8)}`;
      o.verifications = { ...o.verifications, [id]: {
        id, commitmentId: v.commitmentId, method: "artifact_check", verdict: v.verdict, perCriterion: v.perCriterion, rationale: v.rationale,
        runId: run.id, decision: "pending", overrideVerdict: null, overrideReason: null, attestationNote: null, decidedAt: null, createdAt: c.nowDemo,
      } };
      add({ actor, action: "verification_recorded", subjectType: "verification", subjectId: id, before: null, after: { commitmentId: v.commitmentId, verdict: v.verdict }, reason: null });
    }
  }

  if (run.workflow === "clarification") {
    const d = stepOutput<DraftOutput>(run, "draft");
    const cand = c.candidates.find((x) => x.id === run.subjectId);
    if (d && cand) {
      const id = `DR-${run.id.slice(-8)}`;
      o.drafts = { ...o.drafts, [id]: {
        id, kind: d.kind, candidateId: cand.id, commitmentId: null, recipientPersonId: d.recipientPersonId, subject: d.subject, body: d.body,
        reason: d.reason, evidenceRefs: d.evidenceRefs, runId: run.id, status: "draft", editedByManager: false, createdAt: c.nowDemo,
      } };
      if (cand.clarification) o.candidates = { ...o.candidates, [cand.id]: { ...cand, clarification: { ...cand.clarification, draftId: id } } };
      add({ actor, action: "draft_created", subjectType: "draft", subjectId: id, before: null, after: { kind: d.kind, recipientPersonId: d.recipientPersonId }, reason: null });
    }
  }

  add({ actor, action: "run_completed", subjectType: "run", subjectId: run.id, before: null, after: { workflow: run.workflow, llmCalls: run.llmCalls }, reason: null });
  if (run.mode === "recorded") o.appliedRecordedRuns = [...o.appliedRecordedRuns, run.id];
  o.audit = [...o.audit, ...audit];
  return o;
}
