// Agent registry (specs/10 §3).
import "server-only";
import type { AgentId } from "@/lib/schemas";
import { challenger } from "./challenger";
import { classification } from "./classification";
import { contextInvestigator } from "./contextInvestigator";
import { deadline } from "./deadline";
import { discovery } from "./discovery";
import { drafting } from "./drafting";
import { ownership } from "./ownership";
import { riskEscalation } from "./riskEscalation";
import { supervisor } from "./supervisor";
import type { AnyAgentDef } from "./types";
import { verification } from "./verification";

export const AGENTS: Record<AgentId, AnyAgentDef> = {
  supervisor, discovery, classification, contextInvestigator, ownership, deadline, challenger, verification, drafting, riskEscalation,
};
