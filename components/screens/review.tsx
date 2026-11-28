"use client";
// specs/15 §3.2 — Review queue and candidate card.
import * as Tabs from "@radix-ui/react-tabs";
import { ArrowLeft, CheckSquare, CircleHelp, Copy, ShieldAlert, ShieldCheck, ShieldX, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { DateTime } from "luxon";
import type { AgentId, Candidate, Certainty, Deadline, Draft } from "@/lib/schemas";
import { useStore } from "@/lib/client/store";
import { people, personById, projectById, sourceById } from "@/lib/client/data";
import { fmtDay, fmtDeadline, isClientPerson, ownerName, personName, randomId, REVIEW_REASON, SPEECH_ACT } from "@/lib/client/format";
import { EvidenceQuote } from "../evidence";
import { Button, CandidateChip, Chip, cx, Empty, Field, inputCls, Modal, PageHeader, Select } from "../ui";
import { AgentName, AgentStack, agentsForCandidate } from "../agents";
import { candidateContributions } from "@/lib/client/contributions";

const TABS = [
  { id: "pending", label: "Awaiting review", match: (c: Candidate) => c.status === "pending_review", testId: "tab-pending" },
  { id: "clarify", label: "Needs clarification", match: (c: Candidate) => c.status === "needs_clarification", testId: "tab-clarify" },
  { id: "cleared", label: "Cleared by the Challenger", match: (c: Candidate) => c.status === "cleared", testId: "tab-cleared" },
  { id: "decided", label: "Decided", match: (c: Candidate) => ["confirmed", "rejected", "duplicate"].includes(c.status), testId: "tab-decided" },
] as const;

export function ReviewScreen() {
  const { eff } = useStore();
  const params = useSearchParams();
  const router = useRouter();
  const tab = (params.get("tab") as (typeof TABS)[number]["id"]) ?? "pending";
  const selectedId = params.get("candidate");
  const current = TABS.find((t) => t.id === tab) ?? TABS[0];
  const items = eff.candidates.filter(current.match).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  const selected = eff.candidates.find((c) => c.id === selectedId) ?? items[0];
  const go = (q: Record<string, string>) => router.replace(`/review?${new URLSearchParams({ tab, ...(selected ? { candidate: selected.id } : {}), ...q })}`, { scroll: false });

  return (
    <>
      <PageHeader title="Review queue" subtitle="Suggested by agents. Nothing becomes a commitment until you confirm it." />
      <Tabs.Root value={current.id} onValueChange={(v) => router.replace(`/review?tab=${v}`, { scroll: false })}>
        <Tabs.List aria-label="Review tabs" className="mb-4 flex flex-wrap gap-1 border-b border-border">
          {TABS.map((t) => (
            <Tabs.Trigger key={t.id} value={t.id} data-testid={t.testId}
              className="-mb-px border-b-2 border-transparent px-3 py-2 text-[13.5px] text-muted-text data-[state=active]:border-accent data-[state=active]:font-semibold data-[state=active]:text-text">
              {t.label} ({eff.candidates.filter(t.match).length})
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      </Tabs.Root>
      {items.length === 0 ? (
        <Empty>{current.id === "pending" ? "Nothing waiting for review. Process a meeting from Sources to find commitments." : "Nothing here."}</Empty>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(260px,340px)_1fr]">
          <ul data-testid="review-list" className={cx("space-y-2", selectedId && "hidden lg:block")} aria-label="Candidates">
            {items.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => go({ candidate: c.id })} aria-current={selected?.id === c.id}
                  className={cx("w-full rounded-[10px] border bg-surface p-3 text-left hover:border-accent/40", selected?.id === c.id ? "border-accent" : "border-border")}>
                  <div className="font-medium">{c.title}</div>
                  <div className="mt-1 flex flex-wrap gap-1">{c.reviewReasons.slice(0, 3).map((r) => <Chip key={r} tone="warning">{REVIEW_REASON[r]}</Chip>)}</div>
                  <div className="mt-1 text-[12px] text-muted-text">{sourceById(c.sourceId)?.title} · {fmtDay(c.createdAt)}</div>
                </button>
              </li>
            ))}
          </ul>
          <div data-testid="review-detail" className={cx(!selectedId && "hidden lg:block")}>
            {selected && (
              <>
                <Button variant="ghost" className="mb-2 lg:hidden" onClick={() => router.replace(`/review?tab=${tab}`)}><ArrowLeft className="size-4" aria-hidden /> Back to list</Button>
                <CandidateCard c={selected} />
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/** specs/15 §3.2 (D-089): the answer in strong text; the agent's reasoning separately, below it. */
function ownerAnswer(c: Candidate) {
  const o = c.ownerProposal;
  if (o.ambiguousBetween.length > 0) return `${o.ambiguousBetween.map((id) => personName(id)).join(" or ")}?`;
  return ownerName(o.owner) ?? "Not resolved";
}
function ownerReason(c: Candidate): string | null {
  const o = c.ownerProposal;
  if (o.ambiguousBetween.length > 0) return `The name matches more than one person: ${o.ambiguousBetween.map((id) => personName(id)).join(" and ")}.`;
  if (!ownerName(o.owner)) return o.unresolvedReason ?? "No owner was stated.";
  return o.basis ? `Basis: ${o.basis.replace(/_/g, " ")}.` : null;
}

const CERTAINTY_TONE = { high: "success", medium: "neutral", low: "warning" } as const;

function Panel({ label, by, children, testId, className }: { label: string; by?: ReactNode; children: ReactNode; testId?: string; className?: string }) {
  return (
    <section data-testid={testId} className={cx("rounded-[8px] border border-border bg-bg/50 p-3", className)}>
      <header className="mb-2 flex min-h-[26px] flex-wrap items-center justify-between gap-2">
        <h3 className="text-[11.5px] font-semibold uppercase tracking-wide text-muted-text">{label}</h3>{by}
      </header>
      {children}
    </section>
  );
}

function Answer({ value, unresolved, extra, certainty }: { value: string; unresolved: boolean; extra?: ReactNode; certainty: Certainty }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className={cx("text-[15px] font-semibold leading-snug", unresolved && "inline-flex items-center gap-1.5 text-warning-text")}>
        {unresolved && <CircleHelp className="size-4" aria-hidden />}{value}
      </span>
      {extra}
      <Chip tone={CERTAINTY_TONE[certainty]}>{certainty} certainty</Chip>
    </div>
  );
}

const Why = ({ children }: { children: ReactNode }) => <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-text">{children}</p>;

const CHALLENGE = {
  uphold: { label: "Upheld", icon: ShieldCheck, text: "text-success-text" },
  flag: { label: "Flagged for a closer look", icon: ShieldAlert, text: "text-warning-text" },
  reject: { label: "Challenger says this is not a commitment", icon: ShieldX, text: "text-critical-text" },
} as const;

function ChallengePanel({ c, by }: { c: Candidate; by: ReactNode }) {
  const ch = c.challenge;
  if (!ch) return <Panel label="Challenge" by={by}><p className="text-[13.5px] text-muted-text">Not challenged.</p></Panel>;
  const v = CHALLENGE[ch.verdict];
  const problems = ch.issues.map((i) => i.problem).filter(Boolean);
  return (
    <Panel label="Challenge" by={by} testId="cand-challenge">
      <p className={cx("flex items-center gap-1.5 text-[14px] font-semibold", v.text)}><v.icon className="size-4" aria-hidden />{v.label}</p>
      {problems.length > 0
        ? <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13.5px] leading-relaxed marker:text-muted-text">{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
        : ch.reason && <p className="mt-1.5 text-[13.5px] leading-relaxed">{ch.reason}</p>}
      {problems.length > 0 && ch.reason && !problems.includes(ch.reason) && <Why>{ch.reason}</Why>}
      {ch.evidence.length > 0 && (
        <div className="mt-2 space-y-1">
          {ch.evidence.map((e, i) => "quote" in e
            ? <blockquote key={i} className="border-l-2 border-border pl-2.5 text-[13px] italic text-muted-text">&ldquo;{e.quote}&rdquo;</blockquote>
            : <p key={i} className="text-[13px]">See <Link className="text-accent-text underline" href={`/commitments/${e.commitmentId}`}>{e.commitmentId}</Link></p>)}
        </div>
      )}
    </Panel>
  );
}

export function CandidateCard({ c }: { c: Candidate }) {
  const s = useStore();
  const [dialog, setDialog] = useState<null | "edit" | "reject" | "clarify" | "duplicate">(null);
  const [error, setError] = useState<string | null>(null);
  const src = sourceById(c.sourceId);
  const statement = c.evidence[0]!;
  const extra = c.evidence.slice(1).filter((e) => e.segmentId !== statement.segmentId || e.kind === "acceptance");
  const act = (fn: () => string | null) => { const e = fn(); setError(e); if (!e) setDialog(null); };
  const draft = c.clarification?.draftId ? s.eff.drafts.find((d) => d.id === c.clarification!.draftId) : undefined;
  const open = c.status === "pending_review" || c.status === "needs_clarification";
  const agents = agentsForCandidate(s.eff, c);
  // specs/15 §3.2 (D-091): which agent proposed the field, as a small chip at the right of the panel header.
  const by = (a: AgentId) => agents.includes(a) && (
    <span className="inline-flex items-center rounded-full border border-border bg-surface py-0.5 pl-0.5 pr-2.5 text-[12px] text-muted-text">
      <AgentName agent={a} className="gap-1.5 [&_.font-medium]:text-text" />
    </span>
  );

  return (
    <article data-testid={`cand-${c.id}`} className="space-y-4 rounded-[8px] border border-border bg-surface p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[17px] font-semibold">{c.title}</h2>
          <p className="text-[12.5px] text-muted-text">
            <span className="inline-flex items-center gap-1.5 align-middle"><Chip tone="violet" icon={<Sparkles className="size-3.5" aria-hidden />}>Suggested by agents</Chip><AgentStack agents={agents} notes={candidateContributions(c, s.eff.drafts)} /></span>{" "}
            {src && <Link href={`/sources/${src.id}`} className="underline">{src.title} · {fmtDay(src.startedAt)}</Link>}
          </p>
        </div>
        <CandidateChip status={c.status} />
      </header>

      <div className="flex flex-wrap gap-1.5" data-testid="cand-chips">
        <Chip tone="accent">{SPEECH_ACT[c.speechAct]}</Chip>
        {c.condition && <Chip tone="warning">Conditional: {c.condition.text}</Chip>}
        {c.trigger && <Chip tone="info">Starts when: {c.trigger.text}</Chip>}
        {c.acceptance.status === "implied" && <Chip>Acceptance: implied</Chip>}
        {c.acceptance.status === "not_evidenced" && <Chip tone="warning">Acceptance: not evidenced</Chip>}
        {c.reviewReasons.map((r) => <Chip key={r} tone="warning">{REVIEW_REASON[r]}</Chip>)}
      </div>

      <EvidenceQuote ev={statement} label="What was said" />
      {extra.map((e, i) => <EvidenceQuote key={i} ev={e} label={e.kind === "acceptance" ? "Acceptance" : e.kind === "condition" ? "Condition" : e.kind === "owner" ? "Owner evidence" : e.kind === "deadline" ? "Deadline evidence" : "Evidence"} />)}

      <div className="grid gap-3 sm:grid-cols-2">
        <Panel label="Owner" by={by("ownership")} testId="cand-owner">
          <Answer value={ownerAnswer(c)} unresolved={!c.ownerProposal.owner.personId && !c.ownerProposal.owner.teamId}
            extra={c.ownerProposal.owner.personId && isClientPerson(c.ownerProposal.owner.personId) ? <Chip tone="info">client</Chip> : null}
            certainty={c.fieldCertainty.owner} />
          {ownerReason(c) && <Why>{ownerReason(c)}</Why>}
          <dl className="mt-2.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 border-t border-border pt-2 text-[12.5px]">
            <dt className="text-muted-text">Owed to</dt><dd>{personName(c.counterpartyPersonId) ?? "Not named"}</dd>
            <dt className="text-muted-text">Owed by</dt><dd>{c.owedBy === "client" ? "The client" : "The firm"}</dd>
          </dl>
        </Panel>
        <Panel label="Deadline" by={by("deadline")} testId="cand-deadline">
          <Answer value={c.deadlineProposal.date ? fmtDeadline(c.deadlineProposal) : c.deadlineProposal.phrase ? "Not resolved" : "No deadline"}
            unresolved={!c.deadlineProposal.date} extra={c.deadlineProposal.date ? <span className="text-[12px] text-muted-text">PKT</span> : null}
            certainty={c.fieldCertainty.deadline} />
          {c.deadlineProposal.phrase && <p className="mt-1.5 text-[12.5px]"><span className="text-muted-text">Said: </span>&ldquo;{c.deadlineProposal.phrase}&rdquo;</p>}
          {!c.deadlineProposal.date && c.deadlineProposal.unresolvedReason && <Why>{c.deadlineProposal.unresolvedReason}</Why>}
        </Panel>
      </div>

      {c.proposedCriteria.length > 0 && (
        <Panel label="Done when (proposed)">
          <ul className="space-y-1 text-[13.5px]">
            {c.proposedCriteria.map((x) => <li key={x} className="flex gap-2"><CheckSquare className="mt-0.5 size-4 shrink-0 text-muted-text" aria-hidden />{x}</li>)}
          </ul>
        </Panel>
      )}

      <ChallengePanel c={c} by={by("challenger")} />

      {c.possibleDuplicates.length > 0 && (
        <Panel label="Possible duplicate of">
          <ul className="space-y-0.5 text-[13.5px]">{c.possibleDuplicates.map((id) => <li key={id}><Link className="text-accent-text underline" href={`/commitments/${id}`}>{s.eff.commitments.find((x) => x.id === id)?.title ?? id}</Link></li>)}</ul>
        </Panel>
      )}

      {c.status === "needs_clarification" && (
        <ClarificationBox c={c} draft={draft} />
      )}
      {c.status === "rejected" && <p className="text-[13.5px] text-muted-text">Rejected: {c.rejectionReason}</p>}
      {c.status === "confirmed" && <p className="text-[13.5px]">Confirmed → <Link className="text-accent-text underline" href={`/commitments/CM-${c.id.slice(3)}`}>open the commitment</Link></p>}

      {error && <p role="alert" className="text-[13px] text-critical-text">{error}</p>}
      <div className="flex flex-wrap gap-2 border-t border-border pt-3">
        {open && <>
          <Button data-testid="act-confirm" variant="primary" onClick={() => act(() => s.candidateAction(c.id, { type: "confirm", projectId: "" }))}>Confirm</Button>
          <Button data-testid="act-edit" onClick={() => setDialog("edit")}>Edit &amp; confirm</Button>
          <Button data-testid="act-reject" variant="danger" onClick={() => setDialog("reject")}>Reject</Button>
          {c.status === "pending_review" && <Button data-testid="act-clarify" onClick={() => setDialog("clarify")}>Needs clarification</Button>}
          <Button data-testid="act-duplicate" variant="ghost" onClick={() => setDialog("duplicate")}>Mark duplicate</Button>
        </>}
        {c.status === "cleared" && <Button data-testid="act-restore" onClick={() => act(() => s.candidateAction(c.id, { type: "restore" }))}>Restore to queue</Button>}
      </div>

      <EditDialog c={c} open={dialog === "edit"} onClose={() => setDialog(null)} onSave={(edits) => act(() => s.candidateAction(c.id, { type: "edit_and_confirm", projectId: "", edits }))} />
      <ReasonDialog open={dialog === "reject"} title="Reject this candidate" label="Reason (required)" cta="Reject" onClose={() => setDialog(null)} onSubmit={(reason) => act(() => s.candidateAction(c.id, { type: "reject", reason }))} />
      <ReasonDialog open={dialog === "clarify"} title="Ask for clarification" label="Your question (required)" cta="Park and ask" onClose={() => setDialog(null)}
        onSubmit={(question) => act(() => {
          const err = s.candidateAction(c.id, { type: "request_clarification", question });
          if (!err && !s.liveBlocker()) void s.startLive({ workflow: "clarification", candidate: { ...c, status: "needs_clarification", clarification: { question, draftId: null, answer: null } }, question, projectCommitments: [] });
          return err;
        })} />
      <DuplicateDialog c={c} open={dialog === "duplicate"} onClose={() => setDialog(null)} onPick={(id) => act(() => s.candidateAction(c.id, { type: "mark_duplicate", duplicateOf: id }))} />
    </article>
  );
}

function ClarificationBox({ c, draft }: { c: Candidate; draft?: Draft }) {
  const s = useStore();
  const [answer, setAnswer] = useState("");
  const [body, setBody] = useState(draft?.body ?? "");
  const recipient = c.ownerProposal.owner.personId && !isClientPerson(c.ownerProposal.owner.personId) ? c.ownerProposal.owner.personId
    : c.counterpartyPersonId && !isClientPerson(c.counterpartyPersonId) ? c.counterpartyPersonId : projectById(sourceById(c.sourceId)?.projectId ?? "")?.managerPersonId ?? "P-01";
  const writeBlank = () => s.saveDraft({
    id: `DR-${randomId()}`, kind: "clarification", candidateId: c.id, commitmentId: null, recipientPersonId: recipient, subject: `Question about: ${c.title}`.slice(0, 80),
    body: body || `Hi ${personById(recipient)?.name.split(" ")[0] ?? ""}, quick question about "${c.title}": ${c.clarification?.question ?? ""}`, reason: "Written by the manager",
    evidenceRefs: [{ segmentId: c.evidence[0]!.segmentId }], runId: null, status: "draft", editedByManager: true, createdAt: s.now,
  });
  return (
    <div className="space-y-2 rounded-[10px] border border-warning/40 bg-warning/5 p-3 text-[13.5px]">
      <p><strong>Question:</strong> {c.clarification?.question}</p>
      {draft && draft.status === "draft" ? (
        <div className="rounded-[8px] border border-border bg-surface p-3">
          <p className="mb-1 text-[12px] text-muted-text">Draft — never sent · to {personName(draft.recipientPersonId)} · {draft.runId ? "written by the Communication Drafting agent" : "written by you"}</p>
          <p className="font-medium">{draft.subject}</p>
          <p className="whitespace-pre-wrap">{draft.body}</p>
          <div className="mt-2 flex gap-2">
            <Button data-testid="act-copy" onClick={() => void navigator.clipboard?.writeText(`${draft.subject}\n\n${draft.body}`)}><Copy className="size-4" aria-hidden /> Copy</Button>
            <Button variant="ghost" onClick={() => s.discardDraft(draft.id)}>Discard</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {s.liveBlocker() && <p className="text-muted-text">Live drafting is off here ({s.liveBlocker()}) You can write the draft yourself.</p>}
          <textarea className={inputCls} rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write the message you will send yourself…" aria-label="Draft message" />
          <Button onClick={writeBlank}>Save draft</Button>
        </div>
      )}
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (answer.trim()) s.candidateAction(c.id, { type: "answer_clarification", answer }); }}>
        <input className={cx(inputCls, "flex-1")} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Record the answer you received" aria-label="Answer" />
        <Button type="submit" disabled={!answer.trim()}>Record answer</Button>
      </form>
    </div>
  );
}

function ReasonDialog({ open, title, label, cta, onClose, onSubmit }: { open: boolean; title: string; label: string; cta: string; onClose: () => void; onSubmit: (v: string) => void }) {
  const [v, setV] = useState("");
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title={title}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (v.trim()) { onSubmit(v.trim()); setV(""); } }}>
        <Field label={label}><textarea className={inputCls} rows={3} value={v} onChange={(e) => setV(e.target.value)} required maxLength={200} /></Field>
        <div className="flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" disabled={!v.trim()}>{cta}</Button></div>
      </form>
    </Modal>
  );
}

