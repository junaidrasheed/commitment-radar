"use client";
// specs/15 §2 (D-084): one place to verify the agents live — resolve live access, then pick a meeting.
import { CheckCircle2, Play } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Source } from "@/lib/schemas";
import { useStore } from "@/lib/client/store";
import { projectById, recordedFor, sources } from "@/lib/client/data";
import { errorMessage, fmtDateTime } from "@/lib/client/format";
import { LiveRunExplainer, useSourceStatus } from "./screens/sources";
import { Button, Field, inputCls, Modal, ReasonButton } from "./ui";

/** Access-code entry, shared by the access dialog and the Run live dialog. */
export function AccessCodeForm({ onDone }: { onDone?: () => void }) {
  const { enterCode, setLivePaused } = useStore();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const err = await enterCode(code);
    setBusy(false);
    if (err) setError(errorMessage(err.code, "access"));
    else { setError(null); setCode(""); setLivePaused(false); onDone?.(); }
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="space-y-3">
      <Field label="Access code"><input data-testid="access-code" className={inputCls} value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" required maxLength={64} /></Field>
      {error && <p role="alert" className="text-[13px] text-critical-text">{error}</p>}
      <Button data-testid="access-submit" type="submit" variant="primary" disabled={busy || !code}>Enable live runs</Button>
    </form>
  );
}

/** Top of the dialog: what stops live runs right now, and the fix where there is one. */
function LiveAccess() {
  const { access, livePaused, setLivePaused, liveBlocker } = useStore();
  if (!access.loaded) return <p className="text-[13px] text-muted-text">Checking whether live runs are available…</p>;
  const box = "rounded-[10px] border px-3 py-2.5 text-[13px]";
  if (!access.liveEnabled || (access.active && !livePaused && access.runsLeftToday <= 0)) {
    return <p data-testid="run-live-blocked" className={`${box} border-warning/40 bg-warning/10 text-warning-text`}>{liveBlocker()}</p>;
  }
  if (!access.active) {
    return (
      <div className={`${box} border-border bg-bg`}>
        <p className="mb-2 font-medium">Step 1 · Enter the access code</p>
        <p className="mb-3 text-muted-text">Live runs call the model and spend a small, capped budget, so they need the access code from the submission summary. Each browser gets 3 per day.</p>
        <AccessCodeForm />
      </div>
    );
  }
  if (livePaused) {
    return (
      <div className={`${box} flex flex-wrap items-center justify-between gap-2 border-border bg-bg`}>
        <span>Live runs are switched off in this browser.</span>
        <Button variant="primary" onClick={() => setLivePaused(false)}>Switch on live runs</Button>
      </div>
    );
  }
  return (
    <p className={`${box} inline-flex w-full items-center gap-2 border-success/40 bg-success/10 text-success-text`}>
      <CheckCircle2 className="size-4" aria-hidden />Live runs are on · {access.runsLeftToday} of 3 left today in this browser
    </p>
  );
}

function MeetingRow({ src, onLeave }: { src: Source; onLeave: () => void }) {
  const s = useStore();
  const router = useRouter();
  const status = useSourceStatus();
  const rec = recordedFor(src.id);
  const ownRun = (s.eff.processedSources[src.id] ?? []).map((id) => s.overlay.runs[id]).filter((r) => r?.mode === "live" && r.status !== "running").at(-1);
  const go = (id: string | null) => { if (id) { onLeave(); router.push(`/activity/${id}`); } };
  const runLive = async () => go(await s.startLive({
    workflow: "extraction", sourceId: src.id, projectId: src.projectId, workspaceId: "ws-kestrel", timezone: src.timezone,
    projectCommitments: s.eff.commitments.filter((c) => c.projectId === src.projectId),
  }));
  const linkCls = "inline-flex min-h-8 items-center rounded-[8px] border px-3 py-1.5 text-[13px] font-medium";
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2.5">
      <div className="min-w-0">
        <Link href={`/sources/${src.id}`} onClick={onLeave} className="font-medium hover:underline">{src.title}</Link>
        <p className="text-[12.5px] text-muted-text">{projectById(src.projectId)?.name} · {fmtDateTime(src.startedAt)} · {src.participants.length} people · {status(src)}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {ownRun ? (
          <>
            <Link href={`/activity/${ownRun.id}?replay=1`} onClick={onLeave} className={`${linkCls} border-primary bg-primary text-white hover:bg-primary/90`}>Watch your run</Link>
            <Link href={`/sources/${src.id}`} onClick={onLeave} className={`${linkCls} border-border bg-surface hover:bg-bg`}>Run live again</Link>
          </>
        ) : (
          <ReasonButton data-testid={`run-live-${src.id}`} variant="primary" reason={s.liveBlocker()} onClick={() => void runLive()}>
            <Play className="size-3.5" aria-hidden /> Run live
          </ReasonButton>
        )}
        {rec && <ReasonButton reason={s.recordingBlocker(rec)} onClick={async () => go(await s.playRecorded(rec))}>Watch recorded</ReasonButton>}
      </div>
    </li>
  );
}

export function RunLiveDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const meetings = sources.filter((x) => !x.contextOnly);
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Run a meeting live" testId="run-live-dialog" wide
      description="Pick a meeting and watch the agents process it for real. Recorded runs are free; live runs call the model.">
      <div className="space-y-4">
        <LiveAccess />
        <ul className="divide-y divide-border">
          {meetings.map((src) => <MeetingRow key={src.id} src={src} onLeave={() => onOpenChange(false)} />)}
        </ul>
        <LiveRunExplainer compact />
      </div>
    </Modal>
  );
}

/** Header CTA (D-084). */
export function RunLiveButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button data-testid="hdr-run-live" variant="primary" onClick={() => setOpen(true)}><Play className="size-3.5" aria-hidden /> Run live</Button>
      <RunLiveDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
