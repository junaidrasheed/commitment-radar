import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { codeMatches, pktDay, runsLeft, signCookie, verifyCookie } from "@/lib/server/access";
import { RateLimiter } from "@/lib/server/rateLimit";
import { prepareStep, runStep } from "@/lib/server/steps";
import { data } from "@/lib/server/data";
import { RunEvent, type StepRequest } from "@/lib/schemas";
import { agentLlm, final } from "../state/scenario";
import { vspan } from "../fixtures";

const SECRET = "test-secret-not-real-0123456789";
const T0 = Date.parse("2026-11-25T20:00:00+05:00");

describe("access cookie (specs/12 §4)", () => {
  const cookie = signCookie({ iat: T0, day: pktDay(T0), runs: 1 }, SECRET);
  it("round-trips and resets runs on a new PKT day", () => {
    expect(verifyCookie(cookie, SECRET, T0 + 1000)).toEqual({ iat: T0, day: "2026-11-25", runs: 1 });
    const nextDay = Date.parse("2026-11-26T00:30:00+05:00");
    expect(verifyCookie(cookie, SECRET, nextDay)).toMatchObject({ day: "2026-11-26", runs: 0 });
  });
  it("rejects tampering, a wrong secret and age ≥ 12 h", () => {
    const [p, s] = cookie.split(".");
    const forged = Buffer.from(JSON.stringify({ iat: T0, day: "2026-11-25", runs: 0 })).toString("base64url");
    expect(verifyCookie(`${forged}.${s}`, SECRET, T0)).toBeNull();
    expect(verifyCookie(`${p}.${s}`, "other-secret", T0)).toBeNull();
    expect(verifyCookie(cookie, SECRET, T0 + 12 * 3600_000)).toBeNull();
    expect(verifyCookie(undefined, SECRET, T0)).toBeNull();
    expect(verifyCookie("garbage", SECRET, T0)).toBeNull();
  });
  it("code comparison and runs left", () => {
    expect(codeMatches("abc", "abc")).toBe(true);
    expect(codeMatches("abc", "abcd")).toBe(false);
    expect(runsLeft({ iat: T0, day: "2026-11-25", runs: 1 })).toBe(2);
    expect(runsLeft(null)).toBe(0);
  });
});

describe("rate limiter", () => {
  it("allows max hits per window", () => {
    const l = new RateLimiter(2, 1000);
    expect([l.hit("a", 0), l.hit("a", 1), l.hit("a", 2), l.hit("b", 2)]).toEqual([true, true, false, true]);
    expect(l.blocked("a", 500)).toBe(true);
    expect(l.hit("a", 1001)).toBe(true);
  });
});

const req = (o: Partial<StepRequest>): StepRequest => ({
  runId: "run-0a1b2c3d", workflow: "extraction", stepId: "discover", attempt: 1, subjectId: "T1", clockNow: "2026-11-25T18:00:00+05:00",
  runLlmCallsSoFar: 0, allowedCalls: 8, seqStart: 5, inputs: { plan: { checks: ["OWNER", "DEADLINE"], contextQuestions: [], participantsToResolve: [], notes: "", reason: "r" } }, ...o,
});

