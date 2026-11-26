// specs/12 §8 — agent runtime: tool loop (native or JSON protocol), validation, one repair, item fallbacks, events.
import "server-only";
import { z } from "zod";
import { appError, type AppError, type RunEvent, type ToolMode } from "@/lib/schemas";
import { runTool, serialiseResult, toolList, toolSpecs, type LedgerEntry } from "@/lib/tools/registry";
import type { ToolContext } from "@/lib/tools/types";
import { LlmError, type ChatMessage, type LlmClient, type LlmResponse } from "./llm";
import { AGENT_PROMPTS, BUDGET_MESSAGE, jsonProtocol, LAST_CHANCE_MESSAGE, outputSchemaLine, PREAMBLE, repairMessage, repeatCallReply, UNTRUSTED_DATA_LINE } from "./prompts";
import type { AgentDef, AnyAgentDef, ItemError } from "./types";

/** Strip optional/nullable/default/pipe wrappers to reach the underlying schema. */
function unwrap(s: z.ZodType): z.ZodType {
  let x: z.ZodType = s;
  for (;;) {
    if (x instanceof z.ZodDefault || x instanceof z.ZodOptional || x instanceof z.ZodNullable) x = x.unwrap() as z.ZodType;
    else if (x instanceof z.ZodPipe) x = x.in as z.ZodType;
    else return x;
  }
}

/**
 * D-064: validate each element of the output's top-level arrays on its own and remove the invalid ones.
 * Returns null when the output isn't an object or nothing was removed.
 */
export function salvageItems(schema: z.ZodType, raw: unknown): { value: Record<string, unknown>; dropped: ItemError[] } | null {
  const obj = unwrap(schema);
  if (!(obj instanceof z.ZodObject) || !raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const value: Record<string, unknown> = { ...(raw as Record<string, unknown>) };
  const dropped: ItemError[] = [];
  for (const [key, field] of Object.entries(obj.shape as Record<string, z.ZodType>)) {
    const arr = unwrap(field);
    const items = value[key];
    if (!(arr instanceof z.ZodArray) || !Array.isArray(items)) continue;
    value[key] = items.filter((item, i) => {
      const r = (arr.element as z.ZodType).safeParse(item);
      if (r.success) return true;
      const id = item && typeof item === "object" ? ((item as Record<string, unknown>).spanId ?? (item as Record<string, unknown>).candidateId) : undefined;
      const issue = r.error.issues[0];
      dropped.push({ itemRef: typeof id === "string" ? id : `${key}[${i}]`, reason: issue ? `${issue.path.join(".") || "item"}: ${issue.message}` : "invalid item" });
      return false;
    });
  }
  return dropped.length ? { value, dropped } : null;
}

/** specs/14 §1.6 (D-063): the agent's exact output schema as compact JSON Schema, generated once per agent. */
const schemaText = new Map<string, string>();
export function outputSchemaFor(def: AnyAgentDef): string {
  let t = schemaText.get(def.id);
  if (t === undefined) {
    const { $schema: _drop, ...schema } = z.toJSONSchema(def.output, { io: "input", unrepresentable: "any" }) as Record<string, unknown>;
    void _drop;
    t = outputSchemaLine(JSON.stringify(schema));
    schemaText.set(def.id, t);
  }
  return t;
}

type Body<E> = E extends RunEvent ? Omit<E, "runId" | "stepId" | "t" | "seq"> : never;
export type EmitBody = Body<RunEvent>;
export type Emit = (e: EmitBody) => void;

export type RunAgentOptions<I> = {
  input: I;
  ctx: ToolContext;
  llm: LlmClient;
  emit: Emit;
  /** min(stepCap, allowedCalls) from the budget guard. */
  callLimit: number;
  toolMode: ToolMode | "auto";
  signal?: AbortSignal;
  /** Injectable for tests (retry back-off). */
  sleep?: (ms: number) => Promise<void>;
};

export type RunAgentResult<R> = { output: R; llmCalls: number; toolCalls: number; toolMode: ToolMode };

export class StepFailure extends Error {
  constructor(readonly error: AppError, readonly llmCalls: number, readonly toolCalls: number) {
    super(error.message);
  }
}

const summary = (s: string) => (s.length > 200 ? s.slice(0, 197) + "…" : s) || "—";

function parseJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("No JSON object found");
  return JSON.parse(t.slice(start, end + 1));
}

