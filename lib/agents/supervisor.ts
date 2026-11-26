// specs/10 §3.1 — Supervisor (planner).
import "server-only";
import { validatePlan } from "@/lib/engines/plan";
import { ExtractionPlan, type PlanInput, type PlanResult } from "@/lib/schemas";
import { currentSource, FEATURES, inputBlock } from "./helpers";
import type { AgentDef } from "./types";

export const supervisor: AgentDef<PlanInput, ExtractionPlan, PlanResult> = {
  id: "supervisor",
  tools: ["get_source_outline", "list_participants", "find_related_sources"],
  toolCap: 3,
  maxTokens: 3000,
  output: ExtractionPlan,
  render: ({ input, ctx }) => {
    const src = currentSource(ctx);
    const earlier = [...ctx.data.sources.values()].some((s) => s.source.projectId === src.projectId && Date.parse(s.source.startedAt) < Date.parse(src.startedAt));
    return inputBlock({ sourceId: src.id, projectId: src.projectId, existingProjectCommitments: input.projectCommitments.length, earlierSourcesExist: earlier, isFollowUp: src.isFollowUpOf !== null });
  },
  postCheck: (out, { ctx }) => {
    const src = currentSource(ctx);
    const segIds = new Set(ctx.data.sources.get(src.id)!.segments.map((s) => s.id));
    return { result: validatePlan(out, src, segIds, FEATURES.followUps), outputErrors: [], itemErrors: [] };
  },
};
