"use client";
// Agent identity (specs/10 §1a, D-060, D-072): one-word name, role and a bold badge avatar in the agent's colour.
import {
  CalendarClock, Cog, FileCheck2, History, ListChecks, PenLine, Radar, ScanSearch, ShieldQuestion, Tags, UserSearch, type LucideIcon,
} from "lucide-react";
import type { AgentId, Candidate, Commitment } from "@/lib/schemas";
import { candidateAgents, commitmentAgents } from "@/lib/engines/provenance";
import type { EffectiveState } from "@/lib/engines/effective";
import { AGENT, AGENT_ROLE } from "@/lib/client/format";
import { candidateContributions, commitmentContributions } from "@/lib/client/contributions";
import { Tip, cx } from "./ui";

export type AgentKey = AgentId | "assemble";

const ICON: Record<AgentKey, LucideIcon> = {
  supervisor: ListChecks, discovery: ScanSearch, classification: Tags, contextInvestigator: History, ownership: UserSearch,
  deadline: CalendarClock, challenger: ShieldQuestion, verification: FileCheck2, drafting: PenLine, riskEscalation: Radar, assemble: Cog,
};

/** Agent colours (specs/10 §1a): no red/amber/green status hues; ≥ 3:1 against the white icon. */
export const AGENT_COLOR: Record<AgentId, string> = {
  supervisor: "#378ADD", discovery: "#1D9E75", classification: "#7F77DD", contextInvestigator: "#5F5E5A", ownership: "#D4537E",
  deadline: "#D85A30", challenger: "#534AB7", verification: "#0F6E56", drafting: "#185FA5", riskEscalation: "#993C1D",
};

const SIZE = { xs: "size-[22px] [&_svg]:size-3.5", sm: "size-7 [&_svg]:size-4", md: "size-9 [&_svg]:size-5" } as const;

/** Decorative avatar; callers always show the name or give an accessible label next to it. */
export function AgentAvatar({ agent, size = "sm", className }: { agent: AgentKey; size?: keyof typeof SIZE; className?: string }) {
  const Icon = ICON[agent];
  const engine = agent === "assemble";
  return (
    <span aria-hidden data-agent={agent}
      style={engine ? undefined : { backgroundColor: AGENT_COLOR[agent as AgentId] }}
      className={cx("inline-flex shrink-0 items-center justify-center rounded-full",
        engine ? "border border-border bg-bg text-muted-text" : "text-white", SIZE[size], className)}>
      <Icon strokeWidth={2.25} />
    </span>
  );
}

/** Tooltip body: name, and what it did on this record (D-073) or, without a record, its general role. */
export function AgentCard({ agent, note }: { agent: AgentKey; note?: string }) {
  return (
    <span className="block">
      <span className="font-semibold">{AGENT[agent]}</span>{agent === "assemble" ? " (no AI)" : note ? "" : " agent"}
      <span className="block opacity-90">{note ?? AGENT_ROLE[agent]}</span>
    </span>
  );
}

/** Avatar + name, with the role in a tooltip. */
export function AgentName({ agent, size = "xs", className }: { agent: AgentKey; size?: keyof typeof SIZE; className?: string }) {
  return (
    <Tip content={<AgentCard agent={agent} />}>
      <span tabIndex={0} className={cx("inline-flex items-center gap-1.5 rounded align-middle", className)}>
        <AgentAvatar agent={agent} size={size} />
        <span className="font-medium">{AGENT[agent]}</span>
      </span>
    </Tip>
  );
}

/** Overlapping avatars of the agents that worked on a record; renders nothing when there are none. */
export function AgentStack({ agents, notes, testId = "agent-tags" }: { agents: AgentKey[]; notes?: Partial<Record<AgentKey, string>>; testId?: string }) {
  if (agents.length === 0) return null;
  const names = agents.map((a) => AGENT[a]).join(", ");
  return (
    <Tip content={<span className="block space-y-1.5">{agents.map((a) => <AgentCard key={a} agent={a} note={notes?.[a]} />)}</span>}>
      <span tabIndex={0} role="img" aria-label={`Worked on by ${names}`} data-testid={testId} data-agents={agents.join(" ")}
        className="inline-flex shrink-0 items-center rounded-full">
        {agents.map((a, i) => <AgentAvatar key={a} agent={a} size="xs" className={cx("ring-2 ring-surface", i > 0 && "-ml-1")} />)}
      </span>
    </Tip>
  );
}

type Eff = Pick<EffectiveState, "candidates" | "verifications" | "drafts">;
export const agentsForCommitment = (eff: Eff, c: Commitment) => commitmentAgents(c, eff);
export const agentsForCandidate = (eff: Eff, c: Candidate) => candidateAgents(c, eff.drafts);

/** Avatar stack for a record, with each agent's contribution to it in the tooltip (D-073). */
export function CommitmentAgents({ eff, c }: { eff: Eff; c: Commitment }) {
  return <AgentStack agents={commitmentAgents(c, eff)} notes={commitmentContributions(c, eff)} />;
}
export function CandidateAgents({ eff, c }: { eff: Eff; c: Candidate }) {
  return <AgentStack agents={candidateAgents(c, eff.drafts)} notes={candidateContributions(c, eff.drafts)} />;
}
