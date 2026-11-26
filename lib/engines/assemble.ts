// specs/13 §7 — candidate assembly (client step) and the challenge application of specs/12 §7.
import type {
  Candidate, ChallengeStepResult, ClassificationResult, Commitment, ContextResult, DeadlineResult, DiscoveryResult, Evidence,
  ExtractionPlan, Observation, OwnershipResult, ReviewReason, StepStatus,
} from "@/lib/schemas";
import { needsAcceptanceReview } from "./candidateRule";
import { noDeadline } from "./dates";
import { possibleDuplicates, type DedupeItem } from "./dedupe";

export type AssembleInput = {
  runKey: string; // 8-hex suffix of the live run ID (specs/13 §7.1)
  runId: string;
  workspaceId: string;
  sourceId: string;
  projectId: string;
  timezone: string;
  now: string;
  plan: ExtractionPlan;
  discovery: DiscoveryResult;
  classification: ClassificationResult;
  context: ContextResult | null;
  contextStatus: StepStatus;
  ownership: OwnershipResult;
  deadline: DeadlineResult;
  projectCommitments: Commitment[];
};

/** `candidatePairs`: possible duplicates between candidates of this run (specs/13 §8), passed to the Challenger. */
export type AssembleOutput = { candidates: Candidate[]; observations: Observation[]; candidatePairs: [string, string][] };

const pad2 = (n: number) => String(n).padStart(2, "0");

