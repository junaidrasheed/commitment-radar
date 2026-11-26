// GENERATED VERBATIM FROM specs/14-prompts.md — edit the spec first, then `npm run prompts` (tests/agents/prompts.test.ts checks they match).
import "server-only";

import { PROMPT as supervisor } from "./supervisor";
import { PROMPT as discovery } from "./discovery";
import { PROMPT as classification } from "./classification";
import { PROMPT as contextInvestigator } from "./contextInvestigator";
import { PROMPT as ownership } from "./ownership";
import { PROMPT as deadline } from "./deadline";
import { PROMPT as challenger } from "./challenger";
import { PROMPT as verification } from "./verification";
import { PROMPT as drafting } from "./drafting";
import { PROMPT as riskEscalation } from "./riskEscalation";
import type { AgentId } from "@/lib/schemas";

/** Agent-specific prompt text (specs/14 §2), keyed by agent ID. */
export const AGENT_PROMPTS: Record<AgentId, string> = { supervisor, discovery, classification, contextInvestigator, ownership, deadline, challenger, verification, drafting, riskEscalation };

export * from "./shared";
