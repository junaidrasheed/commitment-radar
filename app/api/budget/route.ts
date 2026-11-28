// GET /api/budget — specs/12 §4 (D-089). Spent and cap for the live key; never echoes env values.
import { connection } from "next/server";
import { budget } from "@/lib/server/gatewaySpend";

export async function GET(): Promise<Response> {
  await connection();
  return Response.json(await budget(), { headers: { "Cache-Control": "public, max-age=60" } });
}
