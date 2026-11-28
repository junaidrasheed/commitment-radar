"use client";
// Small UI primitives (specs/15; VISUAL_PRODUCTION_CONCEPT component system). Radix for dialog/tabs/tooltip/menu.
import * as Dialog from "@radix-ui/react-dialog";
import * as Menu from "@radix-ui/react-dropdown-menu";
import * as RTooltip from "@radix-ui/react-tooltip";
import {
  AlertTriangle, Check, CheckCircle2, ChevronDown, ChevronLeft, Circle, CircleDot, CircleHelp, Copy, Info, PauseCircle, ShieldCheck, Slash, Strikethrough, X,
} from "lucide-react";
import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { CandidateStatus, CommitmentState, Severity } from "@/lib/schemas";
import { CANDIDATE_STATUS, RISK, STATE } from "@/lib/client/format";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

type Tone = "neutral" | "accent" | "success" | "warning" | "critical" | "info" | "violet";
const TONE: Record<Tone, string> = {
  neutral: "bg-bg text-muted-text border-border",
  accent: "bg-accent-soft text-accent-text border-accent/30",
  success: "bg-success/10 text-success-text border-success/30",
  warning: "bg-warning/10 text-warning-text border-warning/40",
  critical: "bg-critical/10 text-critical-text border-critical/30",
  info: "bg-info/10 text-info-text border-info/30",
  violet: "bg-violet/10 text-violet-text border-violet/30",
};

export function Chip({ tone = "neutral", icon, children, title, testId }: { tone?: Tone; icon?: ReactNode; children: ReactNode; title?: string; testId?: string }) {
  return (
    <span title={title} data-testid={testId} className={cx("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] font-medium leading-5 whitespace-nowrap", TONE[tone])}>
      {icon}
      {children}
    </span>
  );
}

const i = "size-3.5 shrink-0";
export function StateChip({ state, attested }: { state: CommitmentState; attested?: boolean }) {
  const map: Record<CommitmentState, [Tone, ReactNode]> = {
    open: ["neutral", <Circle key="i" className={i} aria-hidden />],
    in_progress: ["info", <CircleDot key="i" className={i} aria-hidden />],
    blocked: ["warning", <PauseCircle key="i" className={i} aria-hidden />],
    done_reported: ["accent", <CheckCircle2 key="i" className={i} aria-hidden />],
    verified: ["success", <ShieldCheck key="i" className={i} aria-hidden />],
    disputed: ["critical", <AlertTriangle key="i" className={i} aria-hidden />],
    cancelled: ["neutral", <Slash key="i" className={i} aria-hidden />],
  };
  const [tone, icon] = map[state];
  return <Chip tone={tone} icon={icon}>{state === "verified" && attested ? "Verified by attestation" : STATE[state]}</Chip>;
}

export function CandidateChip({ status }: { status: CandidateStatus }) {
  const map: Record<CandidateStatus, [Tone, ReactNode]> = {
    pending_review: ["violet", <Circle key="i" className="size-2 fill-current" aria-hidden />],
    needs_clarification: ["warning", <CircleHelp key="i" className={i} aria-hidden />],
    cleared: ["neutral", <Strikethrough key="i" className={i} aria-hidden />],
    rejected: ["neutral", <X key="i" className={i} aria-hidden />],
    duplicate: ["neutral", <Copy key="i" className={i} aria-hidden />],
    confirmed: ["success", <Check key="i" className={i} aria-hidden />],
  };
  const [tone, icon] = map[status];
  return <Chip tone={tone} icon={icon}>{CANDIDATE_STATUS[status]}</Chip>;
}

export function RiskChip({ level, count }: { level: Severity | null; count?: number }) {
  if (!level) return <span className="text-[12px] text-muted-text">—</span>;
  const tone: Tone = level === "high" ? "critical" : level === "medium" ? "warning" : "info";
  return <Chip tone={tone} icon={<AlertTriangle className={i} aria-hidden />}>{RISK[level]}{count && count > 1 ? ` · ${count}` : ""}</Chip>;
}

