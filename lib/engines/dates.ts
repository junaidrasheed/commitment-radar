// specs/13 §3 — date normaliser and deadline end. Pure; `now`/source time always passed in.
import { DateTime } from "luxon";
import type { Daypart, Deadline, DeadlineBasis, Precision } from "@/lib/schemas";
import { norm } from "./text";

export type ResolvedDate = {
  date: string | null;
  time: string | null;
  precision: Precision;
  daypart: Daypart | null;
  basis: DeadlineBasis | null;
  alternatives: string[];
  ambiguity: string | null;
};

const WEEKDAYS: Record<string, number> = {
  mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, weds: 3, wednesday: 3, thu: 4, thur: 4, thurs: 4, thursday: 4,
  fri: 5, friday: 5, sat: 6, saturday: 6, sun: 7, sunday: 7,
};
const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
const WD = Object.keys(WEEKDAYS).join("|");
const MO = Object.keys(MONTHS).join("|");

const unresolved = (ambiguity: string, alternatives: string[] = []): ResolvedDate => ({
  date: null, time: null, precision: "none", daypart: null, basis: null, alternatives, ambiguity,
});
const iso = (d: DateTime) => d.toISODate()!;

function toDaypart(s: string | undefined): Daypart | null {
  if (!s) return null;
  if (s === "eod" || s === "end of day") return "end_of_day";
  return s as Daypart;
}

/** Parse "3pm", "3:30 pm", "15:00" → "HH:mm". */
function parseTime(s: string): string | null {
  const m = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? "0");
  const ap = m[3];
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  if (!ap && m[2] === undefined) return null; // bare number is not a time
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

function withPart(base: DateTime, part: Daypart | null, basis: DeadlineBasis): ResolvedDate {
  return { date: iso(base), time: null, precision: part ? "daypart" : "date", daypart: part, basis, alternatives: [], ambiguity: null };
}

/** Next occurrence of ISO weekday strictly after `d`. */
function nextWeekday(d: DateTime, wd: number): DateTime {
  let diff = (wd - d.weekday + 7) % 7;
  if (diff === 0) diff = 7;
  return d.plus({ days: diff });
}

function resolveCore(p: string, D: DateTime): ResolvedDate {
  // 1. explicit dates
  let m: RegExpMatchArray | null;
  if ((m = p.match(/^(\d{4})-(\d{2})-(\d{2})$/))) {
    const d = DateTime.fromObject({ year: +m[1]!, month: +m[2]!, day: +m[3]! }, { zone: D.zone });
    return d.isValid ? { ...withPart(d, null, "explicit") } : unresolved("invalid date");
  }
  const explicitDayMonth = (day: number, month: number): ResolvedDate => {
    for (const y of [D.year, D.year + 1]) {
      const d = DateTime.fromObject({ year: y, month, day }, { zone: D.zone });
      if (d.isValid && d.startOf("day") >= D.startOf("day")) return withPart(d, null, "explicit");
    }
    return unresolved("invalid date");
  };
  if ((m = p.match(new RegExp(`^(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MO})$`)))) return explicitDayMonth(+m[1]!, MONTHS[m[2]!]!);
  if ((m = p.match(new RegExp(`^(${MO})\\s+(\\d{1,2})(?:st|nd|rd|th)?$`)))) return explicitDayMonth(+m[2]!, MONTHS[m[1]!]!);
  if ((m = p.match(/^(\d{1,2})\/(\d{1,2})$/))) return explicitDayMonth(+m[1]!, +m[2]!);

  // 2. today / tonight / end of day
  if (p === "today") return withPart(D, null, "relative");
  if (p === "tonight") return withPart(D, "evening", "relative");
  if (["end of day", "eod", "end of today", "close of business", "cob"].includes(p)) return withPart(D, "end_of_day", "relative");

  // 3. tomorrow (+ daypart)
  if ((m = p.match(/^tomorrow(?:\s+(morning|afternoon|evening|end of day|eod))?$/))) return withPart(D.plus({ days: 1 }), toDaypart(m[1]), "relative");

  // 4. next <weekday> — ambiguous
  if ((m = p.match(new RegExp(`^next\\s+(${WD})$`)))) {
    const first = nextWeekday(D, WEEKDAYS[m[1]!]!);
    const name = m[1]!;
    return unresolved(`'next ${name}' could mean either date`, [iso(first), iso(first.plus({ days: 7 }))]);
  }

  // 5. <weekday> the <n>th
  if ((m = p.match(new RegExp(`^(${WD})\\s+the\\s+(\\d{1,2})(?:st|nd|rd|th)?$`)))) {
    const wd = WEEKDAYS[m[1]!]!;
    const n = +m[2]!;
    for (let i = 1; i <= 42; i++) {
      const d = D.plus({ days: i });
      if (d.weekday === wd && d.day === n) return withPart(d, null, "explicit");
    }
    return unresolved("weekday and date don't match");
  }

  // 6. <weekday> (+ daypart)
  if ((m = p.match(new RegExp(`^(${WD})(?:\\s+(morning|afternoon|evening|end of day|eod))?$`)))) {
    return withPart(nextWeekday(D, WEEKDAYS[m[1]!]!), toDaypart(m[2]), "relative");
  }

  // 7. the <n>th (day of month)
  if ((m = p.match(/^the\s+(\d{1,2})(?:st|nd|rd|th)?$/))) {
    const n = +m[1]!;
    const month = n >= D.day ? D : D.plus({ months: 1 }).startOf("month");
    const d = DateTime.fromObject({ year: month.year, month: month.month, day: n }, { zone: D.zone });
    return d.isValid ? withPart(d, null, "relative") : unresolved("invalid day of month");
  }

  // 8. this week / end of (the) week
  if (["this week", "end of the week", "end of week"].includes(p)) {
    const fri = D.weekday >= 6 ? nextWeekday(D, 5) : D.set({ weekday: 5 });
    return withPart(fri, null, "relative");
  }

  // 9. next week
  if (p === "next week") {
    const mon = D.startOf("week").plus({ weeks: 1 });
    return { date: iso(mon), time: null, precision: "week", daypart: null, basis: "relative", alternatives: [], ambiguity: null };
  }

  // 11. vague
  if (["next month", "soon", "asap", "at some point", "later", "in a while"].includes(p)) return unresolved("phrase too vague to give a date");
  return unresolved("unsupported phrase");
}

