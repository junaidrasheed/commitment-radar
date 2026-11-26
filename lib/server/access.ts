// specs/12 §4 — access code, HMAC cookie and daily live-run accounting. Server-only; never logs values.
import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { DateTime } from "luxon";
import { LIVE_RUNS_PER_DAY } from "@/lib/engines/budget";
import { liveEnv } from "@/lib/agents/llm";

export const COOKIE_NAME = "cr_access";
export const COOKIE_MAX_AGE_S = 43_200; // 12 h
const PKT = "Asia/Karachi";

export type AccessPayload = { iat: number; day: string; runs: number };

/** Live runs need the gateway vars plus the access code and cookie secret. */
export function liveConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return !!(liveEnv(env) && env.ACCESS_CODE && env.ACCESS_COOKIE_SECRET);
}

export const pktDay = (ms: number) => DateTime.fromMillis(ms, { zone: PKT }).toISODate()!;
const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64url");
const hmac = (secret: string, payload: string) => createHmac("sha256", secret).update(payload).digest();

export function codeMatches(given: string, expected: string): boolean {
  // Hash both sides so the comparison is constant-time regardless of length.
  const a = createHash("sha256").update(given, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}

export function signCookie(p: AccessPayload, secret: string): string {
  const payload = b64(JSON.stringify(p));
  return `${payload}.${b64(hmac(secret, payload))}`;
}

/** Valid if the HMAC matches and iat < 12 h old; runs reset when the PKT day changed. */
export function verifyCookie(value: string | undefined, secret: string, nowMs: number): AccessPayload | null {
  if (!value) return null;
  const [payload, sig] = value.split(".");
  if (!payload || !sig) return null;
  const expected = hmac(secret, payload);
  const got = Buffer.from(sig, "base64url");
  if (got.length !== expected.length || !timingSafeEqual(got, expected)) return null;
  let p: AccessPayload;
  try { p = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as AccessPayload; } catch { return null; }
  if (typeof p.iat !== "number" || typeof p.runs !== "number" || typeof p.day !== "string") return null;
  if (nowMs - p.iat >= COOKIE_MAX_AGE_S * 1000 || p.iat > nowMs + 60_000) return null;
  const today = pktDay(nowMs);
  return p.day === today ? p : { ...p, day: today, runs: 0 };
}

export const runsLeft = (p: AccessPayload | null) => (p ? Math.max(0, LIVE_RUNS_PER_DAY - p.runs) : 0);

export function cookieHeader(value: string, maxAge = COOKIE_MAX_AGE_S): string {
  return `${COOKIE_NAME}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}
export const clearCookieHeader = () => `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
