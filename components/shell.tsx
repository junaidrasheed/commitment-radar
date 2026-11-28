"use client";
// specs/15 §2 — sidebar, header, footer, live access dialog, judge guide, reset.
import * as Menu from "@radix-ui/react-dropdown-menu";
import * as RTooltip from "@radix-ui/react-tooltip";
import {
  Activity, BarChart3, CalendarClock, ShieldCheck, ChevronDown, ClipboardCheck, FileText, FlaskConical, Gauge, HelpCircle, ListChecks, ChevronLeft, ChevronRight, Radar, RotateCcw, Wallet,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { fmtClock } from "@/lib/client/format";
import { StoreProvider, useStore } from "@/lib/client/store";
import { workspace } from "@/lib/client/data";
import { Button, cx, Modal, ReasonButton, Tip } from "./ui";
import { RunLiveButton } from "./runLive";

const NAV = [
  { href: "/", label: "Overview", icon: Gauge },
  { href: "/commitments", label: "Commitments", icon: ListChecks },
  { href: "/review", label: "Review queue", icon: ClipboardCheck, badge: true },
  { href: "/sources", label: "Sources", icon: FileText },
  { href: "/activity", label: "Agents", icon: Activity },
  { href: "/accuracy", label: "Accuracy", icon: BarChart3 },
];

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <StoreProvider>
      <RTooltip.Provider>
        <Shell>{children}</Shell>
      </RTooltip.Provider>
    </StoreProvider>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [overlayNav, setOverlayNav] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("cr-sidebar");
      // Restoring a per-viewer preference after hydration.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCollapsed(saved ? saved === "collapsed" : window.innerWidth < 1024);
    } catch { /* storage unavailable */ }
  }, []);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try { window.localStorage.setItem("cr-sidebar", next ? "collapsed" : "expanded"); } catch { /* ignore */ }
  };
  return (
    <div className="flex min-h-screen">
      <Sidebar collapsed={collapsed && !overlayNav} onToggle={toggle} overlay={overlayNav} onClose={() => setOverlayNav(false)} onGuide={() => setGuideOpen(true)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header onMenu={() => setOverlayNav((x) => !x)} />
        <Notice />
        <main id="main" className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 md:px-6">{children}</main>
        <Footer />
      </div>
      <Toasts />
      <JudgeGuide open={guideOpen} onOpenChange={setGuideOpen} />
    </div>
  );
}

