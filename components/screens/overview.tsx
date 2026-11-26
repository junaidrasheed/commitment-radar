"use client";
// specs/15 §3.1 — Overview.
import { PlayCircle, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Metrics } from "@/lib/engines/metrics";
import { useStore } from "@/lib/client/store";
import { fmtClock, fmtDateTime, fmtDeadline, ownerName } from "@/lib/client/format";
import { Card, Empty, InfoTip, PageHeader, ReasonButton, RiskChip, StateChip, CandidateChip } from "../ui";
import { ResetDialog } from "../shell";
import { artifacts, sources } from "@/lib/client/data";
import { AgentStack, agentsForCandidate, agentsForCommitment } from "../agents";

const CARDS: { key: keyof Omit<Metrics, "headline" | "atRisk">; label: string; def: string; href: string; tone?: string }[] = [
  { key: "open", label: "Open", def: "Commitments that are open, in progress, blocked or disputed.", href: "/commitments?metric=open" },
  { key: "dueSoon", label: "Due soon", def: "Open commitments due within the next 48 hours.", href: "/commitments?metric=dueSoon", tone: "text-warning-text" },
  { key: "overdue", label: "Overdue", def: "Commitments past their deadline that are not done, verified or cancelled.", href: "/commitments?metric=overdue", tone: "text-critical-text" },
  { key: "doneWithoutProof", label: "Done without proof", def: "Reported done more than 24 hours ago and not verified, or disputed by verification.", href: "/commitments?metric=doneWithoutProof", tone: "text-critical-text" },
  { key: "awaitingReview", label: "Awaiting review", def: "Commitments suggested by the agents and waiting for your decision.", href: "/review?tab=pending" },
  { key: "verifiedThisWeek", label: "Verified this week", def: "Commitments verified in the last 7 days.", href: "/commitments?metric=verifiedThisWeek", tone: "text-success-text" },
  { key: "owedByClients", label: "Owed by clients", def: "Open commitments the client owes the firm.", href: "/commitments?metric=owedByClients" },
];

