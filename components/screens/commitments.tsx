"use client";
// specs/15 §3.3–3.4 — Commitments list (filters, metric drill-down) and the detail drawer.
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { deadlineEnd } from "@/lib/engines/dates";
import { allowedTransitions } from "@/lib/engines/lifecycle";
import type { Metrics } from "@/lib/engines/metrics";
import { SEVERITY_ORDER, type Commitment, type CommitmentState, type VerdictValue } from "@/lib/schemas";
import { useStore } from "@/lib/client/store";
import { artifacts, clientById, people, projectById, projects, recordedFor, sourceById } from "@/lib/client/data";
import { fmtDateTime, fmtDeadline, isClientPerson, ownerName, personName, STATE } from "@/lib/client/format";
import { EvidenceQuote } from "../evidence";
import { TicketKeyChip, TrackerPanel } from "../tracker";
import { Button, Card, Chip, Empty, Field, inputCls, Modal, PageHeader, ReasonButton, RiskChip, StateChip } from "../ui";
import { AgentAvatar, CommitmentAgents, agentsForCommitment } from "../agents";
import { commitmentContributions } from "@/lib/client/contributions";
import { AGENT } from "@/lib/client/format";

const METRIC_LABEL: Record<string, string> = {
  open: "Open", dueSoon: "Due soon", overdue: "Overdue", doneWithoutProof: "Done without proof", verifiedThisWeek: "Verified this week", owedByClients: "Owed by clients",
};

