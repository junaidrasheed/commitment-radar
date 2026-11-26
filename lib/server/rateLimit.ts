// In-memory sliding-window limits, per instance (specs/12 §4). Accepted limitation: not shared across instances.
import "server-only";

export class RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(private readonly max: number, private readonly windowMs: number) {}

  /** True when the key is already at the limit (does not record a hit). */
  blocked(key: string, nowMs: number): boolean {
    return (this.hits.get(key) ?? []).filter((t) => nowMs - t < this.windowMs).length >= this.max;
  }

  /** Records a hit and returns false when the key is over the limit. */
  hit(key: string, nowMs: number): boolean {
    const recent = (this.hits.get(key) ?? []).filter((t) => nowMs - t < this.windowMs);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(nowMs);
    this.hits.set(key, recent);
    if (this.hits.size > 5000) for (const [k, v] of this.hits) if (v.every((t) => nowMs - t >= this.windowMs)) this.hits.delete(k);
    return true;
  }
}

export const stepLimiter = new RateLimiter(40, 10 * 60_000); // per cookie
export const accessLimiter = new RateLimiter(5, 10 * 60_000); // failed codes per IP

export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}
