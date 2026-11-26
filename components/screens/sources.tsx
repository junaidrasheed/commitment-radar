"use client";
// specs/15 §3.5 — Source library and source detail with transcript, evidence highlights and observations.
import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Source } from "@/lib/schemas";
import { useStore } from "@/lib/client/store";
import { projectById, recordedFor, segmentsBySource, sources } from "@/lib/client/data";
import { fmtDateTime, SPEECH_ACT } from "@/lib/client/format";
import { Button, Card, Chip, Empty, Modal, PageHeader, ReasonButton } from "../ui";

function useSourceStatus() {
  const s = useStore();
  return (src: Source) => {
    if (src.contextOnly) return "Context only";
    const runs = (s.eff.processedSources[src.id] ?? []).map((id) => s.overlay.runs[id]);
    if (runs.some((r) => r?.mode === "live")) return "Processed — live run";
    if ((s.eff.processedSources[src.id] ?? []).length) return "Processed — recorded run";
    const failed = Object.values(s.overlay.runs).some((r) => r.subjectId === src.id && (r.status === "failed" || (r.status === "running" && r.steps.some((x) => x.status === "failed"))));
    return failed ? "Failed" : "Not processed";
  };
}

export function SourcesScreen() {
  const s = useStore();
  const status = useSourceStatus();
  return (
    <>
      <PageHeader title="Sources" subtitle="Meeting transcripts the agents can process. All fictional demo data." />
      <div className="overflow-x-auto rounded-[12px] border border-border bg-surface">
        <table className="w-full text-[13px]">
          <thead className="bg-bg text-left text-[12px] text-muted-text">
            <tr><th className="px-3 py-2 font-medium">Meeting</th><th className="px-3 py-2 font-medium">Project</th><th className="px-3 py-2 font-medium">Date</th><th className="px-3 py-2 font-medium">Participants</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">Found</th></tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sources.map((src) => {
              const cands = s.eff.candidates.filter((c) => c.sourceId === src.id).length;
              const obs = s.eff.observations.filter((o) => o.sourceId === src.id).length;
              return (
                <tr key={src.id} className="hover:bg-bg">
                  <td className="px-3 py-2"><Link href={`/sources/${src.id}`} className="font-medium hover:underline">{src.title}</Link> <Chip>Demo data</Chip></td>
                  <td className="px-3 py-2">{projectById(src.projectId)?.name}</td>
                  <td className="px-3 py-2">{fmtDateTime(src.startedAt)}</td>
                  <td className="px-3 py-2">{src.participants.map((p) => p.label).join(", ")}</td>
                  <td className="px-3 py-2">{status(src)}</td>
                  <td className="px-3 py-2 text-muted-text">{src.contextOnly ? "—" : `${cands} candidates · ${obs} observations`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function SourceDetail({ id }: { id: string }) {
  const s = useStore();
  const router = useRouter();
  const status = useSourceStatus();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const src = sources.find((x) => x.id === id);
  useEffect(() => {
    const sync = () => {
      const hash = window.location.hash.slice(1);
      setFocused(hash || null);
      if (hash) document.getElementById(hash)?.scrollIntoView({ block: "center" });
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  if (!src) return <Empty>This source does not exist. <Link className="underline" href="/sources">Back to sources</Link></Empty>;
  const segs = segmentsBySource.get(src.id) ?? [];
  const cands = s.eff.candidates.filter((c) => c.sourceId === src.id);
  const obs = s.eff.observations.filter((o) => o.sourceId === src.id);
  const commitments = s.eff.commitments.filter((c) => c.evidence.some((e) => e.sourceId === src.id));
  const rec = recordedFor(src.id);
  const processed = (s.eff.processedSources[src.id] ?? []).length > 0;
  const runLive = async () => {
    setConfirm(false);
    const id2 = await s.startLive({ workflow: "extraction", sourceId: src.id, projectId: src.projectId, workspaceId: "ws-kestrel", timezone: src.timezone, projectCommitments: s.eff.commitments.filter((c) => c.projectId === src.projectId) });
    if (id2) router.push(`/activity/${id2}`);
  };
  const watch = async () => {
    const id2 = await s.playRecorded(rec!);
    if (id2) router.push(`/activity/${id2}`);
    else setError("This recorded run is not available yet.");
  };
  // Evidence spans per segment: candidates (link to review) and commitments (link to detail).
  const marks = new Map<string, { start: number; end: number; href: string; label: string }[]>();
  for (const c of cands) for (const e of c.evidence.filter((x) => x.sourceId === src.id)) (marks.get(e.segmentId) ?? marks.set(e.segmentId, []).get(e.segmentId)!).push({ start: e.startOffset, end: e.endOffset, href: `/review?candidate=${c.id}`, label: c.title });
  for (const c of commitments) for (const e of c.evidence.filter((x) => x.sourceId === src.id)) (marks.get(e.segmentId) ?? marks.set(e.segmentId, []).get(e.segmentId)!).push({ start: e.startOffset, end: e.endOffset, href: `/commitments/${c.id}`, label: c.title });

  return (
    <>
      <PageHeader title={src.title} subtitle={<>{projectById(src.projectId)?.name} · {fmtDateTime(src.startedAt)} · {src.participants.map((p) => p.label).join(", ")} · <strong>{status(src)}</strong></>}
        actions={src.contextOnly ? <Chip>Context only — searchable by agents, not processed</Chip> : (
          <div data-testid="act-process" className="flex flex-wrap gap-2">
            {rec && <ReasonButton variant="primary" reason={s.recordingBlocker(rec)} onClick={() => void watch()}>Watch recorded run</ReasonButton>}
            <ReasonButton variant={rec ? "secondary" : "primary"} reason={s.liveBlocker()} onClick={() => (processed ? setConfirm(true) : void runLive())}>Run live</ReasonButton>
          </div>
        )} />
      {!src.contextOnly && !s.access.active && (
        <p className="mb-4 text-[13px] text-muted-text">Live runs need the access code from the submission.{!rec && <> You can <Link className="text-accent-text underline" href="/sources/T1">watch the recorded run of Weekly Client Delivery Review</Link> instead.</>}</p>
      )}
      {error && <p role="alert" className="mb-3 text-[13px] text-critical-text">{error}</p>}
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card title="Transcript">
          <ol className="space-y-2">
            {segs.map((seg) => {
              const ms = (marks.get(seg.id) ?? []).map((m) => ({ ...m, start: m.start - seg.startOffset, end: m.end - seg.startOffset })).filter((m) => m.start >= 0 && m.end <= seg.text.length).sort((a, b) => a.start - b.start);
              const parts: React.ReactNode[] = [];
              let pos = 0;
              for (const m of ms) {
                if (m.start < pos) continue;
                parts.push(seg.text.slice(pos, m.start));
                parts.push(<Link key={m.start} href={m.href} title={m.label}><mark className="evidence">{seg.text.slice(m.start, m.end)}</mark></Link>);
                pos = m.end;
              }
              parts.push(seg.text.slice(pos));
              return (
                <li key={seg.id} id={`seg-${seg.id}`} aria-current={focused === `seg-${seg.id}` ? "location" : undefined} className={`rounded-[8px] px-2 py-1 ${focused === `seg-${seg.id}` ? "bg-accent-soft ring-1 ring-accent/40" : ""}`}>
                  <span className="mr-2 font-mono text-[11.5px] text-muted-text">{seg.id}</span>
                  <span className="font-medium">{seg.speakerLabel}:</span> {parts}
                </li>
              );
            })}
          </ol>
        </Card>
        <Card title="Observations">
          {obs.length === 0 ? <p className="text-[13px] text-muted-text">{processed ? "No observations for this meeting." : "Process the meeting to see what the agents noticed but did not treat as commitments."}</p> : (
            <ul className="space-y-3 text-[13px]">
              {obs.map((o) => (
                <li key={o.id}>
                  <div className="flex flex-wrap gap-1"><Chip>{SPEECH_ACT[o.speechAct]}</Chip>{o.injection && <Chip tone="critical" icon={<ShieldAlert className="size-3.5" aria-hidden />}>Ignored instruction</Chip>}</div>
                  <a href={`#seg-${o.evidence.segmentId}`} className="mt-1 block">&ldquo;{o.evidence.quote}&rdquo;</a>
                  <p className="text-muted-text">{o.note}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <Modal open={confirm} onOpenChange={setConfirm} title="Process again?" description="You have already processed this meeting in this browser. A second live run uses one of today's live runs and may suggest duplicates.">
        <div className="flex justify-end gap-2"><Button onClick={() => setConfirm(false)}>Cancel</Button><Button variant="primary" onClick={() => void runLive()}>Run live again</Button></div>
      </Modal>
    </>
  );
}