function summariseResult(entry: LedgerEntry): string {
  if (!entry.result.ok) return summary(`${entry.result.error.code}: ${entry.result.error.message}`);
  const r = entry.result.result;
  if (Array.isArray(r)) return summary(`${r.length} result${r.length === 1 ? "" : "s"}`);
  if (r && typeof r === "object") return summary(Object.keys(r).slice(0, 6).join(", "));
  return summary(String(r));
}

/** Stable JSON for comparing tool arguments regardless of key order. */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v);
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function runAgent<I, O, R>(def: AgentDef<I, O, R>, o: RunAgentOptions<I>): Promise<RunAgentResult<R>> {
  const sleep = o.sleep ?? defaultSleep;
  let mode: ToolMode = o.toolMode === "json" ? "json" : "native";
  let temperature: number | undefined = 0;
  let llmCalls = 0;
  let toolCalls = 0;
  let budgetSent = false;
  let lastChanceSent = false;
  let repaired = false;
  /** D-065: tool + canonical args → the call ID that already ran in this step. */
  const seen = new Map<string, string>();
  const ledger: LedgerEntry[] = [];
  const fail = (code: AppError["code"], message?: string): never => {
    throw new StepFailure(appError(code, message), llmCalls, toolCalls);
  };

  const system = () => [PREAMBLE, AGENT_PROMPTS[def.id], outputSchemaFor(def), mode === "json" ? jsonProtocol(toolList(def.tools)) : ""].filter(Boolean).join("\n\n");
  const messages: ChatMessage[] = [
    { role: "system", content: system() },
    { role: "user", content: `${UNTRUSTED_DATA_LINE}\n\n${def.render({ input: o.input, ctx: o.ctx })}` },
  ];

  async function call(): Promise<LlmResponse> {
    for (let attempt = 0; ; attempt++) {
      if (o.signal?.aborted) fail("STEP_TIMEOUT");
      const started = Date.now();
      try {
        const res = await o.llm.complete({
          messages, maxTokens: def.maxTokens, temperature, signal: o.signal,
          tools: mode === "native" && def.tools.length ? toolSpecs(def.tools) : undefined,
        });
        llmCalls++;
        o.emit({ type: "llm_call", callIndex: llmCalls, inputTokens: res.inputTokens, outputTokens: res.outputTokens, costUsd: res.costUsd, ms: Date.now() - started });
        return res;
      } catch (e) {
        const err = e instanceof LlmError ? e : new LlmError("INTERNAL", "Unexpected model client error");
        if (err.flags.temperatureRejected && temperature !== undefined) {
          temperature = undefined;
          o.emit({ type: "note", message: "The model gateway rejected temperature 0; using its default" });
          attempt--;
          continue;
        }
        if (err.flags.toolsUnsupported && mode === "native" && o.toolMode === "auto") {
          mode = "json";
          messages[0] = { role: "system", content: system() };
          o.emit({ type: "note", message: "Native tool calling is not supported; switched to the JSON action protocol" });
          attempt--;
          continue;
        }
        if (err.flags.transient && attempt < 2) {
          await sleep(attempt === 0 ? 1000 : 4000);
          continue;
        }
        return fail(err.code, err.message);
      }
    }
  }

  function execTool(name: string, args: unknown): { callId: string; content: string } {
    const callId = `c${ledger.length + 1}`;
    o.emit({ type: "tool_called", callId, tool: name, argsSummary: summary(JSON.stringify(args ?? {})) });
    const result = runTool(name, args, o.ctx, def.tools);
    const entry: LedgerEntry = { callId, tool: name, args, result };
    ledger.push(entry);
    toolCalls++;
    o.emit({ type: "tool_result", callId, ok: result.ok, resultSummary: summariseResult(entry), ...(result.ok ? {} : { errorCode: result.error.code }) });
    return { callId, content: serialiseResult(callId, result) };
  }

  /** Validate a final answer. Returns the result to emit, or null after asking for a repair. */
  function finish(raw: unknown): R | null {
    let parsed = def.output.safeParse(raw);
    let outputErrors: string[] = [];
    let itemErrors: ItemError[] = [];
    let result: R | undefined;
    // D-064: a malformed array item is an item error; only a wrong overall shape is an output error.
    if (!parsed.success) {
      const s = salvageItems(def.output, raw);
      const again = s ? def.output.safeParse(s.value) : null;
      if (s && again?.success) { parsed = again; itemErrors = s.dropped; }
    }
    if (!parsed.success) outputErrors = [z.prettifyError(parsed.error)];
    else {
      const pc = def.postCheck(parsed.data, { input: o.input, ctx: o.ctx, ledger });
      outputErrors = pc.outputErrors;
      itemErrors = [...itemErrors, ...pc.itemErrors];
      result = pc.result;
      for (const n of pc.notes ?? []) o.emit({ type: "note", message: summary(n) });
    }
    if (outputErrors.length === 0 && itemErrors.length === 0) return result!;
    const issues = [...outputErrors, ...itemErrors.map((i) => `${i.itemRef}: ${i.reason}`)].join("; ").slice(0, 600);
    const canRepair = !repaired && llmCalls < o.callLimit;
    o.emit({ type: "validation_failed", issues: issues || "Invalid output", willRetry: canRepair });
    if (canRepair) {
      repaired = true;
      messages.push({ role: "user", content: repairMessage(issues) });
      return null;
    }
    if (outputErrors.length > 0) fail("OUTPUT_INVALID");
    for (const i of itemErrors) o.emit({ type: "dropped", itemRef: i.itemRef, reason: summary(i.reason) });
    return result!;
  }

  while (llmCalls < o.callLimit) {
    const res = await call();
    let toolRequests: { id: string; name: string; args: unknown }[] = [];
    let final: unknown = undefined;
    let hasFinal = false;

    if (mode === "native") {
      if (res.toolCalls.length) {
        toolRequests = res.toolCalls.map((t) => {
          let args: unknown = {};
          try { args = JSON.parse(t.arguments || "{}"); } catch { args = { __unparseable: t.arguments.slice(0, 200) }; }
          return { id: t.id, name: t.name, args };
        });
        messages.push({ role: "assistant", content: res.content, tool_calls: res.toolCalls.map((t) => ({ id: t.id, type: "function", function: { name: t.name, arguments: t.arguments } })) });
      } else {
        messages.push({ role: "assistant", content: res.content ?? "" });
        try { final = parseJson(res.content ?? ""); hasFinal = true; } catch { final = undefined; hasFinal = true; }
      }
    } else {
      messages.push({ role: "assistant", content: res.content ?? "" });
      let obj: unknown;
      try { obj = parseJson(res.content ?? ""); } catch { obj = undefined; }
      const rec = (obj ?? {}) as { tool?: unknown; args?: unknown; final?: unknown };
      if (typeof rec.tool === "string" && !("final" in rec)) toolRequests = [{ id: "", name: rec.tool, args: rec.args ?? {} }];
      else { final = "final" in rec ? rec.final : obj; hasFinal = true; }
    }

    if (toolRequests.length) {
      const reply = (id: string, text: string) => {
        if (mode === "native") messages.push({ role: "tool", tool_call_id: id, content: JSON.stringify({ note: text }) });
        else messages.push({ role: "user", content: JSON.stringify({ tool_result: { note: text } }) });
      };
      if (budgetSent) {
        // D-065: one last chance to answer; a second tool request after the budget message fails the step.
        if (lastChanceSent) fail("TOOL_CAP");
        lastChanceSent = true;
        for (const t of toolRequests) reply(t.id, LAST_CHANCE_MESSAGE);
        if (mode === "json") messages.push({ role: "user", content: LAST_CHANCE_MESSAGE });
        o.emit({ type: "note", message: "Tool budget already used; asked the agent for its final answer" });
        continue;
      }
      for (const t of toolRequests) {
        const key = `${t.name}:${canonical(t.args)}`;
        const earlier = seen.get(key);
        if (earlier) {
          reply(t.id, repeatCallReply(earlier));
          o.emit({ type: "note", message: summary(`Repeated ${t.name} call not re-run (same as ${earlier})`) });
          continue;
        }
        if (toolCalls >= def.toolCap) {
          const refused = JSON.stringify({ error: { code: "BAD_ARGS", message: "Tool budget reached" } });
          if (mode === "native") messages.push({ role: "tool", tool_call_id: t.id, content: refused });
          continue;
        }
        const r = execTool(t.name, t.args);
        seen.set(key, r.callId);
        if (mode === "native") messages.push({ role: "tool", tool_call_id: t.id, content: r.content });
        else messages.push({ role: "user", content: JSON.stringify({ tool_result: JSON.parse(r.content) }) });
      }
      if (toolCalls >= def.toolCap) {
        messages.push({ role: "user", content: BUDGET_MESSAGE });
        budgetSent = true;
      }
      continue;
    }

    if (hasFinal) {
      const r = finish(final);
      // The step handler emits handoff, then `output` immediately before step_completed (specs/11 §8).
      if (r !== null) return { output: r, llmCalls, toolCalls, toolMode: mode };
    }
  }
  // Out of calls: a pending repair or an unfinished tool loop.
  return fail(repaired ? "OUTPUT_INVALID" : "TOOL_CAP");
}
