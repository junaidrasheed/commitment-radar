// specs/10 — agent definition contract.
import "server-only";
import type { z } from "zod";
import type { AgentId } from "@/lib/schemas";
import type { LedgerEntry } from "@/lib/tools/registry";
import type { ToolContext } from "@/lib/tools/types";

export type ItemError = { itemRef: string; reason: string };

/**
 * Post-check result. `result` already has every item fallback applied (specs/12 §8): it is emitted only when
 * there are no `outputErrors` and either no `itemErrors` or the repair attempt is spent.
 */
export type PostCheck<R> = { result: R; outputErrors: string[]; itemErrors: ItemError[]; notes?: string[] };

export type AgentEnv<I> = { input: I; ctx: ToolContext; ledger: LedgerEntry[] };

export type AgentDef<I, O, R> = {
  id: AgentId;
  tools: string[];
  toolCap: number;
  maxTokens: number;
  output: z.ZodType<O>;
  /** User-message body (after the untrusted-data line): <data> blocks for source/artifact text, <input> JSON for structure. */
  render: (env: Omit<AgentEnv<I>, "ledger">) => string;
  postCheck: (output: O, env: AgentEnv<I>) => PostCheck<R>;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyAgentDef = AgentDef<any, any, any>;
