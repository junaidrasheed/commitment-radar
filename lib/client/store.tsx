"use client";
// Visitor state (D-013/D-014): bundled seed + a localStorage overlay. All business rules go through the engines.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DateTime } from "luxon";
import { effective, type EffectiveState } from "@/lib/engines/effective";
import {
  attest as attestEngine, decideVerification, editCommitment, transitionCandidate, transitionCommitment,
  type CandidateAction, type CommitmentEdit, type Ctx, type TransitionPayload, type VerificationDecision,
} from "@/lib/engines/lifecycle";
import { computeMetrics, type Metrics } from "@/lib/engines/metrics";
import { evaluateRisk } from "@/lib/engines/risk";
import { Overlay, type AppError, type AuditEvent, type Candidate, type Commitment, type CommitmentState, type Draft, type RiskResult, type RunEvent, type RunState } from "@/lib/schemas";
import { applyRun, emptyOverlay } from "@/lib/state/reducer";
import { parseRecording, recordedRunShell, replayTo } from "@/lib/state/replay";
import { fetchTransport, WorkflowRun, type Subject } from "@/lib/state/runner";
import { RECORDED_RUNS, seed, sourceById, workspace } from "./data";
import { randomId } from "./format";

const LIVE_PAUSED_KEY = "cr-live-paused";
const KEY = "cr-overlay-v1";

export type Access = { liveEnabled: boolean; active: boolean; runsLeftToday: number; version: string; promptVersion: string; model: string | null; loaded: boolean };
export type Playback = { runId: string; index: number; total: number; playing: boolean; speed: 1 | 4 };

type Store = {
  ready: boolean;
  storageOk: boolean;
  notice: string | null;
  dismissNotice: () => void;
  overlay: Overlay;
  eff: EffectiveState & { processedSources: Record<string, string[]> };
  now: string;
  metrics: Metrics;
  risk: (c: Commitment) => RiskResult;
  access: Access;
  refreshAccess: () => Promise<void>;
  enterCode: (code: string) => Promise<AppError | null>;
  /** D-081: live runs switched off in this browser (localStorage); the server's access check is unchanged. */
  livePaused: boolean;
  setLivePaused: (paused: boolean) => void;
  // actions
  candidateAction: (id: string, action: CandidateAction) => string | null;
  commitmentTransition: (id: string, to: CommitmentState, payload: TransitionPayload) => string | null;
  commitmentEdit: (id: string, edit: CommitmentEdit) => string | null;
  decide: (verificationId: string, decision: VerificationDecision) => string | null;
  attest: (commitmentId: string, note: string) => string | null;
  saveDraft: (draft: Draft) => void;
  discardDraft: (id: string) => void;
  setClockOffset: (days: number) => void;
  resetDemo: () => void;
  // runs
  startLive: (subject: Subject) => Promise<string | null>;
  retryStep: (runId: string, stepId: string) => Promise<void>;
  cancelRun: (runId: string) => void;
  playRecorded: (recId: string) => Promise<string | null>;
  playback: Record<string, Playback>;
  toasts: { id: string; text: string }[];
  /** Recorded runs bundled with this build: true/false once checked, undefined while checking. */
  recordings: Record<string, boolean | undefined>;
  /** Why a recorded run or a live run cannot start right now (null when it can). */
  recordingBlocker: (recId: string | null) => string | null;
  liveBlocker: () => string | null;
  toast: (text: string) => void;
  controlPlayback: (runId: string, cmd: "play" | "pause" | "speed1" | "speed4" | "skip" | "restart") => void;
};

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside StoreProvider");
  return s;
}