export function resolveDate(phrase: string, sourceStart: string, tz: string): ResolvedDate {
  const D = DateTime.fromISO(sourceStart, { setZone: true }).setZone(tz);
  if (!D.isValid) return unresolved("invalid source time");
  let p = norm(phrase).toLowerCase().replace(/[.,;:!?]+$/, "").trim();
  p = p.replace(/^(by|on|before|until|no later than)\s+/, "").trim();

  // 10. explicit time suffix ("at 3pm", "by 15:00")
  const tm = p.match(/^(.*?)\s+(?:at|by)\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)$/);
  if (tm) {
    const time = parseTime(tm[2]!.trim());
    if (time) {
      const r = resolveCore(tm[1]!.trim(), D);
      if (r.date) return { ...r, time, precision: "datetime", daypart: null };
      return r;
    }
  }
  // explicit date with trailing time without "at" ("27 november 15:00")
  const tm2 = p.match(/^(.*?)\s+(\d{1,2}:\d{2}\s*(?:am|pm)?|\d{1,2}\s*(?:am|pm))$/);
  if (tm2) {
    const time = parseTime(tm2[2]!.trim());
    const r = resolveCore(tm2[1]!.trim(), D);
    if (time && r.date) return { ...r, time, precision: "datetime", daypart: null };
  }
  return resolveCore(p, D);
}

const DAYPART_END: Record<Daypart, string> = { morning: "12:00", afternoon: "17:00", evening: "21:00", end_of_day: "23:59" };

/** End instant of a deadline in its own timezone, ISO with offset; null when precision is none. */
export function deadlineEnd(d: Pick<Deadline, "date" | "time" | "precision" | "daypart" | "timezone">): string | null {
  if (!d.date || d.precision === "none") return null;
  let day = DateTime.fromISO(d.date, { zone: d.timezone });
  let hm = "23:59";
  if (d.precision === "datetime" && d.time) hm = d.time;
  else if (d.precision === "daypart" && d.daypart) hm = DAYPART_END[d.daypart];
  else if (d.precision === "week") day = day.set({ weekday: 5 });
  const [h, m] = hm.split(":").map(Number);
  return day.set({ hour: h, minute: m, second: 0, millisecond: 0 }).toISO({ suppressMilliseconds: true });
}

/** Build a Deadline value from a resolver result (used by the Deadline post-check and seed builder). */
export function toDeadline(
  phrase: string | null, r: ResolvedDate, tz: string, evidence: Deadline["evidence"],
): Deadline {
  const certainty = r.date === null ? "low" : r.basis === "explicit" ? "high" : "medium";
  return {
    phrase, date: r.date, time: r.time, precision: r.precision, daypart: r.daypart, timezone: tz, basis: r.basis, evidence,
    certainty, alternatives: r.alternatives, unresolvedReason: r.date === null ? (r.ambiguity ?? "no deadline stated").slice(0, 200) : null,
  };
}

export function noDeadline(tz: string, reason = "No deadline stated"): Deadline {
  return { phrase: null, date: null, time: null, precision: "none", daypart: null, timezone: tz, basis: null, evidence: null, certainty: "low", alternatives: [], unresolvedReason: reason };
}