export function OverviewScreen() {
  const s = useStore();
  const router = useRouter();
  const [banner, setBanner] = useState(false);
  useEffect(() => {
    // Per-viewer first-visit banner, read after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    try { setBanner(window.localStorage.getItem("cr-banner") !== "dismissed"); } catch { setBanner(true); }
  }, []);
  const dismiss = () => { setBanner(false); try { window.localStorage.setItem("cr-banner", "dismissed"); } catch { /* ignore */ } };
  const byId = new Map(s.eff.commitments.map((c) => [c.id, c] as const));
  const atRisk = s.metrics.atRisk.recordIds.map((id) => byId.get(id)!).map((c) => ({ c, r: s.risk(c) }))
    .sort((a, b) => (b.r.level === "high" ? 3 : b.r.level === "medium" ? 2 : 1) - (a.r.level === "high" ? 3 : a.r.level === "medium" ? 2 : 1)).slice(0, 5);
  const dwp = s.metrics.doneWithoutProof.recordIds.map((id) => byId.get(id)!);
  const awaiting = s.eff.candidates.filter((c) => c.status === "pending_review").slice(0, 3);
  const verified = s.eff.commitments.filter((c) => c.state === "verified").slice(0, 5);
  const watch = async () => {
    const id = await s.playRecorded("rec-wf1-t1");
    router.push(`/activity/${id ?? "rec-wf1-t1"}`);
  };

  return (
    <>
      <PageHeader title="Operations overview" subtitle={<>Here&apos;s the current state of client commitments · {fmtClock(s.now)}</>} />
      {banner && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-[12px] border border-accent/30 bg-accent-soft px-4 py-3">
          <PlayCircle className="size-5 text-accent-text" aria-hidden />
          <p className="flex-1 text-[14px]">New here? Watch the agents process a client meeting.</p>
          <ReasonButton data-testid="cta-watch" variant="primary" reason={s.recordingBlocker("rec-wf1-t1")} onClick={() => void watch()}>Watch the recorded run</ReasonButton>
          <button type="button" onClick={dismiss} aria-label="Dismiss" className="inline-flex size-8 items-center justify-center rounded hover:bg-surface"><X className="size-4" aria-hidden /></button>
        </div>
      )}
      <BasisStrip />
      <p data-testid="headline" className="mb-5 text-[19px] font-semibold">{s.metrics.headline}</p>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {CARDS.map((m) => (
          <Link key={m.key} href={m.href} data-testid={`metric-${m.key}`} className="group rounded-[12px] border border-border bg-surface p-3 hover:border-accent/40">
            <div className="flex items-center justify-between text-[12.5px] text-muted-text">
              {m.label}
              <span onClick={(e) => e.preventDefault()}><InfoTip label={`About ${m.label}`} content={<>{m.def}<br />{fmtClock(s.now)}</>} /></span>
            </div>
            <div className={`text-[28px] font-semibold leading-tight ${m.tone ?? ""}`}>{s.metrics[m.key].value}</div>
            {m.key === "awaitingReview" && s.metrics.needsClarification.value > 0 && (
              <span className="text-[12px] text-warning-text">+ {s.metrics.needsClarification.value} need clarification</span>
            )}
          </Link>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="At-risk client promises" testId="atrisk-list">
          {atRisk.length === 0 ? <Empty>No client promises are at risk.</Empty> : (
            <ul className="divide-y divide-border">
              {atRisk.map(({ c, r }) => (
                <li key={c.id} className="py-2">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/commitments/${c.id}`} className="font-medium hover:underline">{c.title}</Link>
                    <span className="flex items-center gap-2"><AgentStack agents={agentsForCommitment(s.eff, c)} /><RiskChip level={r.level} count={r.flags.length} /></span>
                  </div>
                  <p className="text-[12.5px] text-muted-text">{ownerName(c.owner) ?? "No owner"} · due {fmtDeadline(c.deadline)}</p>
                  <p className="text-[12.5px]">{r.flags.map((f) => f.reason).join(" · ")}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Done without proof" testId="dwp-list">
          {dwp.length === 0 ? <Empty>Every reported completion is verified.</Empty> : (
            <ul className="divide-y divide-border">
              {dwp.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                  <div>
                    <Link href={`/commitments/${c.id}`} className="font-medium hover:underline">{c.title}</Link>
                    <p className="text-[12.5px] text-muted-text">{c.doneReport ? `Reported done ${fmtDateTime(c.doneReport.at)}` : "Disputed by verification"}</p>
                  </div>
                  <span className="flex items-center gap-2"><AgentStack agents={agentsForCommitment(s.eff, c)} /><StateChip state={c.state} /></span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Awaiting your review" testId="awaiting-list" action={<Link href="/review" className="text-[13px] text-accent-text underline">Open queue</Link>}>
          {awaiting.length === 0 ? <Empty>Nothing waiting for review. Process a meeting from Sources to find commitments.</Empty> : (
            <ul className="divide-y divide-border">
              {awaiting.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                  <Link href={`/review?candidate=${c.id}`} className="font-medium hover:underline">{c.title}</Link>
                  <span className="flex items-center gap-2"><AgentStack agents={agentsForCandidate(s.eff, c)} /><CandidateChip status={c.status} /></span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Recently verified" testId="verified-list">
          {verified.length === 0 ? <Empty>No verified commitments yet.</Empty> : (
            <ul className="divide-y divide-border">
              {verified.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                  <Link href={`/commitments/${c.id}`} className="font-medium hover:underline">{c.title}</Link>
                  <span className="flex items-center gap-2"><AgentStack agents={agentsForCommitment(s.eff, c)} /><StateChip state="verified" attested={s.eff.verifications.some((v) => v.commitmentId === c.id && v.method === "manager_attestation")} /></span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

/** specs/15 §3.1 (D-070): what the numbers are computed from, and what this browser added on top. Counts come from the data. */
function BasisStrip() {
  const s = useStore();
  const [resetOpen, setResetOpen] = useState(false);
  const meetings = sources.filter((x) => x.contextOnly);
  const baseline = s.eff.commitments.filter((c) => c.candidateId === null).length;
  const docs = artifacts.filter((a) => a.kind === "document").length;
  const tickets = artifacts.filter((a) => a.kind === "ticket").length;
  const runs = Object.values(s.overlay.runs).filter((r) => r.status === "completed");
  const recorded = runs.filter((r) => r.mode === "recorded").length;
  const live = runs.filter((r) => r.mode === "live").length;
  const found = Object.keys(s.overlay.candidates).length;
  const decisions = s.overlay.audit.filter((a) => a.actor === "manager" && a.action !== "clock_changed").length;
  const added = [
    recorded && `${recorded} recorded run${recorded === 1 ? "" : "s"} watched`,
    live && `${live} live run${live === 1 ? "" : "s"}`,
    found && `${found} suggestion${found === 1 ? "" : "s"} found`,
    decisions && `${decisions} of your decision${decisions === 1 ? "" : "s"}`,
  ].filter(Boolean);
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  return (
    <div className="mb-5 space-y-1 text-[13px]">
      <p data-testid="baseline-strip" className="text-muted-text">
        Based on <Link className="text-text underline" href="/commitments">{plural(baseline, "commitment")}</Link> tracked from {meetings.length} earlier meeting{meetings.length === 1 ? "" : "s"} (
        {meetings.map((m, i) => <span key={m.id}>{i > 0 && ", "}<Link className="text-text underline" href={`/sources/${m.id}`}>{m.title}</Link></span>)}
        ) · completion checked against <Link className="text-text underline" href="/sources?tab=evidence">{plural(docs, "document")} and {plural(tickets, "ticket")}</Link> · {fmtClock(s.now).replace(/^As of/, "as of")}
      </p>
      <p data-testid="your-changes" className="text-muted-text">
        {added.length ? <>Added in this browser: {added.join(" · ")}. </> : <>Nothing added yet — watch a recorded run or run a meeting live from <Link className="text-text underline" href="/sources">Sources</Link>. </>}
        Saved in this browser · <button type="button" className="text-text underline" onClick={() => setResetOpen(true)}>Reset</button>
      </p>
      <ResetDialog open={resetOpen} onOpenChange={setResetOpen} />
    </div>
  );
}