describe("step handler validation (specs/12 §2, §4)", () => {
  it("accepts a valid request", () => expect(prepareStep(req({}), {}).ok).toBe(true));
  it.each([
    ["client step", { stepId: "assemble" }, 400],
    ["unknown step", { stepId: "nope" }, 400],
    ["bad inputs", { inputs: { plan: 1 } }, 400],
    ["unknown source", { subjectId: "T9" }, 404],
    ["context-only source", { subjectId: "S-00" }, 400],
    ["risk review (SHOULD, not built)", { workflow: "risk_review" as const, stepId: "risk_notes", subjectId: "ws-kestrel" }, 400],
  ])("rejects %s", (_n, o, status) => {
    const r = prepareStep(req(o as Partial<StepRequest>), {});
    expect(r).toMatchObject({ ok: false, status });
  });
  it("rejects tampered evidence offsets and unknown people", () => {
    const span = vspan("SP-001", "T1-008");
    const tampered = { ...span, evidence: { ...span.evidence, startOffset: span.evidence.startOffset + 1 } };
    const plan = { checks: ["OWNER", "DEADLINE"], contextQuestions: [], participantsToResolve: [], notes: "", reason: "r" };
    expect(prepareStep(req({ stepId: "classify", inputs: { plan, spans: [tampered], projectCommitments: [] } }), {})).toMatchObject({ ok: false, status: 400 });
    expect(prepareStep(req({ stepId: "classify", inputs: { plan, spans: [span], projectCommitments: [] } }), {}).ok).toBe(true);
    const c02 = data().seedCommitments.find((c) => c.id === "C-02")!;
    const bad = { ...c02, owner: { personId: "P-99", teamId: null } };
    expect(prepareStep(req({ workflow: "verification", stepId: "verify", subjectId: "C-02", inputs: { commitment: bad } }), {})).toMatchObject({ ok: false, status: 404 });
  });
  it("RUN_CAP when the run is spent; MAX_LLM_CALLS_PER_RUN lowers the cap", () => {
    expect(prepareStep(req({ runLlmCallsSoFar: 45 }), {})).toMatchObject({ ok: false, status: 429, error: { code: "RUN_CAP" } });
    expect(prepareStep(req({ runLlmCallsSoFar: 20 }), { MAX_LLM_CALLS_PER_RUN: "20" })).toMatchObject({ ok: false, error: { code: "RUN_CAP" } });
  });
  it("frames events: seq from seqStart, output right before step_completed", async () => {
    const p = prepareStep(req({}), {});
    if (!p.ok) throw new Error("prepare failed");
    const events: RunEvent[] = [];
    const llm = agentLlm({ discovery: () => final({ spans: [{ spanId: "SP-001", segmentId: "T1-008", quote: "I'll send the revised API integration plan", speakerLabel: "Omar", cue: "obligation", relatedSpanIds: [] }], injectionSuspected: false, notes: "" }) });
    await runStep(p.prepared, { llm, toolMode: "native" }, (e) => events.push(e));
    expect(events.map((e) => e.type)).toEqual(["step_started", "llm_call", "handoff", "output", "step_completed"]);
    expect(events.map((e) => e.seq)).toEqual([5, 6, 7, 8, 9]);
    for (const e of events) expect(RunEvent.safeParse(e).success).toBe(true);
  });
});

describe("POST /api/step error paths (no model call)", () => {
  const saved = { ...process.env };
  beforeEach(() => {
    Object.assign(process.env, { LITELLM_BASE_URL: "http://127.0.0.1:9", LITELLM_API_KEY: "test-key-not-real", LITELLM_MODEL: "test-model", ACCESS_CODE: "test-code", ACCESS_COOKIE_SECRET: SECRET });
  });
  afterEach(() => { process.env = { ...saved }; });
  const post = async (body: unknown, cookie?: string) => {
    const { POST } = await import("@/app/api/step/route");
    return POST(new Request("http://localhost/api/step", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: cookie ? { cookie: `cr_access=${cookie}` } : {} }));
  };
  const fresh = (runs = 0) => signCookie({ iat: Date.now(), day: pktDay(Date.now()), runs }, SECRET);

  it("503 when live env vars are missing", async () => {
    delete process.env.LITELLM_API_KEY;
    const r = await post(req({}), fresh());
    expect(r.status).toBe(503);
    expect((await r.json()).error.code).toBe("LIVE_DISABLED");
  });
  it("401 without a valid cookie", async () => expect((await post(req({}))).status).toBe(401));
  it("413 for an oversized body", async () => expect((await post("x".repeat(600_000), fresh())).status).toBe(413));
  it("400 for a malformed request", async () => expect((await post({ runId: "nope" }, fresh())).status).toBe(400));
  it("429 RUN_LIMIT when a new run would exceed 3 per day", async () => {
    const r = await post(req({ stepId: "plan", inputs: { projectCommitments: [] } }), fresh(3));
    expect(r.status).toBe(429);
    expect((await r.json()).error.code).toBe("RUN_LIMIT");
  });
});