export function CommitmentsScreen({ openId }: { openId?: string }) {
  const s = useStore();
  const params = useSearchParams();
  const router = useRouter();
  const metric = params.get("metric");
  const f = { state: params.get("state") ?? "", owner: params.get("owner") ?? "", project: params.get("project") ?? "", owedBy: params.get("owedBy") ?? "", risk: params.get("risk") ?? "" };
  const setFilter = (k: string, v: string) => {
    const q = new URLSearchParams(params.toString());
    if (v) q.set(k, v); else q.delete(k);
    router.replace(`/commitments?${q}`, { scroll: false });
  };
  const ids = metric && metric in s.metrics ? new Set((s.metrics[metric as keyof Omit<Metrics, "headline">] as { recordIds: string[] }).recordIds) : null;
  const rows = s.eff.commitments
    .filter((c) => !ids || ids.has(c.id))
    .filter((c) => (!f.state || c.state === f.state) && (!f.owner || c.owner.personId === f.owner) && (!f.project || c.projectId === f.project) && (!f.owedBy || c.owedBy === f.owedBy))
    .map((c) => ({ c, r: s.risk(c) }))
    .filter(({ r }) => !f.risk || r.level === f.risk)
    .sort((a, b) => (b.r.level ? SEVERITY_ORDER[b.r.level] : 0) - (a.r.level ? SEVERITY_ORDER[a.r.level] : 0)
      || (deadlineEnd(a.c.deadline) ?? "9").localeCompare(deadlineEnd(b.c.deadline) ?? "9") || a.c.title.localeCompare(b.c.title));
  const open = openId ? s.eff.commitments.find((c) => c.id === openId) : undefined;
  const sel = "rounded-[8px] border border-muted/60 bg-surface px-2 py-1.5 text-[13px]";

  return (
    <>
      <PageHeader title="Commitments" subtitle="Confirmed commitments with owners, deadlines, state and risk." />
      <div data-testid="filters" className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filters">
        <select aria-label="State" className={sel} value={f.state} onChange={(e) => setFilter("state", e.target.value)}><option value="">All states</option>{Object.entries(STATE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select aria-label="Owner" className={sel} value={f.owner} onChange={(e) => setFilter("owner", e.target.value)}><option value="">All owners</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <select aria-label="Project" className={sel} value={f.project} onChange={(e) => setFilter("project", e.target.value)}><option value="">All projects</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <select aria-label="Owed by" className={sel} value={f.owedBy} onChange={(e) => setFilter("owedBy", e.target.value)}><option value="">Owed by anyone</option><option value="firm">Owed by the firm</option><option value="client">Owed by clients</option></select>
        <select aria-label="Risk" className={sel} value={f.risk} onChange={(e) => setFilter("risk", e.target.value)}><option value="">Any risk</option><option value="high">High risk</option><option value="medium">At risk</option><option value="low">Watch</option></select>
      </div>
      {metric && METRIC_LABEL[metric] && (
        <div data-testid="metric-banner" className="mb-3 flex items-center justify-between rounded-[8px] border border-accent/30 bg-accent-soft px-3 py-2 text-[13px]">
          <span>Showing: <strong>{METRIC_LABEL[metric]}</strong> ({rows.length})</span>
          <Button variant="ghost" onClick={() => setFilter("metric", "")}>Show all</Button>
        </div>
      )}
      {rows.length === 0 ? <Empty>No commitments match these filters.</Empty> : (
        <>
          <table data-testid="commit-table" className="hidden w-full overflow-hidden rounded-[12px] border border-border bg-surface text-[13px] lg:table">
            <thead className="bg-bg text-left text-[12px] text-muted-text">
              <tr><th className="px-3 py-2 font-medium">Commitment</th><th className="px-3 py-2 font-medium">Owner</th><th className="px-3 py-2 font-medium">Project / client</th><th className="px-3 py-2 font-medium">Due</th><th className="px-3 py-2 font-medium">State</th><th className="px-3 py-2 font-medium">Risk</th><th className="px-3 py-2 font-medium">Source</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map(({ c, r }) => {
                const p = projectById(c.projectId);
                const src = c.evidence[0] ? sourceById(c.evidence[0].sourceId) : undefined;
                return (
                  <tr key={c.id} className="hover:bg-bg">
                    <td className="px-3 py-2"><span className="flex items-center justify-between gap-2"><Link id={`row-${c.id}`} href={`/commitments/${c.id}`} className="font-medium hover:underline">{c.title}</Link><span className="flex items-center gap-2"><TicketKeyChip artifactId={c.trackerRef} now={s.now} /><CommitmentAgents eff={s.eff} c={c} /></span></span></td>
                    <td className="px-3 py-2">{ownerName(c.owner) ?? <span className="text-critical-text">No owner</span>}{c.owner.personId && isClientPerson(c.owner.personId) && <> <Chip tone="info">client</Chip></>}</td>
                    <td className="px-3 py-2">{p?.name} · {p && clientById(p.clientId)?.name}</td>
                    <td className="px-3 py-2" title={c.deadline.phrase ?? undefined}>{fmtDeadline(c.deadline)}</td>
                    <td className="px-3 py-2"><StateChip state={c.state} /></td>
                    <td className="px-3 py-2"><RiskChip level={r.level} count={r.flags.length} /></td>
                    <td className="px-3 py-2 text-muted-text">{src?.title ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <ul className="space-y-2 lg:hidden">
            {rows.map(({ c, r }) => (
              <li key={c.id} className="rounded-[10px] border border-border bg-surface p-3">
                <Link href={`/commitments/${c.id}`} className="font-medium hover:underline">{c.title}</Link>
                <p className="text-[12.5px] text-muted-text">{ownerName(c.owner) ?? "No owner"} · due {fmtDeadline(c.deadline)}</p>
                <div className="mt-1 flex items-center gap-1"><StateChip state={c.state} /><RiskChip level={r.level} /><TicketKeyChip artifactId={c.trackerRef} now={s.now} /><span className="ml-auto"><CommitmentAgents eff={s.eff} c={c} /></span></div>
              </li>
            ))}
          </ul>
        </>
      )}
      {openId && (
        <Dialog.Root open onOpenChange={(o) => { if (!o) { router.push(`/commitments${params.toString() ? `?${params}` : ""}`, { scroll: false }); setTimeout(() => document.getElementById(`row-${openId}`)?.focus(), 50); } }}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-primary/30" />
            <Dialog.Content data-testid="commit-drawer" className="fixed inset-y-0 right-0 z-50 w-full overflow-y-auto border-l border-border bg-bg shadow-xl lg:w-[min(760px,70vw)]">
              <Dialog.Close aria-label="Close" className="absolute right-3 top-3 inline-flex size-9 items-center justify-center rounded-[8px] hover:bg-surface"><X className="size-4" aria-hidden /></Dialog.Close>
              {open ? <CommitmentDetail c={open} /> : <div className="p-6"><Dialog.Title className="text-[17px] font-semibold">Not found</Dialog.Title><p className="mt-2">This commitment does not exist. <Link href="/commitments" className="underline">Back to commitments</Link></p></div>}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </>
  );
}

const ACTION_LABEL: Partial<Record<CommitmentState, string>> = { in_progress: "Start / resume", blocked: "Mark blocked", done_reported: "Mark done (reported)", cancelled: "Cancel" };

function CommitmentDetail({ c }: { c: Commitment }) {
  const s = useStore();
  const router = useRouter();
  const r = s.risk(c);
  const [form, setForm] = useState<null | CommitmentState | "edit" | "attest" | "override">(null);
  const [error, setError] = useState<string | null>(null);
  const verifs = s.eff.verifications.filter((v) => v.commitmentId === c.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const latest = verifs[0];
  const runs = Object.values(s.overlay.runs).filter((x) => x.subjectId === c.id);
  const audit = s.eff.audit.filter((a) => a.subjectId === c.id || (a.after as { commitmentId?: string } | null)?.commitmentId === c.id || verifs.some((v) => v.id === a.subjectId)).reverse();
  const rec = recordedFor(c.id);
  const canVerify = c.state === "done_reported" || c.state === "disputed";
  const done = (e: string | null) => { setError(e); if (!e) setForm(null); };
  // A recorded verification is used when one exists and hasn't been applied yet; otherwise a live run.
  const recUsable = rec !== null && !s.overlay.appliedRecordedRuns.includes(rec) && s.recordingBlocker(rec) === null;
  const verifyReason = !canVerify ? "Verification starts once the owner reports it done: use Actions → Mark done (reported) first."
    : recUsable || s.liveBlocker() === null ? null
    : rec && s.overlay.appliedRecordedRuns.includes(rec) ? `The recorded verification has already been played. To verify again, run it live: ${s.liveBlocker()}`
    : rec ? `${s.recordingBlocker(rec)} ${s.liveBlocker()} Meanwhile you can record an attestation.`
    : `${s.liveBlocker()} Meanwhile you can record an attestation.`;
  const verify = async () => {
    if (recUsable) { const id = await s.playRecorded(rec!); if (id) router.push(`/activity/${id}`); return; }
    const id = await s.startLive({ workflow: "verification", commitment: c });
    if (id) router.push(`/activity/${id}`);
  };

  return (
    <div className="space-y-4 p-5 pt-12">
      <header>
        <Dialog.Title className="text-[22px] font-semibold">{c.title}</Dialog.Title>
        <div className="mt-2 flex flex-wrap gap-1.5"><StateChip state={c.state} attested={latest?.method === "manager_attestation"} /><RiskChip level={r.level} count={r.flags.length} />{c.owedBy === "client" && <Chip tone="info">Owed by the client</Chip>}</div>
        {c.stateReason && <p className="mt-1 text-[13px] text-muted-text">{c.stateReason}</p>}
        <WorkedOnBy agents={agentsForCommitment(s.eff, c)} notes={commitmentContributions(c, s.eff)} />
      </header>

      <Card title="What was promised">
        <p className="mb-2 text-[13.5px]">{c.description}</p>
        {c.evidence.filter((e) => e.kind === "statement").map((e, i) => <EvidenceQuote key={i} ev={e} />)}
        {c.condition && <p className="mt-2 text-[13px]"><Chip tone="warning">Conditional</Chip> {c.condition.text}</p>}
      </Card>

      <Card title="Owner & deadline" action={<Button onClick={() => setForm("edit")}>Edit</Button>}>
        <dl className="grid gap-2 text-[13.5px] sm:grid-cols-2">
          <div><dt className="text-muted-text">Owner</dt><dd>{ownerName(c.owner) ?? <span className="text-critical-text">No owner</span>}</dd></div>
          <div><dt className="text-muted-text">Delivered to</dt><dd>{personName(c.counterpartyPersonId) ?? "—"}</dd></div>
          <div><dt className="text-muted-text">Deadline</dt><dd>{c.deadline.phrase && <>&ldquo;{c.deadline.phrase}&rdquo; → </>}{fmtDeadline(c.deadline)}</dd></div>
          <div><dt className="text-muted-text">Rescheduled</dt><dd>{c.rescheduleCount} time{c.rescheduleCount === 1 ? "" : "s"}</dd></div>
        </dl>
      </Card>

      <TrackerPanel artifactId={c.trackerRef} now={s.now} />
      <Card title="Completion criteria"><ul className="list-disc pl-5 text-[13.5px]">{c.completionCriteria.map((x) => <li key={x}>{x}</li>)}</ul></Card>

      <Card title="Risk">{r.flags.length === 0 ? <p className="text-[13.5px] text-muted-text">No risk flags.</p> : <ul className="space-y-1 text-[13.5px]">{r.flags.map((f) => <li key={f.rule}><RiskChip level={f.severity} /> {f.reason}</li>)}</ul>}</Card>

      <Card title="Actions" testId="state-actions">
        <div className="flex flex-wrap gap-2">
          {allowedTransitions(c.state).map((to) => (
            <Button key={to} variant={to === "cancelled" ? "danger" : "secondary"} onClick={() => {
              if (to === "in_progress" && c.state !== "verified" && c.state !== "disputed") done(s.commitmentTransition(c.id, to, {}));
              else setForm(to);
            }}>{c.state === "verified" && to === "in_progress" ? "Reopen" : c.state === "disputed" && to === "in_progress" ? "Resolve as not done" : ACTION_LABEL[to] ?? STATE[to]}</Button>
          ))}
          {allowedTransitions(c.state).length === 0 && <p className="text-[13px] text-muted-text">No further changes are allowed in this state.</p>}
        </div>
        {error && <p role="alert" className="mt-2 text-[13px] text-critical-text">{error}</p>}
      </Card>

      <Card title="Verification" testId="verify-panel">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <ReasonButton data-testid="act-verify" variant="primary" reason={verifyReason} onClick={() => void verify()}>Verify with agents</ReasonButton>
          <ReasonButton data-testid="act-attest" reason={canVerify ? null : "You can record an attestation once the owner reports it done."} onClick={() => setForm("attest")}>Record attestation</ReasonButton>
        </div>
        {!latest ? <p className="text-[13.5px] text-muted-text">No verification yet.</p> : (
          <div className="space-y-2 text-[13.5px]">
            <p><VerdictChip v={latest.overrideVerdict ?? latest.verdict} /> {latest.method === "manager_attestation" ? `Attested by the manager: “${latest.attestationNote}”` : latest.rationale} {latest.decision === "pending" && <Chip tone="violet">Awaiting your decision</Chip>}{latest.decision === "overridden" && <Chip>Overridden: {latest.overrideReason}</Chip>}</p>
            {latest.method === "artifact_check" && (
              <table className="w-full text-[12.5px]">
                <thead className="text-left text-muted-text"><tr><th className="py-1 font-medium">Criterion</th><th className="py-1 font-medium">Status</th><th className="py-1 font-medium">Evidence</th></tr></thead>
                <tbody className="divide-y divide-border">
                  {latest.perCriterion.map((p) => (
                    <tr key={p.criterion}>
                      <td className="py-1 pr-2">{p.criterion}</td>
                      <td className="py-1 pr-2">{p.status === "met" ? "Met" : p.status === "not_met" ? "No completion evidence found." : p.status === "conflicting" ? "Conflicting" : "Unknown"}</td>
                      <td className="py-1">{p.evidence.length === 0 ? "—" : p.evidence.map((e, i) => {
                        const a = artifacts.find((x) => x.id === e.artifactId);
                        const v = a?.versions.find((x) => x.version === e.version);
                        return <span key={i} className="block">{a?.ticket && <span className="font-mono text-[12px] text-muted-text">{a.ticket.key} </span>}{a?.title ?? e.artifactId}{e.version && ` · v${e.version}`}{v && ` (${v.status.replace("_", " ")})`}{e.shareAt && ` · shared ${fmtDateTime(e.shareAt)}`}{e.ticketState && ` · ${e.ticketState.replace(/_/g, " ")}`}</span>;
                      })}<span className="block text-muted-text">{p.note}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {latest.decision === "pending" && (
              <div className="flex gap-2">
                <Button data-testid="act-accept" variant="primary" onClick={() => done(s.decide(latest.id, { type: "accept" }))}>Accept verdict</Button>
                <Button data-testid="act-override" onClick={() => setForm("override")}>Override</Button>
              </div>
            )}
          </div>
        )}
      </Card>

      <Card title="Timeline">
        {audit.length === 0 ? <p className="text-[13px] text-muted-text">No changes yet.</p> : (
          <ol className="space-y-1 text-[12.5px]">{audit.map((a) => <li key={a.id}><span className="text-muted-text">{fmtDateTime(a.atDemo)} · {a.actor === "manager" ? "You" : a.actor === "system" ? "System" : a.actor}</span> — {a.action.replace(/_/g, " ")}{a.after && "state" in a.after ? ` → ${STATE[a.after.state as CommitmentState] ?? a.after.state}` : ""}{a.reason ? ` (${a.reason})` : ""}</li>)}</ol>
        )}
      </Card>

      {runs.length > 0 && (
        <details className="rounded-[12px] border border-border bg-surface p-4"><summary className="cursor-pointer text-[15px] font-semibold">Agent runs</summary>
          <ul className="mt-2 text-[13px]">{runs.map((x) => <li key={x.id}><Link className="text-accent-text underline" href={`/activity/${x.id}`}>{x.mode === "recorded" ? "Recorded" : "Live"} verification · {x.status}</Link></li>)}</ul>
        </details>
      )}

      <TransitionForm c={c} to={form && form !== "edit" && form !== "attest" && form !== "override" ? form : null} onClose={() => setForm(null)} onDone={done} />
      <EditForm c={c} open={form === "edit"} onClose={() => setForm(null)} onDone={done} />
      <Modal open={form === "attest"} onOpenChange={(o) => !o && setForm(null)} title="Record attestation" description="Use this when you have seen the deliverable yourself. It verifies the commitment with you as the evidence.">
        <NoteForm label="What did you see? (required)" cta="Record attestation" onSubmit={(note) => done(s.attest(c.id, note))} />
      </Modal>
      {latest && (
        <Modal open={form === "override"} onOpenChange={(o) => !o && setForm(null)} title="Override the verdict">
          <OverrideForm onSubmit={(v, reason) => done(s.decide(latest.id, { type: "override", overrideVerdict: v, reason }))} />
        </Modal>
      )}
    </div>
  );
}

function VerdictChip({ v }: { v: VerdictValue }) {
  const map: Record<VerdictValue, [Parameters<typeof Chip>[0]["tone"], string]> = { verified: ["success", "Verified"], not_verified: ["warning", "No completion evidence"], conflicting: ["critical", "Conflicting evidence"], needs_human_review: ["violet", "Needs your review"] };
  return <Chip tone={map[v][0]}>{map[v][1]}</Chip>;
}

function NoteForm({ label, cta, onSubmit, max = 600 }: { label: string; cta: string; onSubmit: (v: string) => void; max?: number }) {
  const [v, setV] = useState("");
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (v.trim()) onSubmit(v.trim()); }}>
      <Field label={label}><textarea className={inputCls} rows={3} value={v} onChange={(e) => setV(e.target.value)} maxLength={max} required /></Field>
      <div className="flex justify-end"><Button type="submit" variant="primary" disabled={!v.trim()}>{cta}</Button></div>
    </form>
  );
}

function OverrideForm({ onSubmit }: { onSubmit: (v: VerdictValue, reason: string) => void }) {
  const [v, setV] = useState<VerdictValue>("verified");
  const [reason, setReason] = useState("");
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (reason.trim()) onSubmit(v, reason.trim()); }}>
      <Field label="Your verdict"><select className={inputCls} value={v} onChange={(e) => setV(e.target.value as VerdictValue)}><option value="verified">Verified</option><option value="not_verified">Not verified</option><option value="conflicting">Conflicting</option></select></Field>
      <Field label="Reason (required)"><textarea className={inputCls} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} required /></Field>
      <div className="flex justify-end"><Button type="submit" variant="primary" disabled={!reason.trim()}>Override</Button></div>
    </form>
  );
}

function TransitionForm({ c, to, onClose, onDone }: { c: Commitment; to: CommitmentState | null; onClose: () => void; onDone: (e: string | null) => void }) {
  const s = useStore();
  const [reportedBy, setReportedBy] = useState(c.owner.personId ?? "");
  const internal = people.filter((p) => p.organisation === "internal" || p.id === c.owner.personId);
  if (!to) return null;
  const title = to === "done_reported" ? "Record a done report" : to === "blocked" ? "Mark blocked" : to === "cancelled" ? "Cancel commitment" : "Change state";
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={title}>
      {to === "done_reported" ? (
        <div className="space-y-3">
          <Field label="Who reported it done"><select className={inputCls} value={reportedBy} onChange={(e) => setReportedBy(e.target.value)}>{internal.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <NoteForm label="Their note (required)" cta="Record done report" max={200} onSubmit={(note) => onDone(s.commitmentTransition(c.id, to, { doneReport: { reportedBy, note, at: s.now } }))} />
        </div>
      ) : <NoteForm label="Reason (required)" cta={title} max={200} onSubmit={(reason) => onDone(s.commitmentTransition(c.id, to, { reason }))} />}
    </Modal>
  );
}

function EditForm({ c, open, onClose, onDone }: { c: Commitment; open: boolean; onClose: () => void; onDone: (e: string | null) => void }) {
  const s = useStore();
  const [owner, setOwner] = useState(c.owner.personId ?? "");
  const [date, setDate] = useState(c.deadline.date ?? "");
  const [reason, setReason] = useState("");
  const save = () => onDone(s.commitmentEdit(c.id, {
    reason,
    owner: { personId: owner || null, teamId: owner ? null : c.owner.teamId },
    deadline: date && date !== c.deadline.date ? { ...c.deadline, date, precision: "date", time: null, daypart: null, basis: "explicit", certainty: "high", alternatives: [], unresolvedReason: null } : undefined,
  }));
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Edit owner and deadline">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (reason.trim()) save(); }}>
        <Field label="Owner"><select className={inputCls} value={owner} onChange={(e) => setOwner(e.target.value)}><option value="">Unresolved</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <Field label="Deadline"><input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Reason (required)"><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} required /></Field>
        <div className="flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" disabled={!reason.trim()}>Save</Button></div>
      </form>
    </Modal>
  );
}


/** specs/15 §3.4 — the agents that worked on this commitment, or why there are none. */
function WorkedOnBy({ agents, notes }: { agents: ReturnType<typeof agentsForCommitment>; notes: ReturnType<typeof commitmentContributions> }) {
  if (agents.length === 0) {
    return <p data-testid="agent-tags" data-agents="" className="mt-3 text-[13px] text-muted-text">Worked on by — tracked before the demo; no agent has worked on it yet.</p>;
  }
  return (
    <div data-testid="agent-tags" data-agents={agents.join(" ")} className="mt-3 rounded-[10px] border border-border bg-bg px-3 py-2 text-[13px]">
      <p className="mb-1 text-[12px] font-medium uppercase tracking-wide text-muted-text">Worked on by</p>
      <ul className="space-y-1.5">
        {agents.map((a) => (
          <li key={a} className="flex items-start gap-2">
            <AgentAvatar agent={a} size="xs" className="mt-px" />
            <span><span className="font-medium">{AGENT[a]}</span>{notes[a] && <span className="text-muted-text"> — {notes[a]}</span>}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
