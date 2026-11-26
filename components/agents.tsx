"use client";
// Agent identity (specs/10 §1a, D-060): one-word name, role and a line-icon avatar on a violet-tinted circle.
import {
  CalendarClock, Cog, FileCheck2, History, ListChecks, PenLine, Radar, ScanSearch, ShieldQuestion, Tags, UserSearch, type LucideIcon,
} from "lucide-react";
import type { AgentId, Candidate, Commitment } from "@/lib/schemas";
import { candidateAgents, commitmentAgents } from "@/lib/engines/provenance";
import type { EffectiveState } from "@/lib/engines/effective";
import { AGENT, AGENT_ROLE } from "@/lib/client/format";
import { Tip, cx } from "./ui";

export type AgentKey = AgentId | "assemble";

const ICON: Record<AgentKey, LucideIcon> = {
  supervisor: ListChecks, discovery: ScanSearch, classification: Tags, contextInvestigator: History, ownership: UserSearch,
  deadline: CalendarClock, challenger: ShieldQuestion, verification: FileCheck2, drafting: PenLine, riskEscalation: Radar, assemble: Cog,
};

const SIZE = { xs: "size-5 [&_svg]:size-3", sm: "size-6 [&_svg]:size-3.5", md: "size-8 [&_svg]:size-4" } as const;

/** Decorative avatar; callers always show the name or give an accessible label next to it. */
export function AgentAvatar({ agent, size = "sm", className }: { agent: AgentKey; size?: keyof typeof SIZE; className?: string }) {
  const Icon = ICON[agent];
  const engine = agent === "assemble";
  return (
    <span aria-hidden data-agent={agent}
      className={cx("inline-flex shrink-0 items-center justify-center rounded-full border",
        engine ? "border-border bg-bg text-muted-text" : "border-violet/30 bg-violet/10 text-violet-text", SIZE[size], className)}>
      <Icon />
    </span>
  );
}

/** Tooltip body: name, role, and "no AI" for the engine. */
export function AgentCard({ agent }: { agent: AgentKey }) {
  return (
    <span className="block">
      <span className="font-semibold">{AGENT[agent]}</span>{agent === "assemble" ? " (no AI)" : " agent"}
      <span className="block opacity-90">{AGENT_ROLE[agent]}</span>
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
export function AgentStack({ agents, testId = "agent-tags" }: { agents: AgentKey[]; testId?: string }) {
  if (agents.length === 0) return null;
  const names = agents.map((a) => AGENT[a]).join(", ");
  return (
    <Tip content={<span className="block space-y-1.5">{agents.map((a) => <AgentCard key={a} agent={a} />)}</span>}>
      <span tabIndex={0} role="img" aria-label={`Worked on by ${names}`} data-testid={testId} data-agents={agents.join(" ")}
        className="inline-flex shrink-0 items-center rounded-full">
        {agents.map((a, i) => <AgentAvatar key={a} agent={a} size="xs" className={cx("ring-2 ring-surface", i > 0 && "-ml-1.5")} />)}
      </span>
    </Tip>
  );
}

type Eff = Pick<EffectiveState, "candidates" | "verifications" | "drafts">;
export const agentsForCommitment = (eff: Eff, c: Commitment) => commitmentAgents(c, eff);
export const agentsForCandidate = (eff: Eff, c: Candidate) => candidateAgents(c, eff.drafts);
