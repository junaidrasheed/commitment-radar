// POST /api/step — specs/12 §4. One agent step per request, streamed as NDJSON.
import { createLiveClient, liveEnv } from "@/lib/agents/llm";
import { appError, MAX_STEP_REQUEST_BYTES, StepRequest, type AppError, type ToolMode } from "@/lib/schemas";
import { FIRST_STEP } from "@/lib/state/graphs";
import { LIVE_RUNS_PER_DAY } from "@/lib/engines/budget";
import { COOKIE_NAME, cookieHeader, liveConfigured, signCookie, verifyCookie } from "@/lib/server/access";
import { stepLimiter } from "@/lib/server/rateLimit";
import { prepareStep, runStep } from "@/lib/server/steps";

export const maxDuration = 300;
const STEP_TIMEOUT_MS = 240_000;

const json = (status: number, error: AppError, headers: Record<string, string> = {}) =>
  Response.json({ error }, { status, headers: { "Cache-Control": "no-store", ...headers } });

function readCookie(request: Request, name: string): string | undefined {
  const raw = request.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return undefined;
}

export async function POST(request: Request): Promise<Response> {
  const env = process.env;
  const live = liveEnv(env);
  if (!live || !liveConfigured(env)) return json(503, appError("LIVE_DISABLED"));

  const now = Date.now();
  const secret = env.ACCESS_COOKIE_SECRET!;
  const access = verifyCookie(readCookie(request, COOKIE_NAME), secret, now);
  if (!access) return json(401, appError("NO_ACCESS"));

  const body = await request.text();
  if (Buffer.byteLength(body, "utf8") > MAX_STEP_REQUEST_BYTES) return json(413, appError("BAD_REQUEST", "The request is too large"));
  let raw: unknown;
  try { raw = JSON.parse(body); } catch { return json(400, appError("BAD_REQUEST", "The request is not valid JSON")); }
  const parsed = StepRequest.safeParse(raw);
  if (!parsed.success) return json(400, appError("BAD_REQUEST", "The request does not match the step schema"));
  const req = parsed.data;

  const prepared = prepareStep(req, env);
  if (!prepared.ok) return json(prepared.status, prepared.error);

  const newRun = req.stepId === FIRST_STEP[req.workflow] && req.attempt === 1;
  if (newRun && access.runs >= LIVE_RUNS_PER_DAY) return json(429, appError("RUN_LIMIT"));
  const cookieKey = `${access.iat}`;
  if (!stepLimiter.hit(cookieKey, now)) return json(429, appError("RATE_LIMITED"));

  const headers: Record<string, string> = { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" };
  if (newRun) headers["Set-Cookie"] = cookieHeader(signCookie({ ...access, runs: access.runs + 1 }, secret));

  const toolMode = (["native", "json"].includes(env.AGENT_TOOL_MODE ?? "") ? env.AGENT_TOOL_MODE : "auto") as ToolMode | "auto";
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), STEP_TIMEOUT_MS);
  request.signal.addEventListener("abort", () => abort.abort());
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        await runStep(prepared.prepared, { llm: createLiveClient(live), toolMode, signal: abort.signal }, (e) => controller.enqueue(encoder.encode(JSON.stringify(e) + "\n")));
      } finally {
        clearTimeout(timer);
        controller.close();
      }
    },
  });
  return new Response(stream, { status: 200, headers });
}