function Sidebar({ collapsed, onToggle, overlay, onClose, onGuide }: { collapsed: boolean; onToggle: () => void; overlay: boolean; onClose: () => void; onGuide: () => void }) {
  const path = usePathname();
  const { metrics, ready } = useStore();
  return (
    <nav
      data-testid="sidebar"
      aria-label="Main"
      className={cx("sticky top-0 z-30 flex h-screen shrink-0 flex-col border-r border-sidebar-active bg-sidebar text-sidebar-text transition-[width]", collapsed ? "w-[68px]" : "w-[240px]", overlay && "fixed left-0 shadow-xl")}
    >
      {!overlay && (
        <Tip content={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
          <button data-testid="sidebar-toggle" type="button" onClick={onToggle} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="absolute -right-3 top-[26px] z-40 inline-flex size-6 items-center justify-center rounded-full border border-border bg-surface text-muted-text shadow-sm hover:bg-bg hover:text-text">
            {collapsed ? <ChevronRight className="size-3.5" aria-hidden /> : <ChevronLeft className="size-3.5" aria-hidden />}
          </button>
        </Tip>
      )}
      <div className={cx("flex items-center gap-2 px-4 py-4", collapsed && "justify-center px-0")}>
        <span className="inline-flex size-9 items-center justify-center rounded-[8px] bg-white text-primary"><Radar className="size-5" aria-hidden /></span>
        {!collapsed && (
          <div className="min-w-0">
            <div className="text-[15px] font-semibold leading-tight tracking-[-0.01em] text-white">Commitment Radar</div>
            <div className="text-[11.5px] leading-snug text-sidebar-text">{workspace.name}</div>
          </div>
        )}
      </div>
      <ul className="flex-1 space-y-1 px-2">
        {NAV.map((n) => {
          const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
          const badge = n.badge && ready ? metrics.awaitingReview.value : 0;
          const link = (
            <Link
              href={n.href}
              onClick={onClose}
              aria-current={active ? "page" : undefined}
              className={cx("relative flex min-h-10 items-center gap-3 rounded-[6px] px-3 text-[14px]", active ? "bg-sidebar-active font-medium text-white" : "text-sidebar-text hover:bg-sidebar-active/60 hover:text-white", collapsed && "justify-center px-0")}
            >
              {active && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-accent" aria-hidden />}
              <n.icon className="size-[18px] shrink-0" aria-hidden />
              {!collapsed && <span className="flex-1">{n.label}</span>}
              {!collapsed && badge > 0 && <span className="rounded-full bg-signal px-2 text-[12px] font-semibold text-white" aria-label={`${badge} awaiting review`}>{badge}</span>}
              {collapsed && <span className="sr-only">{n.label}</span>}
            </Link>
          );
          return (
            <li key={n.href}>
              {collapsed ? (
                <RTooltip.Root delayDuration={100}>
                  <RTooltip.Trigger asChild>{link}</RTooltip.Trigger>
                  <RTooltip.Portal><RTooltip.Content side="right" className="z-50 rounded bg-primary px-2 py-1 text-[12px] text-white">{n.label}{badge ? ` (${badge})` : ""}</RTooltip.Content></RTooltip.Portal>
                </RTooltip.Root>
              ) : link}
            </li>
          );
        })}
      </ul>
      <SidebarFoot collapsed={collapsed} onGuide={() => { onClose(); onGuide(); }} />
    </nav>
  );
}

const DEMO_NOTE = "All people, companies, meetings and documents are fictional.";
const BUDGET_NOTE = "Live runs spend from this one-off budget. Recorded runs are free.";

type BudgetInfo = { available: false } | { available: true; spent: number; cap: number | null };
const usd = (n: number) => `$${n.toFixed(2)}`;
const usdShort = (n: number) => (Number.isInteger(n) ? `$${n}` : usd(n));

/** specs/15 §2 (D-089): what is left of the model budget, from GET /api/budget; hidden without a figure. */
function SidebarBudget({ collapsed }: { collapsed: boolean }) {
  const [b, setB] = useState<BudgetInfo | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/budget")
      .then((r) => (r.ok ? r.json() : { available: false }))
      .then((x: BudgetInfo) => { if (alive) setB(x); })
      .catch(() => { if (alive) setB({ available: false }); });
    return () => { alive = false; };
  }, []);
  if (!b?.available) return null;
  const left = b.cap === null ? null : Math.max(0, b.cap - b.spent);
  const pct = b.cap ? Math.min(100, (b.spent / b.cap) * 100) : 0;
  const summary = left === null ? `${usd(b.spent)} spent` : `${usd(left)} left of ${usdShort(b.cap!)}`;
  if (collapsed) {
    return (
      <Tip content={`Model budget: ${summary}. ${BUDGET_NOTE}`}>
        <span data-testid="sidebar-budget" tabIndex={0} className="inline-flex size-10 items-center justify-center rounded-[6px] text-sidebar-text hover:bg-sidebar-active hover:text-white">
          <Wallet className="size-[18px]" aria-hidden /><span className="sr-only">Model budget: {summary}</span>
        </span>
      </Tip>
    );
  }
  return (
    <Tip content={BUDGET_NOTE}>
      <div data-testid="sidebar-budget" tabIndex={0} className="rounded-[6px] px-3 py-2 outline-none hover:bg-sidebar-active/60 focus-visible:ring-2 focus-visible:ring-accent">
        <div className="flex items-center gap-3 text-[13px]">
          <Wallet className="size-[18px] shrink-0" aria-hidden />
          <span className="flex-1 whitespace-nowrap text-sidebar-text">Budget</span>
          <span className="whitespace-nowrap font-medium tabular-nums text-white">{left === null ? usd(b.spent) : `${usd(left)} left`}</span>
        </div>
        {b.cap !== null ? (
          <>
            <div className="ml-[30px] mt-1.5 h-1 overflow-hidden rounded-full bg-sidebar-active" role="meter" aria-label="Model budget used" aria-valuemin={0} aria-valuemax={b.cap} aria-valuenow={b.spent}>
              <div className={cx("h-full rounded-full", pct >= 80 ? "bg-[#fbbf24]" : "bg-accent")} style={{ width: `${Math.max(pct, 2)}%` }} />
            </div>
            <div className="ml-[30px] mt-1 text-[11px] text-sidebar-text">{usd(b.spent)} spent of {usdShort(b.cap)}</div>
          </>
        ) : <div className="ml-[30px] mt-0.5 text-[11px] text-sidebar-text">spent so far · no cap set</div>}
      </div>
    </Tip>
  );
}

