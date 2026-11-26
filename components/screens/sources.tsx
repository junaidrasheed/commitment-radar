"use client";
// specs/15 §3.5 — Source library and source detail with transcript, evidence highlights and observations.
import * as Tabs from "@radix-ui/react-tabs";
import { ChevronRight, FileText, ShieldAlert, Ticket } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { Artifact, Source, TicketState } from "@/lib/schemas";
import { useStore } from "@/lib/client/store";
import { artifacts, projectById, RECORDED_RUNS, recordedFor, segmentsBySource, sources } from "@/lib/client/data";
import { fmtDateTime, fmtDay, personName, SPEECH_ACT } from "@/lib/client/format";
import { Button, Card, Chip, Empty, Modal, PageHeader, ReasonButton } from "../ui";

const when = (ms: number | null | undefined) => (ms ? new Date(ms).toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" }) : "");

/** specs/15 §3.5 (D-070): status for this visitor, with when it was processed. */
function useSourceStatus() {
  const s = useStore();
  return (src: Source) => {
    if (src.contextOnly) {
      const n = s.eff.commitments.filter((c) => c.candidateId === null && c.evidence.some((e) => e.sourceId === src.id)).length;
      return `Tracked before the demo · ${n} commitment${n === 1 ? "" : "s"}`;
    }
    const runs = (s.eff.processedSources[src.id] ?? []).map((id) => s.overlay.runs[id]).filter(Boolean);
    const last = runs.at(-1);
    if (last) return `Processed — ${last.mode === "live" ? "live" : "recorded"} run${last.endedAt ? ` · ${when(last.endedAt)}` : ""}`;
    const failed = Object.values(s.overlay.runs).some((r) => r.subjectId === src.id && (r.status === "failed" || (r.status === "running" && r.steps.some((x) => x.status === "failed"))));
    return failed ? "Failed — retry from Agent activity" : "Not processed";
  };
}

/** specs/15 §3.5 live-run explainer (D-070). */
export function LiveRunExplainer({ compact }: { compact?: boolean }) {
  const s = useStore();
  const items = [
    "The agents read the meeting step by step; you watch each one on Agent activity (about 1–2 minutes).",
    "Suggestions go to the Review queue. Nothing becomes a tracked commitment until you confirm it.",
    "Results are saved in this browser and survive a refresh; Reset clears them.",
    `Live runs use the real model budget: ${s.access.liveEnabled ? `${s.access.runsLeftToday} of 3 left today in this browser` : "3 per browser per day"}, with the access code from the submission.`,
  ];
  return (
    <div data-testid="live-explainer" className="rounded-[10px] border border-border bg-bg px-3 py-2 text-[13px]">
      {!compact && <p className="mb-1 font-medium">What happens when you run live</p>}
      <ul className="list-disc space-y-0.5 pl-5 text-muted-text">{items.map((t) => <li key={t}>{t}</li>)}</ul>
    </div>
  );
}

const TAB_CLS = "-mb-px border-b-2 border-transparent px-3 py-2 text-[13.5px] text-muted-text data-[state=active]:border-accent data-[state=active]:font-semibold data-[state=active]:text-text";

/** specs/15 §3.5 (D-068): Meetings (transcripts the agents process) and Evidence (what completion is checked against). */
export function SourcesScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get("tab") === "evidence" ? "evidence" : "meetings";
  return (
    <>
      <PageHeader title="Sources" subtitle="Meeting transcripts the agents process, and the tracker tickets and documents completion is checked against. All fictional demo data." />
      <Tabs.Root value={tab} onValueChange={(v) => router.replace(v === "evidence" ? "/sources?tab=evidence" : "/sources", { scroll: false })}>
        <Tabs.List aria-label="Source types" className="mb-4 flex flex-wrap gap-1 border-b border-border">
          <Tabs.Trigger value="meetings" data-testid="tab-meetings" className={TAB_CLS}>Meetings ({sources.length})</Tabs.Trigger>
          <Tabs.Trigger value="evidence" data-testid="tab-evidence" className={TAB_CLS}>Evidence ({artifacts.length})</Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="meetings"><MeetingsTable /></Tabs.Content>
        <Tabs.Content value="evidence"><EvidenceList /></Tabs.Content>
      </Tabs.Root>
    </>
  );
}

