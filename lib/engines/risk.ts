// specs/13 §10, specs/05 — risk rules. `now` is always an argument.
import { DateTime } from "luxon";
import { SEVERITY_ORDER, type Commitment, type RiskFlag, type RiskResult, type Severity } from "@/lib/schemas";
import { deadlineEnd } from "./dates";

const CLOSED = new Set(["done_reported", "verified", "cancelled"]);
const H = 3600_000;

function fmtDue(endIso: string, precision: string): string {
  const d = DateTime.fromISO(endIso, { setZone: true });
  const day = d.toFormat("ccc d LLL");
  return precision === "date" || precision === "week" ? day : `${day}, ${d.toFormat("HH:mm")}`;
}
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function evaluateRisk(c: Commitment, now: string): RiskResult {
  const nowMs = Date.parse(now);
  const flags: RiskFlag[] = [];
  const closed = CLOSED.has(c.state);
  const end = deadlineEnd(c.deadline);
  const endMs = end ? Date.parse(end) : null;

  if (end && endMs !== null && nowMs > endMs && !closed) {
    const days = Math.floor((nowMs - endMs) / (24 * H));
    const late = days >= 1 ? plural(days, "day") : plural(Math.max(1, Math.floor((nowMs - endMs) / H)), "hour");
    flags.push({ rule: "overdue", severity: "high", reason: `Due ${fmtDue(end, c.deadline.precision)} — ${late} overdue` });
  }
  if ((c.state === "done_reported" && c.doneReport && nowMs - Date.parse(c.doneReport.at) > 24 * H) || c.state === "disputed") {
    flags.push({
      rule: "done_without_proof", severity: "high",
      reason: c.state === "disputed" ? "Verification found conflicting evidence" : `Reported done ${DateTime.fromISO(c.doneReport!.at, { setZone: true }).toFormat("ccc d LLL")} with no verified proof`,
    });
  }
  if (c.owner.personId === null && c.owner.teamId === null && c.state !== "verified" && c.state !== "cancelled") {
    flags.push({ rule: "no_owner", severity: "medium", reason: "No owner assigned" });
  }
  if (c.state === "blocked") flags.push({ rule: "blocked", severity: "medium", reason: c.stateReason ? `Blocked: ${c.stateReason}`.slice(0, 200) : "Blocked" });
  if (end && endMs !== null && nowMs <= endMs && endMs - nowMs <= 48 * H && !closed) {
    flags.push({ rule: "due_soon", severity: "medium", reason: `Due ${fmtDue(end, c.deadline.precision)}` });
  }
  if (c.condition?.date && !closed) {
    const condEnd = DateTime.fromISO(c.condition.date, { zone: c.deadline.timezone }).set({ hour: 23, minute: 59 }).toMillis();
    if (nowMs > condEnd) flags.push({ rule: "condition_at_risk", severity: "medium", reason: `Condition date ${DateTime.fromISO(c.condition.date).toFormat("ccc d LLL")} has passed` });
  }
  if (c.rescheduleCount >= 2) flags.push({ rule: "rescheduled", severity: "low", reason: `Rescheduled ${plural(c.rescheduleCount, "time")}` });

  let level: Severity | null = null;
  for (const f of flags) if (!level || SEVERITY_ORDER[f.severity] > SEVERITY_ORDER[level]) level = f.severity;
  return { commitmentId: c.id, flags, level };
}