/** specs/15 §2 (D-082): judge guide and the Demo Mode label at the foot of the sidebar. */
function SidebarFoot({ collapsed, onGuide }: { collapsed: boolean; onGuide: () => void }) {
  const guide = (
    <button data-testid="judge-guide-open" type="button" onClick={onGuide} aria-label="How to judge in 60 seconds"
      className={cx("flex min-h-10 w-full items-center gap-3 rounded-[6px] px-3 text-left text-[13.5px] font-medium text-white hover:bg-sidebar-active", collapsed && "justify-center px-0")}>
      <HelpCircle className="size-[18px] shrink-0" aria-hidden />{!collapsed && <span className="truncate whitespace-nowrap">Judge in 60 seconds</span>}
    </button>
  );
  const demo = (
    <span data-testid="hdr-workspace" title={collapsed ? undefined : DEMO_NOTE} tabIndex={collapsed ? 0 : undefined}
      className={cx("inline-flex items-center gap-1.5 rounded-full border border-[#fbbf24]/40 bg-[#fbbf24]/10 text-[12px] font-semibold text-[#fbbf24]",
        collapsed ? "size-8 justify-center" : "py-1 pl-2 pr-2.5")}>
      <FlaskConical className="size-3.5 shrink-0" aria-hidden />{collapsed ? <span className="sr-only">Demo Mode</span> : "Demo Mode"}
    </span>
  );
  return (
    <div className={cx("space-y-2 border-t border-sidebar-active px-2 py-3", collapsed && "flex flex-col items-center")}>
      {collapsed ? <Tip content="How to judge in 60 seconds">{guide}</Tip> : guide}
      <SidebarBudget collapsed={collapsed} />
      <div className={cx(!collapsed && "px-3")}>{collapsed ? <Tip content={`Demo Mode — ${DEMO_NOTE}`}>{demo}</Tip> : demo}</div>
    </div>
  );
}

const TITLES: [RegExp, string][] = [[/^\/$/, "Overview"], [/^\/review/, "Review queue"], [/^\/commitments/, "Commitments"], [/^\/sources/, "Sources"], [/^\/activity/, "Agents"], [/^\/accuracy/, "Accuracy"]];