const GROUPS: { id: "baseline" | "recorded" | "live"; title: string; intro: ReactNode }[] = [
  { id: "baseline", title: "Baseline — already tracked", intro: "The Overview starts from the commitments made in these earlier meetings and their history. Agents can search them as earlier meetings; they are not processed again." },
  { id: "recorded", title: "Demo runs — recorded", intro: "Watch the agents process these meetings in a run recorded from this app. Watching adds the suggestions in this browser; you can also run them live." },
  { id: "live", title: "Run live", intro: <LiveRunExplainer compact /> },
];
const groupOf = (src: Source) => (src.contextOnly ? "baseline" : recordedFor(src.id) ? "recorded" : "live");

/** specs/15 §3.5 (D-070): meetings grouped by their role in the demo. */
function MeetingsTable() {
  const s = useStore();
  // Recordings are made from the deployed app once the model key exists; until then say so (no promise the app can't keep).
  const missing = Object.keys(RECORDED_RUNS).filter((id) => RECORDED_RUNS[id]!.workflow === "extraction").some((id) => s.recordingBlocker(id) !== null);
  return (
    <div className="space-y-5">
      {GROUPS.map((g) => (
        <section key={g.id} data-testid={`group-${g.id}`}>
          <h2 className="text-[15px] font-semibold">{g.title}</h2>
          <div className="mb-2 mt-1 text-[13px] text-muted-text">{g.intro}{g.id === "recorded" && missing && <> <strong className="font-medium text-warning-text">The recordings are not available yet</strong> — they are made from this app once the organizer&apos;s model key is available; until then these meetings can be run live.</>}</div>
          <MeetingRows list={sources.filter((x) => groupOf(x) === g.id)} />
        </section>
      ))}
    </div>
  );
}

