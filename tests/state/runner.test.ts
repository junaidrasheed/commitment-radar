import { describe, expect, it } from "vitest";
import { LlmError } from "@/lib/agents/llm";
import { inProcessTransport } from "@/lib/server/inProcess";
import { data } from "@/lib/server/data";
import { appError } from "@/lib/schemas";
import { TransportError, WorkflowRun, type Subject, type Transport } from "@/lib/state/runner";
import { agentLlm, final, type Handlers } from "./scenario";
import { t1Handlers } from "./t1.scenario";

const NOW = "2026-11-25T18:00:00+05:00";
const d = data();
const T1: Subject = { workflow: "extraction", sourceId: "T1", projectId: "PR-ATLAS", workspaceId: "ws-kestrel", timezone: "Asia/Karachi", projectCommitments: d.seedCommitments.filter((c) => c.projectId === "PR-ATLAS") };
const make = (handlers: Handlers, extra: Partial<ConstructorParameters<typeof WorkflowRun>[0]> = {}) => {
  const llm = agentLlm(handlers);
  const sleeps: number[] = [];
  const r = new WorkflowRun({ subject: T1, transport: inProcessTransport(llm, { env: {}, toolMode: "native", sleep: async () => {} }), clockNow: NOW, sleep: async (ms) => { sleeps.push(ms); }, ...extra });
  return { r, llm, sleeps };
};
const status = (r: WorkflowRun) => Object.fromEntries(r.run.steps.map((s) => [s.id, s.status]));

describe("runner failure policy (specs/12 §1a, §5)", () => {
  it("a degradable planner failure uses the default plan and the run continues", async () => {
    const { r, sleeps } = make({ ...t1Handlers, supervisor: () => final({ bad: true }) });
    const run = await r.start();
    expect(status(r).plan).toBe("degraded");
    expect(run.steps[0]!.output).toMatchObject({ defaulted: true, plan: { checks: ["OWNER", "DEADLINE", "DUPLICATES"] } });
    expect(run.status).toBe("completed");
    expect(sleeps).toEqual([3000]); // one automatic retry after 3 s
    expect(run.events.some((e) => e.type === "note" && e.message.includes("degraded"))).toBe(true);
  });

  it("a blocking failure keeps the run open; a manual retry completes it", async () => {
    let fail = true;
    const { r } = make({ ...t1Handlers, classification: (t) => (fail ? final({ bad: true }) : t1Handlers.classification!(t)) });
    await r.start();
    expect(r.run.status).toBe("running");
    expect(status(r)).toMatchObject({ classify: "failed", owner: "waiting", challenge: "waiting" });
    fail = false;
    const run = await r.retry("classify");
    expect(run.status).toBe("completed");
    expect(run.steps.find((s) => s.id === "classify")!.attempt).toBe(3);
  });

  it("degraded owner and deadline steps leave fields unresolved with resolution_failed", async () => {
    const { r } = make({ ...t1Handlers, ownership: () => { throw new LlmError("LLM_UNAVAILABLE", "x"); }, deadline: () => { throw new LlmError("LLM_UNAVAILABLE", "x"); } });
    const run = await r.start();
    expect(status(r)).toMatchObject({ owner: "degraded", deadline: "degraded", assemble: "completed" });
    const cands = (run.steps.find((s) => s.id === "assemble")!.output as { candidates: { reviewReasons: string[] }[] }).candidates;
    expect(cands.every((c) => c.reviewReasons.includes("resolution_failed"))).toBe(true);
  });

  it("a terminal error ends the run as failed", async () => {
    const { r } = make({ ...t1Handlers, discovery: () => { throw new LlmError("LLM_BUDGET", "spent"); } });
    const run = await r.start();
    expect(run.status).toBe("failed");
    expect(run.events.at(-1)).toMatchObject({ type: "run_failed", error: { code: "LLM_BUDGET" } });
  });

  it("the run cap stops scheduling before a step would exceed it", async () => {
    const { r } = make(t1Handlers, { runCap: 9 });
    const run = await r.start();
    expect(run.status).toBe("failed");
    expect(run.events.at(-1)).toMatchObject({ type: "run_failed", error: { code: "RUN_CAP" } });
    expect(run.llmCalls).toBeLessThanOrEqual(9);
  });

  it("a transport error before streaming is handled like a step failure", async () => {
    const transport: Transport = () => { throw new TransportError(appError("NO_ACCESS")); };
    const r = new WorkflowRun({ subject: T1, transport, clockNow: NOW, sleep: async () => {} });
    const run = await r.start();
    expect(run.status).toBe("failed");
    expect(run.events.at(-1)).toMatchObject({ type: "run_failed", error: { code: "NO_ACCESS" } });
  });

  it("cancel marks running steps cancelled", async () => {
    let release: () => void = () => {};
    const transport: Transport = async function* () { await new Promise<void>((res) => { release = res; }); };
    const r = new WorkflowRun({ subject: T1, transport, clockNow: NOW, sleep: async () => {} });
    const started = r.start();
    await new Promise((res) => setTimeout(res, 10));
    const run = r.cancel();
    release();
    await started;
    expect(run.status).toBe("cancelled");
    expect(run.events.some((e) => e.type === "step_failed" && e.error.code === "CANCELLED")).toBe(true);
  });

  it("verification refuses a commitment that is not done-reported", async () => {
    const open = d.seedCommitments.find((c) => c.id === "C-04")!;
    const r = new WorkflowRun({ subject: { workflow: "verification", commitment: open }, transport: inProcessTransport(agentLlm({})), clockNow: NOW, sleep: async () => {} });
    expect((await r.start()).status).toBe("failed");
  });
});

describe("view-only replay of a saved live run (D-071)", () => {
  it("rebuilds the run step by step without changing it; the end equals the saved run", async () => {
    const { r } = make(t1Handlers);
    const saved = await r.start();
    const copy = JSON.stringify(saved);
    const { replaySaved } = await import("@/lib/state/replay");
    const start = replaySaved(saved, -1);
    expect(start.status).toBe("running");
    expect(start.steps.every((s) => s.status === "waiting")).toBe(true);
    const mid = replaySaved(saved, Math.floor(saved.events.length / 2));
    expect(mid.steps.some((s) => s.status === "completed")).toBe(true);
    expect(mid.steps.some((s) => s.status !== "completed")).toBe(true);
    const end = replaySaved(saved, saved.events.length - 1);
    expect(end.status).toBe("completed");
    expect(end.steps.map((s) => s.status)).toEqual(saved.steps.map((s) => s.status));
    expect(end.llmCalls).toBe(saved.llmCalls);
    expect(JSON.stringify(saved)).toBe(copy); // pure
  });
});