function Header({ onMenu }: { onMenu: () => void }) {
  const path = usePathname();
  const { now, overlay, setClockOffset } = useStore();
  const [resetOpen, setResetOpen] = useState(false);
  const title = TITLES.find(([re]) => re.test(path))?.[1] ?? "Commitment Radar";
  return (
    <header className="sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-border bg-surface/95 px-4 py-2 backdrop-blur md:px-6">
      <button data-testid="nav-menu" type="button" onClick={onMenu} className="inline-flex size-10 items-center justify-center rounded-[8px] hover:bg-bg lg:hidden" aria-label="Open navigation">
        <Radar className="size-5" aria-hidden />
      </button>
      <div className="mr-auto flex items-center gap-2">
        <span className="text-[15px] font-semibold">{title}</span>
      </div>
      <Menu.Root>
        <Menu.Trigger data-testid="clock-chip" className="inline-flex min-h-8 items-center gap-1.5 rounded-[8px] border border-border px-2.5 text-[12.5px] hover:bg-bg">
          <CalendarClock className="size-4 text-muted" aria-hidden /> {fmtClock(now)}
          {overlay.clock.offsetDays > 0 && <span className="rounded bg-warning/15 px-1 text-[11.5px] font-semibold text-warning-text">+{overlay.clock.offsetDays}d</span>}
          <ChevronDown className="size-3.5" aria-hidden />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content align="end" sideOffset={6} className="z-50 min-w-48 rounded-[8px] border border-border bg-surface p-1 text-[13px] shadow-lg">
            <Menu.Item data-testid="clock-plus-1" onSelect={() => setClockOffset(overlay.clock.offsetDays + 1)} className="cursor-pointer rounded px-3 py-2 outline-none data-[highlighted]:bg-bg">Advance 1 day</Menu.Item>
            <Menu.Item data-testid="clock-plus-3" onSelect={() => setClockOffset(overlay.clock.offsetDays + 3)} className="cursor-pointer rounded px-3 py-2 outline-none data-[highlighted]:bg-bg">Advance 3 days</Menu.Item>
            <Menu.Item data-testid="clock-reset" onSelect={() => setClockOffset(0)} className="cursor-pointer rounded px-3 py-2 outline-none data-[highlighted]:bg-bg">Back to demo date</Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
      <RunLiveButton />
      <Button data-testid="reset-demo" variant="ghost" onClick={() => setResetOpen(true)}><RotateCcw className="size-4" aria-hidden /> Reset</Button>
      <ResetDialog open={resetOpen} onOpenChange={setResetOpen} />
    </header>
  );
}

function Notice() {
  const { notice, dismissNotice } = useStore();
  if (!notice) return null;
  return (
    <div role="status" className="flex items-center justify-between gap-3 border-b border-warning/40 bg-warning/10 px-6 py-2 text-[13px] text-warning-text">
      {notice}
      <Button variant="ghost" onClick={dismissNotice}>Dismiss</Button>
    </div>
  );
}

export function ResetDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { resetDemo } = useStore();
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Reset the demo?" description="Reset the demo? This clears your reviews, changes and live runs in this browser and returns to the demo date.">
      <div className="flex justify-end gap-2">
        <Button onClick={() => onOpenChange(false)}>Keep my changes</Button>
        <Button variant="danger" onClick={() => { resetDemo(); onOpenChange(false); }}>Reset demo</Button>
      </div>
    </Modal>
  );
}

type GuideStep = { title: string; body: string; cta: string; icon: typeof Gauge; go: () => void | Promise<void>; blocked: string | null; note: string | null };

