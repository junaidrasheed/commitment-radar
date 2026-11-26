// GET /api/recorded/<id> — a bundled recorded run (NDJSON, specs/12 §9). Public: recordings contain only fictional data.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { RECORDED_RUNS } from "@/lib/client/data";

export async function GET(_request: Request, ctx: RouteContext<"/api/recorded/[id]">): Promise<Response> {
  const { id } = await ctx.params;
  if (!Object.hasOwn(RECORDED_RUNS, id)) return Response.json({ error: { code: "NOT_FOUND", message: "Unknown recorded run" } }, { status: 404 });
  try {
    const text = await readFile(join(process.cwd(), "data/recorded", `${id}.ndjson`), "utf8");
    return new Response(text, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "public, max-age=300" } });
  } catch {
    return Response.json({ error: { code: "NOT_FOUND", message: "This recorded run has not been recorded yet" } }, { status: 404 });
  }
}