function DuplicateDialog({ c, open, onClose, onPick }: { c: Candidate; open: boolean; onClose: () => void; onPick: (id: string) => void }) {
  const { eff } = useStore();
  const projectId = sourceById(c.sourceId)?.projectId;
  const options = eff.commitments.filter((x) => x.projectId === projectId);
  const [v, setV] = useState(c.possibleDuplicates[0] ?? options[0]?.id ?? "");
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Mark as duplicate">
      <div className="space-y-3">
        <Field label="Duplicate of"><Select label="Duplicate of" value={v} onChange={setV} options={options.map((o) => ({ value: o.id, label: o.title }))} /></Field>
        <div className="flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!v} onClick={() => onPick(v)}>Mark duplicate</Button></div>
      </div>
    </Modal>
  );
}

function EditDialog({ c, open, onClose, onSave }: { c: Candidate; open: boolean; onClose: () => void; onSave: (e: Parameters<typeof Object.assign>[0]) => void }) {
  const [title, setTitle] = useState(c.title);
  const [owner, setOwner] = useState(c.ownerProposal.owner.personId ?? "");
  const [date, setDate] = useState(c.deadlineProposal.date ?? "");
  const [criteria, setCriteria] = useState(c.proposedCriteria.join("\n"));
  const save = () => {
    const deadline: Deadline = date
      ? { ...c.deadlineProposal, date, precision: "date", time: null, daypart: null, basis: "explicit", certainty: "high", alternatives: [], unresolvedReason: null, phrase: c.deadlineProposal.phrase ?? "Set by the manager" }
      : c.deadlineProposal;
    onSave({
      title, owner: { personId: owner || null, teamId: null }, deadline,
      ...(owner ? { owedBy: isClientPerson(owner) ? "client" : "firm" } : {}),
      completionCriteria: criteria.split("\n").map((x) => x.trim()).filter(Boolean),
    });
  };
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Edit and confirm" wide>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="Title"><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} required /></Field>
        <Field label="Owner"><Select label="Owner" value={owner} onChange={setOwner} options={[{ value: "", label: "Unresolved" }, ...people.map((p) => ({ value: p.id, label: p.name, hint: `${p.title}${p.organisation !== "internal" ? " · client" : ""}` }))]} /></Field>
        <Field label="Deadline" hint="Leave empty to keep the agent's proposal."><input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} min={DateTime.fromISO("2026-11-01").toISODate()!} /></Field>
        <Field label="Completion criteria (one per line)"><textarea className={inputCls} rows={3} value={criteria} onChange={(e) => setCriteria(e.target.value)} /></Field>
        <div className="flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary">Save and confirm</Button></div>
      </form>
    </Modal>
  );
}