type Variant = "primary" | "secondary" | "ghost" | "danger";
export function Button({ variant = "secondary", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const v: Record<Variant, string> = {
    primary: "bg-signal text-white hover:bg-signal-hover border-signal",
    secondary: "bg-surface text-text border-border hover:bg-bg",
    ghost: "bg-transparent border-transparent text-text hover:bg-bg",
    danger: "bg-surface text-critical-text border-critical/40 hover:bg-critical/5",
  };
  return (
    <button
      type="button"
      {...p}
      className={cx("inline-flex min-h-8 items-center justify-center gap-1.5 rounded-[6px] border px-3 py-1.5 text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50", v[variant], className)}
    />
  );
}

/**
 * A button that explains why it can't be used. With a `reason` it renders disabled, wrapped in a focusable
 * span so the tooltip shows on hover and keyboard focus (disabled buttons get neither), and the reason is
 * also in the accessible name.
 */
export function ReasonButton({ reason, children, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; reason?: string | null }) {
  if (!reason) return <Button className={className} {...p}>{children}</Button>;
  return (
    <Tip content={reason}>
      <span tabIndex={0} className="inline-flex cursor-not-allowed rounded-[8px]" data-disabled-reason={reason}>
        <Button {...p} className={cx("pointer-events-none", className)} disabled tabIndex={-1} aria-hidden>{children}</Button>
        <span className="sr-only">{typeof children === "string" ? children : ""} (unavailable): {reason}</span>
      </span>
    </Tip>
  );
}

export function Card({ title, action, children, className, testId }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; testId?: string }) {
  return (
    <section data-testid={testId} className={cx("rounded-[8px] border border-border bg-surface", className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          {title && <h2 className="text-[15px] font-semibold">{title}</h2>}
          {action}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-[8px] border border-dashed border-border bg-bg px-3 py-4 text-center text-[13px] text-muted-text">{children}</p>;
}

export function Tip({ content, children }: { content: ReactNode; children: ReactNode }) {
  return (
    <RTooltip.Root delayDuration={200}>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content sideOffset={6} className="z-50 max-w-xs rounded-[8px] bg-primary px-3 py-2 text-[12px] leading-5 text-white shadow-lg">
          {content}
          <RTooltip.Arrow className="fill-primary" />
        </RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  );
}

export function InfoTip({ content, label }: { content: ReactNode; label: string }) {
  return (
    <Tip content={content}>
      <button type="button" aria-label={label} className="inline-flex size-6 items-center justify-center rounded text-muted hover:text-text">
        <Info className="size-3.5" aria-hidden />
      </button>
    </Tip>
  );
}

export function Modal({ open, onOpenChange, title, description, children, testId, wide }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: ReactNode; children: ReactNode; testId?: string; wide?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-primary/30" />
        <Dialog.Content data-testid={testId} className={cx("fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[8px] border border-border bg-surface p-5 shadow-xl", wide ? "max-w-2xl" : "max-w-md")}>
          <div className="mb-3 flex items-start justify-between gap-4">
            <Dialog.Title className="text-[17px] font-semibold">{title}</Dialog.Title>
            <Dialog.Close aria-label="Close" className="inline-flex size-8 items-center justify-center rounded-[8px] text-muted hover:bg-bg"><X className="size-4" aria-hidden /></Dialog.Close>
          </div>
          {description ? <Dialog.Description className="mb-3 text-[13px] text-muted-text">{description}</Dialog.Description> : <Dialog.Description className="sr-only">{title}</Dialog.Description>}
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-[13px]">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[12px] text-muted-text">{hint}</span>}
    </label>
  );
}
export const inputCls = "w-full rounded-[8px] border border-muted/60 bg-surface px-3 py-2 text-[13px] focus:border-accent";

export type SelectOption = { value: string; label: string; hint?: string };

/**
 * specs/15 §3.3 (D-089): the app's dropdown, replacing native <select>. Radix dropdown menu with a radio group:
 * keyboard (arrows, type-ahead, Enter, Esc) and screen-reader operable. `filter` styles it as a filter-bar pill
 * that is highlighted while a value other than "" is chosen; otherwise it fills its field like a text input.
 */
export function Select({ label, value, onChange, options, filter, testId }: {
  label: string; value: string; onChange: (v: string) => void; options: SelectOption[]; filter?: boolean; testId?: string;
}) {
  const current = options.find((o) => o.value === value) ?? options[0];
  const active = filter && value !== "";
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger asChild>
        <button type="button" data-testid={testId} aria-label={`${label}: ${current?.label ?? ""}`}
          className={cx("group inline-flex items-center justify-between gap-2 rounded-[8px] border bg-surface text-left text-[13px] outline-none transition-colors",
            "hover:border-muted focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/25 data-[state=open]:border-accent data-[state=open]:ring-2 data-[state=open]:ring-accent/25",
            filter ? "min-h-8 py-1 pl-3 pr-2" : "min-h-[38px] w-full px-3 py-2",
            active ? "border-accent/50 bg-accent-soft font-medium text-accent-text" : "border-muted/60 text-text")}>
          <span className="truncate">{current?.label}</span>
          <ChevronDown className="size-3.5 shrink-0 text-muted-text transition-transform group-data-[state=open]:rotate-180" aria-hidden />
        </button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="start" sideOffset={4} loop
          className="z-50 max-h-[min(340px,var(--radix-dropdown-menu-content-available-height))] min-w-[max(var(--radix-dropdown-menu-trigger-width),180px)] overflow-y-auto rounded-[8px] border border-border bg-surface p-1 text-[13px] shadow-lg">
          <Menu.RadioGroup value={value} onValueChange={onChange}>
            {options.map((o) => (
              <Menu.RadioItem key={o.value} value={o.value}
                className="relative flex cursor-default select-none items-start gap-2 rounded-[6px] py-1.5 pl-7 pr-3 outline-none data-[highlighted]:bg-bg data-[state=checked]:font-medium">
                <Menu.ItemIndicator className="absolute left-2 top-2"><Check className="size-3.5 text-accent-text" aria-hidden /></Menu.ItemIndicator>
                <span className="min-w-0">
                  <span className="block">{o.label}</span>
                  {o.hint && <span className="block text-[12px] font-normal text-muted-text">{o.hint}</span>}
                </span>
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

/** specs/15 §2 (D-084): `back` adds "← <label>" above the title on pages below a nav item. */
export function PageHeader({ title, subtitle, actions, back }: { title: string; subtitle?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        {back && (
          <Link data-testid="back-link" href={back.href} className="mb-2 inline-flex items-center gap-1 rounded-[6px] text-[13px] font-medium text-muted-text hover:text-text">
            <ChevronLeft className="size-4" aria-hidden />{back.label}
          </Link>
        )}
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em]">{title}</h1>
        {subtitle && <p className="mt-1 text-[14px] text-muted-text">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