export function JudgeGuide({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const s = useStore();
  const router = useRouter();
  const go = (href: string) => () => { onOpenChange(false); router.push(href); };
  const recT1 = s.recordingBlocker("rec-wf1-t1");
  const verifyBlocked = s.recordingBlocker("rec-wf2-c02") !== null && s.liveBlocker() !== null;
  const steps: GuideStep[] = [
    {
      title: "Watch the agents work", icon: Activity, cta: "Watch the recorded run",
      body: "Nine agents read a client meeting, find the promises, resolve owners and deadlines, and challenge each other.",
      blocked: recT1, note: null,
      go: async () => { const id = await s.playRecorded("rec-wf1-t1"); onOpenChange(false); router.push(`/activity/${id ?? "rec-wf1-t1"}`); },
    },
    {
      title: "Review a suggestion", icon: ClipboardCheck, cta: "Open the review queue",
      body: "Check the exact quote, the owner and the deadline evidence, then confirm or reject it. Nothing is tracked until you do.",
      blocked: s.eff.candidates.length === 0 ? "The review queue fills up when agents process a meeting, which needs a recorded or live run." : null, note: null,
      go: go("/review"),
    },
    {
      title: "Verify “done”", icon: ShieldCheck, cta: "Open C-02",
      body: "C-02 is proven by a final document shared with the client; C-03 was reported done but only an internal draft exists.",
      blocked: null, note: verifyBlocked ? "Agent verification isn't available yet; you can still record an attestation yourself." : null,
      go: go("/commitments/C-02"),
    },
    {
      title: "Move time forward", icon: CalendarClock, cta: "Advance 3 days",
      body: "Jump the demo clock ahead and watch commitments slide from due soon to overdue on the overview.",
      blocked: null, note: null,
      go: () => { s.setClockOffset(s.overlay.clock.offsetDays + 3); onOpenChange(false); router.push("/"); },
    },
    {
      title: "Check accuracy", icon: BarChart3, cta: "Open accuracy",
      body: "See recall, precision and traps avoided against an answer key the agents never see.",
      blocked: null, note: "Numbers appear after the first evaluation with the live model.",
      go: go("/accuracy"),
    },
  ];
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="How to judge in 60 seconds" wide testId="judge-guide">
      <p className="mb-4 text-[14px]">Commitment Radar finds the promises made in client meetings, makes sure each has an owner and a deadline backed by evidence, and checks whether &ldquo;done&rdquo; really is done. The manager confirms every change.</p>
      <ol className="mb-4 grid gap-3 sm:grid-cols-2">
        {steps.map((st, i) => (
          <li key={st.title} className={cx("flex flex-col rounded-[8px] border bg-surface p-4", st.blocked ? "border-dashed border-border bg-bg" : "border-border hover:border-accent/50 hover:shadow-sm", i === 4 && "sm:col-span-2")}>
            <div className="mb-2 flex items-center gap-2">
              <span className={cx("inline-flex size-8 items-center justify-center rounded-full text-[13px] font-semibold", st.blocked ? "bg-border text-muted-text" : "bg-accent-soft text-accent-text")}>{i + 1}</span>
              <st.icon className={cx("size-4", st.blocked ? "text-muted" : "text-violet")} aria-hidden />
              <h3 className="text-[15px] font-semibold">{st.title}</h3>
            </div>
            <p className="flex-1 text-[13px] text-muted-text">{st.body}</p>
            {st.blocked && <p className="mt-2 rounded-[8px] bg-warning/10 px-2 py-1.5 text-[12.5px] text-warning-text">Not available yet: {st.blocked}</p>}
            {!st.blocked && st.note && <p className="mt-2 text-[12.5px] text-muted-text">{st.note}</p>}
            <div className="mt-3">
              <ReasonButton variant={st.blocked ? "secondary" : "primary"} reason={st.blocked} onClick={() => void st.go()}>{st.cta}</ReasonButton>
            </div>
          </li>
        ))}
      </ol>
      <p className="text-[13px] text-muted-text">Meet the agents and their runs under Agents. All data is fictional; nothing is ever sent.</p>
    </Modal>
  );
}

function Toasts() {
  const { toasts } = useStore();
  return (
    <div aria-live="polite" role="status" className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 flex-col gap-2">
      {toasts.map((t) => <div key={t.id} className="rounded-[10px] border border-border bg-primary px-4 py-3 text-[13px] text-white shadow-lg">{t.text}</div>)}
    </div>
  );
}

function Footer() {
  const { access } = useStore();
  return (
    <footer className="border-t border-border px-6 py-3 text-[12px] text-muted-text">
      All people and companies are fictional. Commitment Radar never sends messages. · Version {access.version}
    </footer>
  );
}
