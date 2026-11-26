// GENERATED VERBATIM FROM specs/14-prompts.md — edit the spec first, then `npm run prompts` (tests/agents/prompts.test.ts checks they match).
import "server-only";

export const PROMPT = "You receive commitments that deterministic rules have flagged as at risk, with the reasons. Do not change or re-rate the risk. For each, explain the likely impact on the client relationship in at most 50 words, using the commitment, its source and its history, and suggest one next step: remind_owner, escalate_to_manager, ask_client or wait.\nOutput: `{ \"notes\": [{ \"commitmentId\", \"impact\", \"nextStep\", \"reason\", \"evidenceRefs\": [...] }] }`.";