function MeetingRows({ list }: { list: Source[] }) {
  const s = useStore();
  const status = useSourceStatus();
  const sources = list;
  return (
    <>
      <div className="overflow-x-auto rounded-[12px] border border-border bg-surface">
        <table className="w-full table-fixed text-[13px]">
          <colgroup><col className="w-[26%]" /><col className="w-[13%]" /><col className="w-[12%]" /><col className="w-[19%]" /><col className="w-[18%]" /><col className="w-[12%]" /></colgroup>
          <thead className="bg-bg text-left text-[12px] text-muted-text">
            <tr><th className="px-3 py-2 font-medium">Meeting</th><th className="px-3 py-2 font-medium">Project</th><th className="px-3 py-2 font-medium">Date</th><th className="px-3 py-2 font-medium">Participants</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">Found</th></tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sources.map((src) => {
              const cands = s.eff.candidates.filter((c) => c.sourceId === src.id).length;
              const obs = s.eff.observations.filter((o) => o.sourceId === src.id).length;
              return (
                <tr key={src.id} className="hover:bg-bg">
                  <td className="px-3 py-2"><Link href={`/sources/${src.id}`} className="font-medium hover:underline">{src.title}</Link></td>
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

const VERSION_STATUS: Record<Artifact["versions"][number]["status"], { label: string; tone: "neutral" | "warning" | "success" }> = {
  draft: { label: "Draft", tone: "warning" }, in_review: { label: "In review", tone: "neutral" }, final: { label: "Final", tone: "success" },
};
// Linear-style ticket states (D-076).
const TICKET_STATE: Record<TicketState, { label: string; tone: "success" | "neutral" | "warning" | "info" }> = {
  backlog: { label: "Backlog", tone: "neutral" }, todo: { label: "Todo", tone: "neutral" }, in_progress: { label: "In Progress", tone: "info" },
  in_review: { label: "In Review", tone: "info" }, done: { label: "Done", tone: "success" }, canceled: { label: "Canceled", tone: "neutral" },
};
const StateChip = ({ state }: { state: TicketState }) => <Chip tone={TICKET_STATE[state].tone}>{TICKET_STATE[state].label}</Chip>;
/** Open and scroll to a document row from a ticket's link. */
const openDoc = (id: string) => {
  const el = document.querySelector<HTMLDetailsElement>(`[data-testid="evidence-${id}"]`);
  if (el) { el.open = true; el.scrollIntoView({ block: "center" }); }
};

/** An artifact as the Auditor's tools see it at the demo clock: later versions, shares and state changes are hidden. */
function asOf(a: Artifact, now: number) {
  const at = (iso: string) => new Date(iso).getTime() <= now;
  return {
    versions: a.versions.filter((v) => at(v.createdAt)),
    shares: a.shares.filter((x) => at(x.at)),
    states: (a.ticket?.stateHistory ?? []).filter((x) => at(x.at)),
    comments: (a.ticket?.comments ?? []).filter((x) => at(x.at)),
  };
}

/** specs/15 §3.5 Evidence tab (D-068): read-only mock document store and tracker, as of the demo clock. */
function EvidenceList() {
  const s = useStore();
  const now = new Date(s.now).getTime();
  const citedBy = (id: string) => [...new Set(s.eff.verifications
    .filter((v) => v.perCriterion.some((c) => c.evidence.some((e) => e.artifactId === id)))
    .map((v) => v.commitmentId))];
  const docs = artifacts.filter((a) => a.kind === "document");
  const tickets = artifacts.filter((a) => a.kind === "ticket");
  const cited = (id: string) => {
    const ids = citedBy(id);
    if (!ids.length) return null;
    return (
      <p className="mt-2 text-[12.5px]">Cited by {ids.map((cid, i) => (
        <span key={cid}>{i > 0 && ", "}<Link className="text-accent-text underline" href={`/commitments/${cid}`}>{s.eff.commitments.find((c) => c.id === cid)?.title ?? cid}</Link></span>
      ))}</p>
    );
  };
  return (
    <div data-testid="evidence-list" className="space-y-4">
      <p className="text-[13px] text-muted-text">Fictional issue tracker and document store. Work is tracked as tickets; documents are the deliverables linked from them. The Auditor treats a ticket marked Done as a claim and checks the linked document. A real deployment would connect the firm&apos;s tracker (Linear or Jira) and drive. Shown as of {fmtDateTime(s.now)}.</p>
      <Card title={<span className="inline-flex items-center gap-2"><Ticket className="size-4" aria-hidden />Issue tracker</span>} testId="evidence-tickets">
        <ul className="divide-y divide-border">
          {tickets.map((a) => {
            const v = asOf(a, now);
            const t = a.ticket!;
            const current = v.states.at(-1);
            const byId = (id: string) => artifacts.find((x) => x.id === id);
            return (
              <li key={a.id} className="py-2">
                <details data-testid={`evidence-${a.id}`} className="group">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1">
                    <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-open:rotate-90" aria-hidden />
                    <span className="font-mono text-[12px] text-muted-text">{t.key}</span>
                    <span className="font-medium">{a.title}</span>
                    {current ? <StateChip state={current.state} /> : <Chip>Not created yet</Chip>}
                    {t.labels.map((l) => <Chip key={l} tone={l === "blocked" ? "warning" : "neutral"}>{l === "blocked" ? "Blocked" : l.replace(/^./, (c) => c.toUpperCase())}</Chip>)}
                    <span className="text-[12.5px] text-muted-text">{projectById(a.projectId)?.name} · {t.assigneePersonId ? personName(t.assigneePersonId) : "Unassigned"}{t.dueDate ? ` · due ${fmtDay(t.dueDate)}` : ""}{t.links.length ? ` · ${t.links.length} linked doc${t.links.length === 1 ? "" : "s"}` : ""}</span>
                  </summary>
                  <div className="mt-2 space-y-2 pl-6 text-[13px]">
                    <p className="text-muted-text">{t.description}</p>
                    {t.blockedBy.length > 0 && <p><span className="font-medium">Blocked by:</span> {t.blockedBy.map((id) => { const b = byId(id); const st = b ? asOf(b, now).states.at(-1) : undefined; return <span key={id} className="inline-flex items-center gap-1.5">{b?.ticket?.key} {b?.title}{st && <StateChip state={st.state} />}</span>; })}</p>}
                    {t.links.length > 0 && <p><span className="font-medium">Linked:</span> {t.links.map((id, i) => <span key={id}>{i > 0 && ", "}<button type="button" className="text-accent-text underline" onClick={() => openDoc(id)}>{byId(id)?.title ?? id}</button></span>)}</p>}
                    <ol className="space-y-1">
                      {v.states.map((x, i) => <li key={i} className="flex flex-wrap items-center gap-2"><StateChip state={x.state} /><span className="text-[12px] text-muted-text">{fmtDateTime(x.at)}</span></li>)}
                    </ol>
                    {v.comments.map((c, i) => (
                      <div key={i} className="rounded-[8px] border border-border bg-bg px-3 py-2">
                        <span className="text-[12px] text-muted-text">{personName(c.authorPersonId)} · {fmtDateTime(c.at)}</span>
                        <p className="mt-0.5">{c.body}</p>
                      </div>
                    ))}
                    {cited(a.id)}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      </Card>
      <Card title={<span className="inline-flex items-center gap-2"><FileText className="size-4" aria-hidden />Documents</span>} testId="evidence-docs">
        <ul className="divide-y divide-border">
          {docs.map((a) => {
            const v = asOf(a, now);
            const latest = v.versions.at(-1);
            return (
              <li key={a.id} className="py-2">
                <details data-testid={`evidence-${a.id}`} className="group">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1">
                    <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-open:rotate-90" aria-hidden />
                    <span className="font-medium">{a.title}</span>
                    {latest ? <Chip tone={VERSION_STATUS[latest.status].tone}>v{latest.version} · {VERSION_STATUS[latest.status].label}</Chip> : <Chip>No versions yet</Chip>}
                    <span className="text-[12.5px] text-muted-text">{projectById(a.projectId)?.name} · {v.shares.length ? `Shared with ${[...new Set(v.shares.map((x) => personName(x.toPersonId) ?? x.toPersonId))].join(", ")}` : "Not shared"} · {v.versions.length} version{v.versions.length === 1 ? "" : "s"}</span>
                  </summary>
                  <div className="mt-2 space-y-2 pl-6 text-[13px]">
                    {v.versions.slice().reverse().map((ver) => (
                      <div key={ver.version} className="rounded-[8px] border border-border bg-bg px-3 py-2">
                        <div className="flex flex-wrap items-center gap-2"><strong>v{ver.version}</strong><Chip tone={VERSION_STATUS[ver.status].tone}>{VERSION_STATUS[ver.status].label}</Chip><span className="text-[12px] text-muted-text">{personName(ver.authorPersonId)} · {fmtDateTime(ver.createdAt)}</span></div>
                        <p className="mt-1 text-muted-text">{ver.excerpt}</p>
                      </div>
                    ))}
                    {v.shares.length > 0 && <p><span className="font-medium">Shares:</span> {v.shares.map((x) => `${personName(x.toPersonId) ?? x.toPersonId} (${fmtDateTime(x.at)})`).join(" · ")}</p>}
                    {cited(a.id)}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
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
  // D-071: the latest finished live run of this meeting in this browser can be replayed for free.
  const ownRun = (s.eff.processedSources[src.id] ?? []).map((rid) => s.overlay.runs[rid]).filter((r) => r?.mode === "live" && r.status !== "running").at(-1);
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
        actions={src.contextOnly ? <Chip>Baseline — tracked before the demo; searchable by agents, not processed again</Chip> : (
          <div data-testid="act-process" className="flex flex-wrap gap-2">
            {ownRun && <Link data-testid="act-watch-own" href={`/activity/${ownRun.id}?replay=1`} className="inline-flex min-h-8 items-center gap-1.5 rounded-[8px] border border-primary bg-primary px-3 py-1.5 text-[13px] font-medium text-white hover:bg-primary/90">Watch your run</Link>}
            {rec && <ReasonButton variant={ownRun ? "secondary" : "primary"} reason={s.recordingBlocker(rec)} onClick={() => void watch()}>Watch recorded run</ReasonButton>}
            <ReasonButton variant={rec || ownRun ? "secondary" : "primary"} reason={s.liveBlocker()} onClick={() => (processed ? setConfirm(true) : void runLive())}>{ownRun ? "Run live again" : "Run live"}</ReasonButton>
          </div>
        )} />
      {!src.contextOnly && <div className="mb-4"><LiveRunExplainer /></div>}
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
      <Modal open={confirm} onOpenChange={setConfirm} title="Run live again?" description={<>This uses one of today&apos;s live runs and real model budget, and may suggest duplicates of what you already have.{ownRun && <> Your earlier run is saved and can be watched for free.</>}</>}>
        <div className="flex justify-end gap-2">
          {ownRun ? <Link href={`/activity/${ownRun.id}?replay=1`} className="inline-flex min-h-8 items-center rounded-[8px] border border-border bg-surface px-3 py-1.5 text-[13px] font-medium hover:bg-bg" onClick={() => setConfirm(false)}>Watch your run instead</Link> : <Button onClick={() => setConfirm(false)}>Cancel</Button>}
          <Button variant="danger" onClick={() => void runLive()}>Run live again</Button>
        </div>
      </Modal>
    </>
  );
}
