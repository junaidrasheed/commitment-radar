// GET /api/health — specs/12 §4. Never echoes secrets; ?deep=1 with a valid cookie makes one minimal model call.
import { connection } from "next/server";
import { createLiveClient, liveEnv, LlmError, modelMix } from "@/lib/agents/llm";
import { PROMPT_VERSION } from "@/lib/agents/prompts";
import type { Health } from "@/lib/schemas";
import { COOKIE_NAME, liveConfigured, verifyCookie } from "@/lib/server/access";

export async function GET(request: Request): Promise<Response> {
  await connection();
  const env = process.env;
  const live = liveEnv(env);
  const enabled = liveConfigured(env);
  const toolMode = env.AGENT_TOOL_MODE === "native" || env.AGENT_TOOL_MODE === "json" ? env.AGENT_TOOL_MODE : "auto";
  const health: Health = {
    ok: true,
    version: env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? env.NEXT_PUBLIC_COMMIT_SHA?.slice(0, 7) ?? "dev",
    promptVersion: PROMPT_VERSION,
    liveEnabled: enabled,
    toolMode,
    model: live ? modelMix(live) : null,
  };
  const deep = new URL(request.url).searchParams.get("deep") === "1";
  if (deep && enabled && live) {
    const cookie = (request.headers.get("cookie") ?? "").split(";").map((p) => p.trim()).find((p) => p.startsWith(`${COOKIE_NAME}=`))?.slice(COOKIE_NAME.length + 1);
    if (verifyCookie(cookie, env.ACCESS_COOKIE_SECRET!, Date.now())) {
      try {
        // The cheap fast-tier model; the thinking models may spend the whole budget thinking, which still proves the key works.
        await createLiveClient(live, live.fastModel).complete({ messages: [{ role: "user", content: "Reply with OK." }], maxTokens: 50 });
        health.llm = "ok";
      } catch (e) {
        health.llm = e instanceof LlmError ? e.code : "LLM_UNAVAILABLE";
      }
    }
  }
  return Response.json(health, { headers: { "Cache-Control": "no-store" } });
}
