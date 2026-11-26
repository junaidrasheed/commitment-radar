import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { match, totals } from "@/lib/engines/evalMatch";
import { RunEvent } from "@/lib/schemas";
import { AnswerKey } from "@/lib/schemas/eval";
import { applyRun, emptyOverlay } from "@/lib/state/reducer";
import { parseRecording, replayTo } from "@/lib/state/replay";
import { gatewayKind, runEval, summaryLine } from "@/scripts/eval-core";
import { toRecording } from "@/scripts/record-run";
import { agentLlm, final, type Handlers } from "../state/scenario";
import { t1Handlers } from "../state/t1.scenario";

const noop: Handlers = {
  supervisor: () => final({ checks: ["OWNER", "DEADLINE"], contextQuestions: [], participantsToResolve: [], notes: "", reason: "r" }),
  discovery: () => final({ spans: [], injectionSuspected: false, notes: "" }),
  classification: () => final({ spans: [], updateProposals: [], notes: "" }),
};

describe("eval (specs/16 §3) with a scripted model", () => {
  it("scores T1 in full and reports calls", async () => {
    const { report, logs } = await runEval({ llm: agentLlm(t1Handlers), sources: ["T1"], maxLlmCalls: 240, toolMode: "native", commit: "abc1234", env: {}, sleep: async () => {} });
    expect(report.accuracy.totals).toMatchObject({ keyCount: 5, matched: 5, recall: 1, precision: 1 });
    expect(report.totalLlmCalls).toBe(8);
    expect(report.runs[0]).toMatchObject({ sourceId: "T1", status: "completed" });
    expect(logs.T1![0]!.type).toBe("run_header");
    expect(summaryLine(report)).toMatch(/^recall 5\/5 · precision 5\/5 · owner 5\/5 · deadline 5\/5 · traps 3\/3 · injection n\/a · 8 calls/);
  });

  it("stops before a run that could exceed the call limit", async () => {
    const { report } = await runEval({ llm: agentLlm(noop), sources: ["T2", "T3", "T5"], maxLlmCalls: 50, toolMode: "native", commit: "abc1234", env: {}, sleep: async () => {} });
    // 3 calls per scripted run: T2 (0 + 45 ≤ 50) and T3 (3 + 45 ≤ 50) start; T5 (6 + 45 > 50) does not.
    expect(report.runs.map((r) => r.sourceId)).toEqual(["T2", "T3"]);
    expect(report.aborted).toBe(true);
  });
});

describe("gateway kind (specs/16 §3, D-066)", () => {
  it("only a gateway on this machine counts as local", () => {
    for (const u of ["http://localhost:11434/v1", "http://127.0.0.1:4000", "http://[::1]:11434/v1", "http://ollama.localhost/v1"]) expect(gatewayKind(u)).toBe("local");
    for (const u of ["https://gateway.example.com/v1", "https://localhost.example.com", "not a url"]) expect(gatewayKind(u)).toBe("organizer");
  });
  it("reports default to the organizer gateway", async () => {
    const { report } = await runEval({ llm: agentLlm(noop), sources: ["T2"], maxLlmCalls: 50, toolMode: "native", commit: "abc1234", env: {}, sleep: async () => {} });
    expect(report.gateway).toBe("organizer");
  });
});

describe("recording (specs/16 §4)", () => {
  it("rewrites the live run ID, keeps candidate keys, and replays to the same result", async () => {
    const { logs } = await runEval({ llm: agentLlm(t1Handlers), sources: ["T1"], maxLlmCalls: 240, toolMode: "native", commit: "abc1234", env: {}, sleep: async () => {} });
    const events = logs.T1!;
    const liveId = events[0]!.runId;
    const text = toRecording(events, liveId, "rec-wf1-t1", { recordedAt: 1764000000000, commit: "abc1234", promptVersion: "p2", model: "m", toolMode: "native" });
    // Only the header keeps the live ID (as liveRunId); every other event uses the recording ID.
    expect(text.split("\n").slice(1).join("\n")).not.toContain(`"${liveId}"`);
    const parsed = parseRecording(text);
    for (const e of parsed) expect(RunEvent.safeParse(e).success).toBe(true);
    expect(parsed[0]).toMatchObject({ type: "run_header", mode: "recorded", liveRunId: liveId, runId: "rec-wf1-t1" });
    const run = replayTo(parsed);
    expect(run.status).toBe("completed");
    const o = applyRun(emptyOverlay("ws-kestrel", "1.0.0", "2026-11-25T18:00:00+05:00"), run, { ids: { audit: () => "AU-rec00000" }, nowDemo: "2026-11-25T18:00:00+05:00", realNow: 0, candidates: [] });
    const cands = Object.values(o.candidates);
    expect(cands).toHaveLength(5);
    expect(cands.every((c) => c.runId === "rec-wf1-t1" && c.id.startsWith(`CD-${liveId.slice(-8)}-`))).toBe(true);
    expect(o.appliedRecordedRuns).toEqual(["rec-wf1-t1"]);
  });
});

// specs/16 §5: once the accuracy bundle exists, recomputing it from the bundled logs must give the same numbers.
describe("accuracy bundle", () => {
  const path = join(process.cwd(), "data/recorded/accuracy.json");
  const bundle = JSON.parse(readFileSync(path, "utf8"));
  it.skipIf(bundle.status !== "recorded")("matches a recomputation from the bundled run logs", () => {
    const sources = bundle.accuracy.sources.map((s: { sourceId: string }) => {
      const events = readFileSync(join(process.cwd(), "data/recorded/eval", `${s.sourceId}.ndjson`), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
      const header = events[0];
      const run = replayTo([{ ...header, mode: "recorded" }, ...events.slice(1)]);
      const o = applyRun(emptyOverlay("ws-kestrel", "1.0.0", "2026-11-25T18:00:00+05:00"), run, { ids: { audit: () => "AU-acc00000" }, nowDemo: "2026-11-25T18:00:00+05:00", realNow: 0, candidates: [] });
      const key = AnswerKey.parse(JSON.parse(readFileSync(join(process.cwd(), "data/answer-keys", `${s.sourceId}.json`), "utf8")));
      return match(s.sourceId, Object.values(o.candidates), Object.values(o.observations), key);
    });
    expect(totals(sources)).toEqual(bundle.accuracy);
  });
  it("never shows invented numbers before an eval exists", () => {
    if (bundle.status !== "recorded") expect(bundle).toEqual({ status: "not_recorded" });
    expect(existsSync(path)).toBe(true);
  });
});
