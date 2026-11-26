// /api/access — specs/12 §4. POST enters the code, DELETE clears the cookie, GET reports status (no secrets).
import { connection } from "next/server";
import { appError, AccessRequest, type AppError } from "@/lib/schemas";
import {
  clearCookieHeader, codeMatches, COOKIE_NAME, cookieHeader, liveConfigured, pktDay, runsLeft, signCookie, verifyCookie,
} from "@/lib/server/access";
import { accessLimiter, clientIp } from "@/lib/server/rateLimit";

const noStore = { "Cache-Control": "no-store" };
const err = (status: number, error: AppError) => Response.json({ error }, { status, headers: noStore });
const cookieOf = (request: Request) =>
  (request.headers.get("cookie") ?? "").split(";").map((p) => p.trim()).find((p) => p.startsWith(`${COOKIE_NAME}=`))?.slice(COOKIE_NAME.length + 1);

export async function POST(request: Request): Promise<Response> {
  const env = process.env;
  if (!liveConfigured(env)) return err(503, appError("LIVE_DISABLED"));
  const now = Date.now();
  const ip = clientIp(request.headers);
  if (accessLimiter.blocked(ip, now)) return err(429, appError("RATE_LIMITED", "Too many attempts. Try again in a few minutes."));
  let body: unknown;
  try { body = await request.json(); } catch { return err(400, appError("BAD_REQUEST")); }
  const parsed = AccessRequest.safeParse(body);
  if (!parsed.success) return err(400, appError("BAD_REQUEST"));
  if (!codeMatches(parsed.data.code, env.ACCESS_CODE!)) {
    accessLimiter.hit(ip, now);
    return err(401, appError("NO_ACCESS", "That access code is not right."));
  }
  const value = signCookie({ iat: now, day: pktDay(now), runs: 0 }, env.ACCESS_COOKIE_SECRET!);
  return new Response(null, { status: 204, headers: { ...noStore, "Set-Cookie": cookieHeader(value) } });
}

export async function DELETE(): Promise<Response> {
  return new Response(null, { status: 204, headers: { ...noStore, "Set-Cookie": clearCookieHeader() } });
}

export async function GET(request: Request): Promise<Response> {
  await connection();
  const env = process.env;
  if (!liveConfigured(env)) return Response.json({ active: false, runsLeftToday: 0 }, { headers: noStore });
  const p = verifyCookie(cookieOf(request), env.ACCESS_COOKIE_SECRET!, Date.now());
  return Response.json({ active: p !== null, runsLeftToday: runsLeft(p) }, { headers: noStore });
}
