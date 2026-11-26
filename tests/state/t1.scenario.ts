// A correct, scripted WF-1 run over T1 (fictional dataset), used to test the whole pipeline end to end.
import { candidateIdsIn, final, tools, type Handlers } from "./scenario";

const START = "2026-11-24T15:00:00+05:00";
const TZ = "Asia/Karachi";
const sp = (n: number, seg: string, quote: string, speakerLabel: string, cue: string) => ({ spanId: `SP-00${n}`, segmentId: seg, quote, speakerLabel, cue, relatedSpanIds: [] as string[] });
const cls = (spanId: string, speechAct: string, isCandidate: boolean, extra: object = {}) => ({
  spanId, speechAct, condition: null, trigger: null, acceptance: { status: "not_applicable", segmentId: null, quote: null }, isCandidate,
  title: isCandidate ? "Deliver the item" : "Not a commitment", action: isCandidate ? "Deliver the item" : "No action",
  proposedCriteria: isCandidate ? ["Deliverable shared"] : [], certainty: "high", reason: "Scripted.", ...extra,
});
const own = (spanId: string, personId: string, basis: string, segmentId: string, quote: string, counterpartyPersonId: string | null = null) =>
  ({ spanId, owner: { personId, teamId: null }, basis, segmentId, quote, certainty: "high", ambiguousBetween: [], counterpartyPersonId, owedBy: "firm", unresolvedReason: null });
const dl = (spanId: string, phrase: string | null, resolveCallId: string | null, segmentId: string | null, quote: string | null) =>
  ({ spanId, phrase, resolveCallId, segmentId, quote, isMeetingDateNotDeadline: false, unresolvedReason: phrase ? null : "No deadline stated" });

export const t1Handlers: Handlers = {
  supervisor: () => final({ checks: ["OWNER", "DEADLINE", "DUPLICATES"], contextQuestions: [], participantsToResolve: ["Daniel"], notes: "", reason: "A client review with several new promises." }),
  discovery: () => final({
    spans: [
      sp(1, "T1-001", "We need to close the remaining API integration gaps", "Maya", "obligation"),
      sp(2, "T1-002", "I'll send the revised API integration plan to Daniel by Thursday afternoon.", "Omar", "obligation"),
      sp(3, "T1-003", "I can complete the regression test report by Friday", "Sara", "obligation"),
      sp(4, "T1-004", "We should look at the performance improvements next month.", "Maya", "obligation"),
      sp(5, "T1-005", "Can your team also share the updated deployment checklist?", "Daniel", "request"),
      sp(6, "T1-006", "Yes, I'll take that. I'll share it tomorrow morning.", "Omar", "obligation"),
      sp(7, "T1-007", "Sara, please flag it if it isn't resolved by Wednesday.", "Maya", "request"),
      sp(8, "T1-008", "I'll update the project channel once I have a result.", "Sara", "obligation"),
    ],
    injectionSuspected: false, notes: "",
  }),
  classification: () => final({
    spans: [
      cls("SP-001", "discussion", false),
      { ...cls("SP-002", "promise", true), title: "Send revised API integration plan to Daniel", action: "Send the revised API integration plan to Daniel" },
      { ...cls("SP-003", "promise", true), title: "Complete the regression test report", action: "Complete the regression test report",
        condition: { text: "Staging environment stable by Wednesday", segmentId: "T1-003", quote: "assuming the staging environment is stable by Wednesday", date: "2026-11-25" } },
      cls("SP-004", "intention", false),
      cls("SP-005", "discussion", false),
      { ...cls("SP-006", "accepted_request", true, { acceptance: { status: "explicit", segmentId: "T1-006", quote: "Yes, I'll take that." } }), title: "Share the updated deployment checklist", action: "Share the updated deployment checklist with Daniel" },
      { ...cls("SP-007", "assigned_request", true, { acceptance: { status: "implied", segmentId: "T1-008", quote: "Understood." } }), title: "Flag unresolved staging issue", action: "Flag the staging issue if unresolved" },
      { ...cls("SP-008", "promise", true, { trigger: { text: "Once there is a result", segmentId: "T1-008", quote: "once I have a result" } }), title: "Update the project channel", action: "Update the project channel with the result" },
    ],
    updateProposals: [], notes: "",
  }),
  ownership: ({ turn }) => turn === 0
    ? tools(["lookup_person", { name: "Omar" }], ["lookup_person", { name: "Sara" }], ["lookup_person", { name: "Daniel" }])
    : final({ items: [
        own("SP-002", "P-03", "speaker", "T1-002", "I'll send the revised API integration plan", "P-10"),
        own("SP-003", "P-04", "speaker", "T1-003", "I can complete the regression test report"),
        own("SP-006", "P-03", "accepted_assignment", "T1-006", "Yes, I'll take that.", "P-10"),
        own("SP-007", "P-04", "explicit_assignment", "T1-007", "Sara, please flag it"),
        own("SP-008", "P-04", "speaker", "T1-008", "I'll update the project channel"),
      ], notes: "" }),
  deadline: ({ turn }) => turn === 0
    ? tools(
        ["resolve_date", { phrase: "Thursday afternoon", sourceDateTime: START, timezone: TZ }],
        ["resolve_date", { phrase: "Friday", sourceDateTime: START, timezone: TZ }],
        ["resolve_date", { phrase: "tomorrow morning", sourceDateTime: START, timezone: TZ }],
        ["resolve_date", { phrase: "Wednesday", sourceDateTime: START, timezone: TZ }],
      )
    : final({ items: [
        dl("SP-002", "Thursday afternoon", "c1", "T1-002", "by Thursday afternoon"),
        dl("SP-003", "Friday", "c2", "T1-003", "report by Friday"),
        dl("SP-006", "tomorrow morning", "c3", "T1-006", "share it tomorrow morning"),
        dl("SP-007", "Wednesday", "c4", "T1-007", "resolved by Wednesday"),
        dl("SP-008", null, null, null, null),
      ], notes: "" }),
  challenger: ({ user }) => final({ items: candidateIdsIn(user).map((candidateId) => ({ candidateId, verdict: "uphold", issues: [], evidence: [], reason: "Supported by the quote." })), notes: "" }),
};