function load(): { overlay: Overlay; storageOk: boolean; notice: string | null } {
  const fresh = emptyOverlay(workspace.id, workspace.seedVersion, workspace.demoDate);
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { overlay: fresh, storageOk: true, notice: null };
    const parsed = Overlay.safeParse(JSON.parse(raw));
    if (!parsed.success || parsed.data.seedVersion !== workspace.seedVersion) {
      return { overlay: fresh, storageOk: true, notice: "The demo data was updated, so your earlier changes were cleared." };
    }
    return { overlay: parsed.data, storageOk: true, notice: null };
  } catch {
    return { overlay: fresh, storageOk: false, notice: "Your changes will last only for this visit (browser storage is unavailable)." };
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [overlay, setOverlay] = useState<Overlay>(() => emptyOverlay(workspace.id, workspace.seedVersion, workspace.demoDate));
  const [storageOk, setStorageOk] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [access, setAccess] = useState<Access>({ liveEnabled: false, active: false, runsLeftToday: 0, version: "dev", promptVersion: "unknown", model: null, loaded: false });
  const [livePaused, setLivePausedState] = useState(false);
  const [playback, setPlayback] = useState<Record<string, Playback>>({});
  const [toasts, setToasts] = useState<{ id: string; text: string }[]>([]);
  const [recordingAvail, setRecordingAvail] = useState<Record<string, boolean | undefined>>({});
  useEffect(() => {
    for (const id of Object.keys(RECORDED_RUNS)) {
      fetch(`/api/recorded/${id}`, { method: "HEAD" })
        .then((r) => setRecordingAvail((x) => ({ ...x, [id]: r.ok })))
        .catch(() => setRecordingAvail((x) => ({ ...x, [id]: false })));
    }
  }, []);
  const toast = useCallback((text: string) => {
    const id = randomId();
    setToasts((t) => [...t.slice(-2), { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000);
  }, []);
  const overlayRef = useRef(overlay);
  const runners = useRef(new Map<string, WorkflowRun>());
  const recordings = useRef(new Map<string, RunEvent[]>());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  // Replay steps schedule the next step through this ref (a callback cannot reference itself).
  const tickRef = useRef<(runId: string) => void>(() => {});

  const commit = useCallback((next: Overlay | ((o: Overlay) => Overlay)) => {
    const value = typeof next === "function" ? next(overlayRef.current) : next;
    overlayRef.current = value;
    setOverlay(value);
    try { window.localStorage.setItem(KEY, JSON.stringify(value)); } catch { setStorageOk(false); }
  }, []);

  useEffect(() => {
    const l = load();
    overlayRef.current = l.overlay;
    // Initialising client-only state from localStorage after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOverlay(l.overlay);
    setStorageOk(l.storageOk);
    setNotice(l.notice);
    try { setLivePausedState(window.localStorage.getItem(LIVE_PAUSED_KEY) === "1"); } catch { /* storage unavailable: live stays on */ }
    setReady(true);
  }, []);

  const now = useMemo(() => (ready ? DateTime.fromISO(overlay.clock.base, { setZone: true }).plus({ days: overlay.clock.offsetDays }).toISO({ suppressMilliseconds: true })! : overlay.clock.base), [overlay.clock, ready]);

  const eff = useMemo(() => {
    const e = effective(seed, overlay);
    return { ...e, processedSources: mergeProcessed(seed.processedSources, overlay.processedSources) };
  }, [overlay]);
  const metrics = useMemo(() => (ready ? computeMetrics(eff, now) : computeMetrics({ commitments: [], candidates: [], verifications: [], audit: [] }, now)), [eff, now, ready]);
  const risk = useCallback((c: Commitment) => evaluateRisk(c, now), [now]);

  const ctx = useCallback((): Ctx => ({ now, realMs: Date.now(), newId: () => `AU-${randomId()}`, actor: "manager" }), [now]);
  const addAudit = (o: Overlay, audit: AuditEvent[]): Overlay => ({ ...o, audit: [...o.audit, ...audit] });

  // ---------------- access ----------------
  const setLivePaused = useCallback((paused: boolean) => {
    setLivePausedState(paused);
    try { window.localStorage.setItem(LIVE_PAUSED_KEY, paused ? "1" : "0"); } catch { /* per-visit only */ }
  }, []);
  const refreshAccess = useCallback(async () => {
    try {
      const [h, a] = await Promise.all([fetch("/api/health").then((r) => r.json()), fetch("/api/access").then((r) => r.json())]);
      setAccess({ liveEnabled: !!h.liveEnabled, active: !!a.active, runsLeftToday: a.runsLeftToday ?? 0, version: h.version ?? "dev", promptVersion: h.promptVersion ?? "unknown", model: h.model ?? null, loaded: true });
    } catch {
      setAccess((x) => ({ ...x, loaded: true }));
    }
  }, []);
  // Fetching server status once on mount.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void refreshAccess(); }, [refreshAccess]);

  const enterCode = useCallback(async (code: string) => {
    const r = await fetch("/api/access", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
    if (r.ok) { await refreshAccess(); return null; }
    const body = (await r.json().catch(() => null)) as { error?: AppError } | null;
    return body?.error ?? { code: "INTERNAL", message: "Something went wrong", retryable: true, category: "retryable" };
  }, [refreshAccess]);

  // ---------------- lifecycle actions ----------------
  const findCandidate = (id: string) => eff.candidates.find((c) => c.id === id);
  const findCommitment = (id: string) => eff.commitments.find((c) => c.id === id);

  const candidateAction = useCallback((id: string, action: CandidateAction): string | null => {
    const cand = findCandidate(id);
    if (!cand) return "Candidate not found";
    const projectId = sourceById(cand.sourceId)?.projectId ?? "";
    const a = action.type === "confirm" || action.type === "edit_and_confirm" ? { ...action, projectId } : action;
    const r = transitionCandidate(cand, a as CandidateAction, ctx());
    if (!r.ok) return r.error.message;
    toast(r.value.commitment ? "Confirmed: it is now a tracked commitment." : `Candidate ${r.value.candidate.status.replace(/_/g, " ")}.`);
    commit((o) => addAudit({
      ...o, candidates: { ...o.candidates, [id]: r.value.candidate },
      commitments: r.value.commitment ? { ...o.commitments, [r.value.commitment.id]: r.value.commitment } : o.commitments,
    }, r.value.audit));
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eff, ctx, commit, toast]);

  const saveCommitment = (c: Commitment, audit: AuditEvent[]) => commit((o) => addAudit({ ...o, commitments: { ...o.commitments, [c.id]: c } }, audit));

  const commitmentTransition = useCallback((id: string, to: CommitmentState, payload: TransitionPayload) => {
    const c = findCommitment(id);
    if (!c) return "Commitment not found";
    const r = transitionCommitment(c, to, payload, ctx());
    if (!r.ok) return r.error.message;
    saveCommitment(r.value.commitment, r.value.audit);
    toast(`Moved to ${to.replace(/_/g, " ")}.`);
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eff, ctx, toast]);

  const commitmentEdit = useCallback((id: string, edit: CommitmentEdit) => {
    const c = findCommitment(id);
    if (!c) return "Commitment not found";
    const r = editCommitment(c, edit, ctx());
    if (!r.ok) return r.error.message;
    saveCommitment(r.value.commitment, r.value.audit);
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eff, ctx]);

  const decide = useCallback((verificationId: string, decision: VerificationDecision) => {
    const v = eff.verifications.find((x) => x.id === verificationId);
    const c = v && findCommitment(v.commitmentId);
    if (!v || !c) return "Verification not found";
    const r = decideVerification(v, c, decision, ctx());
    if (!r.ok) return r.error.message;
    commit((o) => addAudit({ ...o, verifications: { ...o.verifications, [v.id]: r.value.record }, commitments: { ...o.commitments, [c.id]: r.value.commitment } }, r.value.audit));
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eff, ctx, commit]);

  const attest = useCallback((commitmentId: string, note: string) => {
    const c = findCommitment(commitmentId);
    if (!c) return "Commitment not found";
    const r = attestEngine(c, note, { ...ctx(), newVerificationId: () => `VR-${randomId()}` });
    if (!r.ok) return r.error.message;
    commit((o) => addAudit({ ...o, verifications: { ...o.verifications, [r.value.record.id]: r.value.record }, commitments: { ...o.commitments, [c.id]: r.value.commitment } }, r.value.audit));
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eff, ctx, commit]);

  const saveDraft = useCallback((d: Draft) => {
    const existed = overlayRef.current.drafts[d.id];
    const audit: AuditEvent = { id: `AU-${randomId()}`, atDemo: now, atReal: Date.now(), actor: "manager", action: existed ? "draft_edited" : "draft_created", subjectType: "draft", subjectId: d.id, before: null, after: { kind: d.kind }, reason: null };
    commit((o) => addAudit({ ...o, drafts: { ...o.drafts, [d.id]: d } }, [audit]));
  }, [commit, now]);

  const discardDraft = useCallback((id: string) => {
    const d = overlayRef.current.drafts[id];
    if (!d) return;
    const audit: AuditEvent = { id: `AU-${randomId()}`, atDemo: now, atReal: Date.now(), actor: "manager", action: "draft_discarded", subjectType: "draft", subjectId: id, before: { status: "draft" }, after: { status: "discarded" }, reason: null };
    commit((o) => addAudit({ ...o, drafts: { ...o.drafts, [id]: { ...d, status: "discarded" } } }, [audit]));
  }, [commit, now]);

  const setClockOffset = useCallback((days: number) => {
    const offsetDays = Math.max(0, Math.min(30, days));
    commit((o) => addAudit({ ...o, clock: { ...o.clock, offsetDays } }, [{
      id: `AU-${randomId()}`, atDemo: now, atReal: Date.now(), actor: "manager", action: "clock_changed", subjectType: "workspace", subjectId: workspace.id,
      before: { offsetDays: o.clock.offsetDays }, after: { offsetDays }, reason: null,
    }]));
  }, [commit, now]);

  const resetDemo = useCallback(() => {
    for (const r of runners.current.values()) r.cancel();
    runners.current.clear();
    for (const t of timers.current.values()) clearTimeout(t);
    timers.current.clear();
    setPlayback({});
    commit(emptyOverlay(workspace.id, workspace.seedVersion, workspace.demoDate));
  }, [commit]);

  // ---------------- runs ----------------
  const saveRun = useCallback((run: RunState) => commit((o) => ({ ...o, runs: { ...o.runs, [run.id]: run } })), [commit]);
  const finishRun = useCallback((run: RunState) => {
    toast(`${run.mode === "recorded" ? "Recorded run" : "Run"} finished: ${run.workflow === "extraction" ? "new suggestions are in the review queue" : run.workflow === "verification" ? "a verdict is waiting for your decision" : "a draft is ready"}.`);
    commit((o) => {
      if (run.mode === "recorded" && o.appliedRecordedRuns.includes(run.id)) return { ...o, runs: { ...o.runs, [run.id]: run } };
      const e = effective(seed, o);
      return applyRun(o, run, { ids: { audit: () => `AU-${randomId()}` }, nowDemo: now, realNow: Date.now(), candidates: e.candidates });
    });
  }, [commit, now, toast]);

  const runnerFor = useCallback((subject: Subject, resume?: RunState) => new WorkflowRun({
    subject, transport: fetchTransport, clockNow: now, resume, onUpdate: saveRun,
    meta: { commit: access.version, promptVersion: access.promptVersion, model: access.model },
  }), [now, saveRun, access.version, access.promptVersion, access.model]);

  const startLive = useCallback(async (subject: Subject) => {
    const r = runnerFor(subject);
    runners.current.set(r.run.id, r);
    saveRun(r.run);
    void r.start().then((run) => { if (run.status === "completed") finishRun(run); void refreshAccess(); });
    return r.run.id;
  }, [runnerFor, saveRun, finishRun, refreshAccess]);

  const subjectOf = useCallback((run: RunState): Subject | null => {
    if (run.workflow === "extraction") {
      const s = sourceById(run.subjectId);
      if (!s) return null;
      return { workflow: "extraction", sourceId: s.id, projectId: s.projectId, workspaceId: workspace.id, timezone: s.timezone, projectCommitments: eff.commitments.filter((c) => c.projectId === s.projectId) };
    }
    if (run.workflow === "verification") {
      const c = eff.commitments.find((x) => x.id === run.subjectId);
      return c ? { workflow: "verification", commitment: c } : null;
    }
    if (run.workflow === "clarification") {
      const c = eff.candidates.find((x) => x.id === run.subjectId);
      return c ? { workflow: "clarification", candidate: c, question: c.clarification?.question ?? "", projectCommitments: [] } : null;
    }
    return null;
  }, [eff]);

  const retryStep = useCallback(async (runId: string, stepId: string) => {
    let r = runners.current.get(runId);
    if (!r) {
      const saved = overlayRef.current.runs[runId];
      const subject = saved && subjectOf(saved);
      if (!saved || !subject) return;
      r = runnerFor(subject, saved);
      runners.current.set(runId, r);
    }
    const run = await r.retry(stepId);
    if (run.status === "completed") finishRun(run);
  }, [runnerFor, subjectOf, finishRun]);

  const cancelRun = useCallback((runId: string) => {
    const r = runners.current.get(runId);
    if (r) saveRun(r.cancel());
    else {
      const saved = overlayRef.current.runs[runId];
      if (saved && saved.status === "running") saveRun({ ...saved, status: "cancelled", endedAt: Date.now() });
    }
  }, [saveRun]);

  // Recorded replay: events are fed by their recorded `t` (speed 1× or 4×); reduced motion starts at the end.
  const tick = useCallback((runId: string) => {
    const events = recordings.current.get(runId);
    if (!events) return;
    setPlayback((pb) => {
      const p = pb[runId];
      if (!p || !p.playing) return pb;
      const nextIndex = Math.min(p.index + 1, events.length - 1);
      const run = replayTo(events, nextIndex);
      saveRun(run);
      if (nextIndex >= events.length - 1) {
        finishRun(run);
        return { ...pb, [runId]: { ...p, index: nextIndex, playing: false } };
      }
      const gap = Math.max(0, events[nextIndex + 1]!.t - events[nextIndex]!.t);
      timers.current.set(runId, setTimeout(() => tickRef.current(runId), Math.min(1500, gap / p.speed)));
      return { ...pb, [runId]: { ...p, index: nextIndex } };
    });
  }, [saveRun, finishRun]);
  useEffect(() => { tickRef.current = tick; }, [tick]);

  const playRecorded = useCallback(async (recId: string) => {
    if (!RECORDED_RUNS[recId]) return null;
    let events = recordings.current.get(recId);
    if (!events) {
      const res = await fetch(`/api/recorded/${recId}`);
      if (!res.ok) return null;
      events = parseRecording(await res.text());
      recordings.current.set(recId, events);
    }
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const header = events[0] as Extract<RunEvent, { type: "run_header" }>;
    if (reduced) {
      const run = replayTo(events);
      saveRun(run);
      finishRun(run);
      setPlayback((pb) => ({ ...pb, [recId]: { runId: recId, index: events!.length - 1, total: events!.length, playing: false, speed: 1 } }));
    } else {
      saveRun(recordedRunShell(header));
      setPlayback((pb) => ({ ...pb, [recId]: { runId: recId, index: -1, total: events!.length, playing: true, speed: 1 } }));
      timers.current.set(recId, setTimeout(() => tickRef.current(recId), 300));
    }
    return recId;
  }, [saveRun, finishRun]);

  const controlPlayback = useCallback((runId: string, cmd: "play" | "pause" | "speed1" | "speed4" | "skip" | "restart") => {
    const events = recordings.current.get(runId);
    if (!events) return;
    const t = timers.current.get(runId);
    if (t) clearTimeout(t);
    setPlayback((pb) => {
      const p = pb[runId] ?? { runId, index: -1, total: events.length, playing: false, speed: 1 as const };
      switch (cmd) {
        case "pause": return { ...pb, [runId]: { ...p, playing: false } };
        case "speed1": case "speed4": {
          const next = { ...p, speed: (cmd === "speed4" ? 4 : 1) as 1 | 4 };
          if (next.playing) timers.current.set(runId, setTimeout(() => tickRef.current(runId), 200));
          return { ...pb, [runId]: next };
        }
        case "skip": {
          const run = replayTo(events);
          saveRun(run);
          finishRun(run);
          return { ...pb, [runId]: { ...p, index: events.length - 1, playing: false } };
        }
        case "restart":
          saveRun(recordedRunShell(events[0] as Extract<RunEvent, { type: "run_header" }>));
          timers.current.set(runId, setTimeout(() => tickRef.current(runId), 200));
          return { ...pb, [runId]: { ...p, index: -1, playing: true } };
        case "play":
          if (p.index >= events.length - 1) return pb;
          timers.current.set(runId, setTimeout(() => tickRef.current(runId), 100));
          return { ...pb, [runId]: { ...p, playing: true } };
      }
    });
  }, [saveRun, finishRun]);

  const recordingBlocker = useCallback((recId: string | null) => {
    if (!recId || !RECORDED_RUNS[recId]) return "There is no recorded run for this item.";
    if (recordingAvail[recId] === undefined) return "Checking whether this recording is available…";
    if (!recordingAvail[recId]) return "This recorded run hasn't been made yet. Recordings are captured from a real agent run on the deployed app, which needs the model key (expected Fri 27 Nov).";
    return null;
  }, [recordingAvail]);
  const liveBlocker = useCallback(() => {
    if (!access.loaded) return "Checking whether live runs are available…";
    if (!access.liveEnabled) return "Live runs are off: the model connection and access code aren't configured on this server yet.";
    if (!access.active) return "Live runs need the access code from the submission summary. Switch on Live runs in the header to enter it.";
    if (livePaused) return "Live runs are switched off in the header.";
    if (access.runsLeftToday <= 0) return "You've used today's live runs. Recorded runs still work.";
    return null;
  }, [access, livePaused]);

  const value: Store = {
    ready, storageOk, notice, dismissNotice: () => setNotice(null), overlay, eff, now, metrics, risk, access, refreshAccess, enterCode, livePaused, setLivePaused,
    candidateAction, commitmentTransition, commitmentEdit, decide, attest, saveDraft, discardDraft, setClockOffset, resetDemo,
    startLive, retryStep, cancelRun, playRecorded, playback, controlPlayback, toasts, toast, recordings: recordingAvail, recordingBlocker, liveBlocker,
  };
  // Everything depends on browser state and the demo clock, so the server-rendered shell is a static frame
  // (Luxon reads the clock while parsing, which Cache Components forbids during prerender).
  if (!ready) return <div className="flex min-h-screen items-center justify-center text-[14px] text-muted-text" role="status">Loading the demo workspace…</div>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function mergeProcessed(a: Record<string, string[]>, b: Record<string, string[]>) {
  const out: Record<string, string[]> = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = [...new Set([...(out[k] ?? []), ...v])];
  return out;
}

export type { Candidate };