function dedupeEvidence(list: (Evidence | null | undefined)[]): Evidence[] {
  const seen = new Set<string>();
  const out: Evidence[] = [];
  for (const e of list) {
    if (!e) continue;
    const k = `${e.segmentId}:${e.startOffset}:${e.endOffset}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(e);
  }
  return out;
}

/** Span IDs named as whole tokens in agent notes (D-055). */
function spanIdsIn(notes: string): Set<string> {
  return new Set(notes.match(/\bSP-\d{3}\b/g) ?? []);
}

export function assemble(input: AssembleInput): AssembleOutput {
  const { classification: cls, plan } = input;
  const spanById = new Map(input.discovery.spans.map((s) => [s.spanId, s] as const));
  const ownerBySpan = new Map(input.ownership.items.map((i) => [i.spanId, i] as const));
  const deadlineBySpan = new Map(input.deadline.items.map((i) => [i.spanId, i] as const));
  const contextAsked = plan.checks.includes("CONTEXT") && plan.contextQuestions.length > 0;
  const contextMissing = contextAsked && (input.contextStatus === "failed" || input.contextStatus === "degraded");
  const facts = input.context?.facts ?? [];
  const checkDuplicates = plan.checks.includes("DUPLICATES");

  const candidates: Candidate[] = [];
  const observations: Observation[] = [];
  const candidatePairs: [string, string][] = [];
  let ci = 0;
  let oi = 0;

  const injectionSpans = input.discovery.injectionSuspected
    ? new Set([...spanIdsIn(input.discovery.notes), ...spanIdsIn(cls.notes)])
    : new Set<string>();

  for (const span of cls.spans) {
    const discovered = spanById.get(span.spanId);
    if (!discovered) continue; // classification post-check guarantees every span exists; defensive

    if (!span.isCandidate) {
      observations.push({
        id: `OB-${input.runKey}-${pad2(++oi)}`, sourceId: input.sourceId, runId: input.runId,
        speechAct: span.speechAct as Observation["speechAct"], evidence: discovered.evidence, note: span.reason,
        injection: injectionSpans.has(span.spanId),
      });
      continue;
    }

    const reasons: ReviewReason[] = [];
    const ownerItem = ownerBySpan.get(span.spanId);
    const ownerProposal: Candidate["ownerProposal"] = ownerItem
      ? {
          owner: ownerItem.owner, basis: ownerItem.basis, evidence: ownerItem.evidence,
          certainty: ownerItem.owner.personId === null && ownerItem.owner.teamId === null ? "low" : ownerItem.certainty,
          ambiguousBetween: ownerItem.ambiguousBetween, unresolvedReason: ownerItem.unresolvedReason,
        }
      : { owner: { personId: null, teamId: null }, basis: null, evidence: null, certainty: "low", ambiguousBetween: [], unresolvedReason: "Owner resolution failed" };
    if (!ownerItem) reasons.push("resolution_failed");
    const ownerUnresolved = ownerProposal.owner.personId === null && ownerProposal.owner.teamId === null;
    if (ownerProposal.ambiguousBetween.length > 0) reasons.push("owner_ambiguous");
    else if (ownerUnresolved) reasons.push("owner_unresolved");

    const dItem = deadlineBySpan.get(span.spanId);
    let deadline = dItem ? dItem.deadline : noDeadline(input.timezone, "Deadline resolution failed");
    if (!dItem && !reasons.includes("resolution_failed")) reasons.push("resolution_failed");
    if (dItem?.isMeetingDateNotDeadline) deadline = noDeadline(input.timezone, "The date mentioned is the meeting date, not a deadline");
    if (deadline.alternatives.length > 0) reasons.push("deadline_ambiguous");
    else if (deadline.date === null) reasons.push("deadline_unresolved");

    if (needsAcceptanceReview(span.speechAct, span.acceptance.status)) reasons.push("acceptance_not_evidenced");
    if (span.condition) reasons.push("conditional");
    if (span.trigger) reasons.push("has_trigger");
    if (contextMissing) reasons.push("context_not_investigated");

    const evidence = dedupeEvidence([
      { ...discovered.evidence, kind: "statement" }, span.acceptance.evidence, span.condition?.evidence, span.trigger?.evidence,
      ownerProposal.evidence, deadline.evidence,
    ]);

    const deadlineCertainty = deadline.date === null ? "low" : deadline.basis === "explicit" ? "high" : deadline.basis === "relative" ? "medium" : "low";
    const id = `CD-${input.runKey}-${pad2(++ci)}`;
    candidates.push({
      id, workspaceId: input.workspaceId, sourceId: input.sourceId, runId: input.runId, title: span.title, action: span.action,
      speechAct: span.speechAct, condition: span.condition, trigger: span.trigger, acceptance: span.acceptance, ownerProposal,
      counterpartyPersonId: ownerItem?.counterpartyPersonId ?? null, owedBy: ownerItem?.owedBy ?? "firm", deadlineProposal: deadline,
      proposedCriteria: span.proposedCriteria.slice(0, 3), evidence,
      fieldCertainty: { speechAct: span.certainty, owner: ownerProposal.certainty, deadline: deadlineCertainty, criteria: "medium" },
      contextFacts: facts, challenge: null, possibleDuplicates: [], duplicateOf: null, reviewReasons: reasons, status: "pending_review",
      clarification: null, rejectionReason: null, createdAt: input.now,
    });
  }

  // Duplicate pre-filter (§8): against project commitments and other candidates of this run.
  if (checkDuplicates) {
    const commitmentItems: DedupeItem[] = input.projectCommitments
      .filter((c) => c.projectId === input.projectId)
      .map((c) => ({ id: c.id, projectId: c.projectId, owner: c.owner, deadline: c.deadline, title: c.title, text: c.description }));
    const candidateItems: DedupeItem[] = candidates.map((c) => ({
      id: c.id, projectId: input.projectId, owner: c.ownerProposal.owner, deadline: c.deadlineProposal, title: c.title, text: c.action,
    }));
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i]!;
      c.possibleDuplicates = possibleDuplicates(candidateItems[i]!, commitmentItems);
      if (c.possibleDuplicates.length > 0) c.reviewReasons.push("possible_duplicate");
      for (const other of possibleDuplicates(candidateItems[i]!, candidateItems.slice(i + 1))) candidatePairs.push([c.id, other]);
    }
  }
  return { candidates, observations, candidatePairs };
}

/** specs/12 §7: apply challenge verdicts. `challenge` null = the step failed/degraded with no verdicts. */
export function applyChallenge(candidates: Candidate[], challenge: ChallengeStepResult | null): Candidate[] {
  const byId = new Map((challenge?.items ?? []).map((i) => [i.candidateId, i] as const));
  return candidates.map((c) => {
    const v = byId.get(c.id);
    if (!v) return { ...c, challenge: null, status: "pending_review", reviewReasons: uniq([...c.reviewReasons, "not_challenged"]) };
    const result = { verdict: v.verdict, issues: v.issues, evidence: v.evidence, reason: v.reason };
    if (v.verdict === "reject") return { ...c, challenge: result, status: "cleared" };
    return {
      ...c, challenge: result, status: "pending_review",
      reviewReasons: v.verdict === "flag" ? uniq([...c.reviewReasons, "challenger_flag"]) : c.reviewReasons,
    };
  });
}

const uniq = <T,>(xs: T[]) => [...new Set(xs)];
