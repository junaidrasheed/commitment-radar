import { describe, expect, it } from "vitest";
import { isCandidate, needsAcceptanceReview } from "@/lib/engines/candidateRule";
import { ambiguousTop, lookupPerson } from "@/lib/engines/directory";
import { defaultPlan, validatePlan } from "@/lib/engines/plan";
import { possibleDuplicates, type DedupeItem } from "@/lib/engines/dedupe";
import { people } from "../helpers";

describe("lookupPerson (specs/13 §4)", () => {
  const dir = people();
  it("full name scores 1.0", () => {
    expect(lookupPerson("Omar Siddiqui", dir)[0]).toMatchObject({ personId: "P-03", score: 1 });
  });
  it("alias scores 0.9", () => {
    expect(lookupPerson("Ali R.", dir)[0]).toMatchObject({ personId: "P-05", score: 0.9, matchBasis: "alias" });
  });
  it("initial + last name scores 0.8", () => {
    expect(lookupPerson("A. Haider", dir)[0]).toMatchObject({ personId: "P-09", score: 0.8 });
  });
  it("shared first name is ambiguous (no project boost)", () => {
    const m = lookupPerson("Ali", dir);
    expect(m.map((x) => x.personId)).toEqual(["P-05", "P-09"]);
    expect(ambiguousTop(m)).toEqual(["P-05", "P-09"]);
  });
  it("unique first name is not ambiguous", () => {
    expect(ambiguousTop(lookupPerson("Faisal", dir))).toEqual([]);
  });
  it("role words never match people", () => {
    expect(lookupPerson("QA", dir)).toEqual([]);
    expect(lookupPerson("the dev team", dir)).toEqual([]);
    expect(lookupPerson("someone", dir)).toEqual([]);
  });
  it("titles are stripped", () => {
    expect(lookupPerson("Ms Malik", dir)[0]).toMatchObject({ personId: "P-04", score: 0.6 });
  });
});

describe("isCandidate (specs/13 §5)", () => {
  it.each([
    ["promise", "not_applicable", true], ["accepted_request", "explicit", true], ["assigned_request", "not_evidenced", true],
    ["offer", "explicit", true], ["offer", "implied", true], ["offer", "not_evidenced", false],
    ["intention", "not_applicable", false], ["discussion", "not_applicable", false], ["declined", "not_applicable", false], ["unclear", "not_applicable", false],
  ] as const)("%s / %s → %s", (act, acc, want) => expect(isCandidate(act, acc)).toBe(want));
  it("flags unaccepted assignments", () => {
    expect(needsAcceptanceReview("assigned_request", "not_evidenced")).toBe(true);
    expect(needsAcceptanceReview("assigned_request", "implied")).toBe(false);
  });
});

describe("validatePlan (specs/13 §6)", () => {
  const segs = new Set(["T1-004", "T1-017"]);
  it("forces OWNER and DEADLINE, drops unknowns and bad segments", () => {
    const r = validatePlan(
      { checks: ["CONTEXT", "BOGUS", "CONTEXT"], contextQuestions: [{ phrase: "x", segmentId: "T1-017", why: "y" }, { phrase: "x", segmentId: "T9-001", why: "y" }], reason: "r" },
      { isFollowUpOf: null }, segs, true,
    );
    expect(new Set(r.plan.checks)).toEqual(new Set(["OWNER", "DEADLINE", "CONTEXT"]));
    expect(r.plan.contextQuestions).toHaveLength(1);
    expect(r.droppedEntries).toEqual(expect.arrayContaining(["check:BOGUS", "contextQuestion:T9-001"]));
    expect(r.defaulted).toBe(false);
  });
  it("drops FOLLOWUP_UPDATES unless the source is a follow-up and the feature is on", () => {
    expect(validatePlan({ checks: ["FOLLOWUP_UPDATES"] }, { isFollowUpOf: null }, segs, true).plan.checks).not.toContain("FOLLOWUP_UPDATES");
    expect(validatePlan({ checks: ["FOLLOWUP_UPDATES"] }, { isFollowUpOf: "T1" }, segs, false).plan.checks).not.toContain("FOLLOWUP_UPDATES");
    expect(validatePlan({ checks: ["FOLLOWUP_UPDATES"] }, { isFollowUpOf: "T1" }, segs, true).plan.checks).toContain("FOLLOWUP_UPDATES");
  });
  it("default plan", () => {
    expect(defaultPlan("step failed")).toMatchObject({ defaulted: true, plan: { checks: ["OWNER", "DEADLINE", "DUPLICATES"], notes: "Default plan used" } });
  });
});

describe("possibleDuplicates (specs/13 §8)", () => {
  const base: DedupeItem = { id: "C-06", projectId: "PR-HARBOR", owner: { personId: null, teamId: null }, deadline: { date: "2026-11-27" }, title: "Set up UAT environment", text: "Set up the UAT environment for Harbor." };
  const cand: DedupeItem = { id: "CD-x", projectId: "PR-HARBOR", owner: { personId: "P-06", teamId: null }, deadline: { date: "2026-11-27" }, title: "Set up UAT environment", text: "Set up the UAT environment by the 27th" };
  it("finds the seed UAT duplicate (unresolved owner matches anyone)", () => {
    expect(possibleDuplicates(cand, [base])).toEqual(["C-06"]);
  });
  it("different project is never a duplicate", () => {
    expect(possibleDuplicates(cand, [{ ...base, projectId: "PR-ATLAS" }])).toEqual([]);
  });
  it("deadlines more than 7 days apart are not duplicates", () => {
    expect(possibleDuplicates(cand, [{ ...base, deadline: { date: "2026-12-10" } }])).toEqual([]);
  });
  it("different owners are not duplicates", () => {
    expect(possibleDuplicates(cand, [{ ...base, owner: { personId: "P-08", teamId: null } }])).toEqual([]);
  });
});
