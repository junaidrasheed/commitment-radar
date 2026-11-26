import { describe, expect, it } from "vitest";
import { deadlineEnd, resolveDate } from "@/lib/engines/dates";

const TZ = "Asia/Karachi";
const at = (date: string) => `${date}T15:00:00+05:00`;

// specs/13 §3 "Expected outputs on the dataset".
const FIXTURES: [string, string, string | null, string, string | null, string[]?][] = [
  ["Thursday afternoon", "2026-11-24", "2026-11-26", "daypart", "afternoon"],
  ["Friday", "2026-11-24", "2026-11-27", "date", null],
  ["Wednesday", "2026-11-24", "2026-11-25", "date", null],
  ["tomorrow morning", "2026-11-24", "2026-11-25", "daypart", "morning"],
  ["Monday", "2026-11-23", "2026-11-30", "date", null],
  ["Thursday", "2026-11-23", "2026-11-26", "date", null],
  ["next Friday", "2026-11-20", null, "none", null, ["2026-11-27", "2026-12-04"]],
  ["the 27th", "2026-11-20", "2026-11-27", "date", null],
  ["the 20th", "2026-11-20", "2026-11-20", "date", null],
  ["Thursday the 3rd", "2026-11-24", "2026-12-03", "date", null],
  ["Tuesday", "2026-11-24", "2026-12-01", "date", null],
  ["end of day", "2026-11-24", "2026-11-24", "daypart", "end_of_day"],
  ["Monday", "2026-11-25", "2026-11-30", "date", null],
  ["next week", "2026-11-25", "2026-11-30", "week", null],
  ["next month", "2026-11-24", null, "none", null],
];

describe("resolveDate — dataset fixtures", () => {
  it.each(FIXTURES)("%s from %s", (phrase, src, date, precision, daypart, alternatives) => {
    const r = resolveDate(phrase, at(src), TZ);
    expect(r.date).toBe(date);
    expect(r.precision).toBe(precision);
    expect(r.daypart).toBe(daypart);
    if (alternatives) expect(r.alternatives).toEqual(alternatives);
    if (date === null) {
      expect(r.basis).toBeNull();
      expect(r.ambiguity).toBeTruthy();
    }
  });

  it("strips leading 'by' and trailing punctuation", () => {
    expect(resolveDate("by Friday.", at("2026-11-24"), TZ).date).toBe("2026-11-27");
    expect(resolveDate("no later than the 27th", at("2026-11-20"), TZ).date).toBe("2026-11-27");
  });
  it("crosses the year boundary", () => {
    expect(resolveDate("tomorrow", "2026-12-31T10:00:00+05:00", TZ).date).toBe("2027-01-01");
  });
  it("explicit dates use the first occurrence on or after the source date", () => {
    expect(resolveDate("27 November", at("2026-11-24"), TZ)).toMatchObject({ date: "2026-11-27", basis: "explicit", precision: "date" });
    expect(resolveDate("3 January", at("2026-11-24"), TZ).date).toBe("2027-01-03");
    expect(resolveDate("2026-11-27", at("2026-11-24"), TZ).date).toBe("2026-11-27");
  });
  it("invalid day of month is unresolved", () => {
    expect(resolveDate("the 31st", "2026-11-05T10:00:00+05:00", TZ)).toMatchObject({ date: null, precision: "none" });
  });
  it("weekday that never matches the day of month is unresolved", () => {
    expect(resolveDate("Monday the 3rd", at("2026-11-24"), TZ)).toMatchObject({ date: null, precision: "none" });
  });
  it("accepts abbreviations", () => {
    expect(resolveDate("thurs", at("2026-11-24"), TZ).date).toBe("2026-11-26");
    expect(resolveDate("fri eod", at("2026-11-24"), TZ)).toMatchObject({ date: "2026-11-27", daypart: "end_of_day" });
  });
  it("same weekday means next week", () => {
    expect(resolveDate("Tuesday", at("2026-11-24"), TZ).date).toBe("2026-12-01");
  });
  it("explicit time gives datetime precision", () => {
    expect(resolveDate("Friday at 3pm", at("2026-11-24"), TZ)).toMatchObject({ date: "2026-11-27", time: "15:00", precision: "datetime" });
  });
  it("this week resolves to Friday", () => {
    expect(resolveDate("end of the week", at("2026-11-24"), TZ).date).toBe("2026-11-27");
  });
  it("is deterministic", () => {
    const a = resolveDate("Thursday afternoon", at("2026-11-24"), TZ);
    expect(resolveDate("Thursday afternoon", at("2026-11-24"), TZ)).toEqual(a);
  });
});

describe("deadlineEnd", () => {
  const base = { timezone: TZ, time: null, daypart: null } as const;
  it("maps precision to an end instant", () => {
    expect(deadlineEnd({ ...base, date: "2026-11-26", precision: "daypart", daypart: "afternoon" })).toBe("2026-11-26T17:00:00+05:00");
    expect(deadlineEnd({ ...base, date: "2026-11-26", precision: "daypart", daypart: "morning" })).toBe("2026-11-26T12:00:00+05:00");
    expect(deadlineEnd({ ...base, date: "2026-11-25", precision: "daypart", daypart: "end_of_day" })).toBe("2026-11-25T23:59:00+05:00");
    expect(deadlineEnd({ ...base, date: "2026-11-27", precision: "date" })).toBe("2026-11-27T23:59:00+05:00");
    expect(deadlineEnd({ ...base, date: "2026-11-30", precision: "week" })).toBe("2026-12-04T23:59:00+05:00");
    expect(deadlineEnd({ ...base, date: "2026-11-27", precision: "datetime", time: "15:00" })).toBe("2026-11-27T15:00:00+05:00");
    expect(deadlineEnd({ ...base, date: null, precision: "none" })).toBeNull();
  });
});
