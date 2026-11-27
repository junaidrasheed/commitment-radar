# SPEC-11 — Schemas

Status: **Implementation spec v1 (2026-11-25).** Authoritative for field names, types and enums. Implemented as zod schemas in `lib/schemas/` (D-049); TypeScript types are inferred from them. Other documents describe meaning; this file wins on shape. Change a schema here first, then in code, then every consumer in the same commit.

Notation: `T?` optional, `T | null` nullable, `T[]` array, `"a" | "b"` enum. All objects are **strict** (unknown keys rejected).

## 1. Primitives (`primitives.ts`)
| Name | Definition |
|---|---|
| `IsoDate` | string `YYYY-MM-DD` (valid calendar date) |
| `IsoDateTime` | string ISO 8601 with explicit offset, e.g. `2026-11-24T15:00:00+05:00` |
| `TimeOfDay` | string `HH:mm` (24 h) |
| `Tz` | IANA zone name; the dataset uses only `Asia/Karachi` |
| `EpochMs` | integer ≥ 0 (event timestamps, real time) |
| `RelMs` | integer ≥ 0, milliseconds since run start (event `t`) |
| `WorkspaceId` | `/^ws-[a-z0-9-]+$/` (dataset: `ws-kestrel`) |
| `PersonId` | `/^P-\d{2}$/` |
| `TeamId` | `/^TM-[A-Z]+$/` |
| `ClientId` | `/^CL-[A-Z]+$/` |
| `ProjectId` | `/^PR-[A-Z]+$/` |
| `SourceId` | `/^(S-\d{2}|T\d)$/` |
| `SegmentId` | `/^(S-\d{2}|T\d)-\d{3}$/` (source ID + 3-digit ordinal) |
| `ArtifactId` | `/^A-\d{2}$/` |
| `SeedCommitmentId` | `/^C-\d{2}$/` |
| `RunId` | `/^(run-[0-9a-f]{8}|rec-[a-z0-9-]+)$/` (live: `run-` + 8 hex; recorded: `rec-…`, which keeps the originating live run ID in `run_header.liveRunId`, `specs/16` §4) |
| `CandidateId` | `/^CD-[0-9a-z]{8}-\d{2}$/` (`CD-` + run suffix + 2-digit index) |
| `CreatedCommitmentId` | `/^CM-[0-9a-z]{8}-\d{2}$/` (from the candidate ID) |
| `CommitmentId` | `SeedCommitmentId | CreatedCommitmentId` |
| `SpanId` | `/^SP-\d{3}$/` (unique within a run) |
| `DraftId`, `VerificationId`, `UpdateId`, `AuditId` | `/^(DR|VR|UP|AU)-[0-9a-z]{8}$/` |
| `Text80`, `Text200`, `Text600` | strings, trimmed, non-empty, max 80 / 200 / 600 chars |

## 2. Enums (`enums.ts`)
| Enum | Values |
|---|---|
| `SpeechAct` | `promise`, `accepted_request`, `assigned_request`, `offer`, `intention`, `discussion`, `declined`, `unclear` |
| `Cue` | `obligation`, `request`, `offer`, `decline`, `schedule_change`, `status_update` |
| `AcceptanceStatus` | `explicit`, `implied`, `not_evidenced`, `not_applicable` |
| `Certainty` | `high`, `medium`, `low` |
| `OwnerBasis` | `speaker`, `explicit_assignment`, `accepted_assignment`, `context` |
| `OwedBy` | `firm`, `client` |
| `Precision` | `datetime`, `daypart`, `date`, `week`, `none` |
| `Daypart` | `morning`, `afternoon`, `evening`, `end_of_day` |
| `DeadlineBasis` | `explicit`, `relative`, `inferred` |
| `Check` | `OWNER`, `DEADLINE`, `CONTEXT`, `DUPLICATES`, `FOLLOWUP_UPDATES` |
| `ChallengeVerdictValue` | `uphold`, `flag`, `reject` |
| `CandidateStatus` | `pending_review`, `needs_clarification`, `confirmed`, `rejected`, `duplicate`, `cleared` |
| `CommitmentState` | `open`, `in_progress`, `blocked`, `done_reported`, `verified`, `disputed`, `cancelled` |
| `VerificationMethod` | `artifact_check`, `manager_attestation` |
| `VerdictValue` | `verified`, `not_verified`, `conflicting`, `needs_human_review` |
| `CriterionStatus` | `met`, `not_met`, `conflicting`, `unknown` |
| `DraftKind` | `clarification`, `reminder`, `escalation` |
| `DraftStatus` | `draft`, `discarded` |
| `UpdateKind` | `progress`, `completion_claim`, `reschedule`, `blocker`, `cancellation` |
| `UpdateStatus` | `pending_review`, `accepted`, `rejected` |
| `RiskRule` | `overdue`, `done_without_proof`, `no_owner`, `blocked`, `due_soon`, `condition_at_risk`, `rescheduled` |
| `Severity` | `high`, `medium`, `low` (order high > medium > low) |
| `NextStep` | `remind_owner`, `escalate_to_manager`, `ask_client`, `wait` |
| `Workflow` | `extraction`, `verification`, `clarification`, `risk_review` |
| `RunMode` | `live`, `recorded` |
| `RunStatus` | `running`, `completed`, `failed`, `cancelled` |
| `StepStatus` | `waiting`, `running`, `completed`, `failed`, `skipped`, `degraded` (failed with a fallback output, `specs/12` §1a) |
| `AgentId` | `supervisor`, `discovery`, `classification`, `contextInvestigator`, `ownership`, `deadline`, `challenger`, `verification`, `drafting`, `riskEscalation` |
| `EngineStepId` | `assemble` |
| `ToolMode` | `native`, `json` |
| `ReviewReason` | `owner_unresolved`, `owner_ambiguous`, `deadline_unresolved`, `deadline_ambiguous`, `acceptance_not_evidenced`, `conditional`, `has_trigger`, `context_not_investigated`, `challenger_flag`, `not_challenged`, `possible_duplicate`, `resolution_failed` |
| `ErrorCode` | see `specs/12` §6 |
| `EventType` | see §8 |

## 3. Workspace data (bundled; `data.ts`)
```
Workspace   { id: WorkspaceId, name: Text80, timezone: Tz, demoDate: IsoDateTime, seedVersion: string /^\d+\.\d+\.\d+$/, personaPersonId: PersonId }
Client      { id: ClientId, name: Text80 }
Team        { id: TeamId, name: Text80, managerPersonId: PersonId }
Project     { id: ProjectId, clientId: ClientId, name: Text80, teamId: TeamId, managerPersonId: PersonId, clientContactIds: PersonId[] }
Person      { id: PersonId, name: Text80, aliases: string[], title: Text80, organisation: "internal" | ClientId,
              teamIds: TeamId[], projectIds: ProjectId[], email: string /@[a-z0-9.-]+\.example$/ }
Source      { id: SourceId, projectId: ProjectId, title: Text80, sourceType: "meeting_transcript", startedAt: IsoDateTime,
              timezone: Tz, participants: { label: string, personId: PersonId | null }[], isFollowUpOf: SourceId | null,
              checksum: string /^[0-9a-f]{64}$/ (sha256 of canonical text), visibility: "project", contextOnly: boolean }
Segment     { id: SegmentId, sourceId: SourceId, ordinal: int ≥ 1, speakerLabel: string, speakerPersonId: PersonId | null,
              text: string, startOffset: int, endOffset: int }   // offsets into the canonical source text; text === canonical.slice(start, end)
Artifact    { id: ArtifactId, projectId: ProjectId, kind: "document" | "ticket", title: Text80,
              versions: { version: string, status: "draft" | "in_review" | "final", createdAt: IsoDateTime, authorPersonId: PersonId, excerpt: Text600 }[],
              shares: { toPersonId: PersonId, at: IsoDateTime }[],
              ticket: { key: string, description: Text300, assigneePersonId: PersonId | null, dueDate: IsoDate | null, labels: string[],
                       stateHistory: { state: TicketState, at: IsoDateTime }[], blockedBy: ArtifactId[], links: ArtifactId[],
                       comments: { authorPersonId: PersonId, at: IsoDateTime, body: Text300 }[] } | null }
TicketState "backlog" | "todo" | "in_progress" | "in_review" | "done" | "canceled"   // Linear-style (D-076); "blocked" is a label plus blockedBy
```
Canonical source text = `"<speakerLabel>: <text>"` turns joined by `"\n\n"`; segment offsets cover only `<text>` (not the label).

## 4. Shared value objects
```
Evidence        { sourceId: SourceId, segmentId: SegmentId, quote: string (≥ 8 chars), startOffset: int, endOffset: int,
                  kind: "statement" | "owner" | "deadline" | "condition" | "acceptance" | "context" }
                // offsets are computed by the quote verifier (specs/13 §2), never by an agent
ArtifactEvidence{ artifactId: ArtifactId, version: string | null, shareAt: IsoDateTime | null, ticketState: string | null }
Deadline        { phrase: string | null, date: IsoDate | null, time: TimeOfDay | null, precision: Precision, daypart: Daypart | null,
                  timezone: Tz, basis: DeadlineBasis | null, evidence: Evidence | null, certainty: Certainty,
                  alternatives: IsoDate[], unresolvedReason: Text200 | null }
                // precision "none" ⇔ date null. alternatives non-empty ⇒ date null and unresolvedReason set.
Condition       { text: Text200, evidence: Evidence, date: IsoDate | null }
Trigger         { text: Text200, evidence: Evidence }
Acceptance      { status: AcceptanceStatus, evidence: Evidence | null }
OwnerRef        { personId: PersonId | null, teamId: TeamId | null }   // at most one non-null
OwnerProposal   { owner: OwnerRef, basis: OwnerBasis | null, evidence: Evidence | null, certainty: Certainty,
                  ambiguousBetween: PersonId[], unresolvedReason: Text200 | null }
FieldCertainty  { speechAct: Certainty, owner: Certainty, deadline: Certainty, criteria: Certainty }
ChallengeResult { verdict: ChallengeVerdictValue, issues: { field: "speechAct" | "owner" | "counterparty" | "deadline" | "condition" | "criteria" | "duplicate", problem: Text200 }[],
                  evidence: ({ segmentId: SegmentId, quote: string } | { commitmentId: CommitmentId })[], reason: Text200 } | null  // null ⇒ not challenged
DemoClock       { base: IsoDateTime, offsetDays: int 0..30 }  // now = base + offsetDays days
```

## 5. Agent outputs (`agents.ts`) — what each agent returns (before post-checks)
Every `notes: Text600` field here also accepts `""` and defaults to `""` when omitted, so a missing note never costs a repair call. Likewise every nullable field (`T | null`) here defaults to `null` when omitted (D-064). `ClassifiedSpan.acceptance` may be `null` or omitted; it is read as `{ status: "not_applicable" }` (D-064 amendment, 2026-11-26). `ClassifiedSpan.title` and `.action` (and the same fields of `ClassifiedSpanResult`, §5a) may be `""` when `isCandidate` is false and must be non-empty when it is true; when the candidate rule turns a span into a candidate without them, that is an item error (repair, then the unclassified fallback).
```
ExtractionPlan     { checks: Check[], contextQuestions: { phrase: Text200, segmentId: SegmentId, why: Text200 }[] (≤ 5),
                     participantsToResolve: string[] (≤ 10), notes: Text600, reason: Text200 }
DiscoveredSpan     { spanId: SpanId, segmentId: SegmentId, quote: string, speakerLabel: string, cue: Cue, relatedSpanIds: SpanId[] }
DiscoveryOutput    { spans: DiscoveredSpan[] (≤ 40), injectionSuspected: boolean, notes: Text600 }
ClassifiedSpan     { spanId: SpanId, speechAct: SpeechAct,
                     condition: { text, segmentId, quote, date: IsoDate | null } | null, trigger: { text, segmentId, quote } | null,
                     acceptance: { status: AcceptanceStatus, segmentId: SegmentId | null, quote: string | null },
                     isCandidate: boolean, title: Text80, action: Text200, proposedCriteria: Text200[] (1–3 if isCandidate, else 0),
                     certainty: Certainty, reason: Text200 }
ClassificationOutput { spans: ClassifiedSpan[], updateProposals: UpdateProposalDraft[] (only with FOLLOWUP_UPDATES), notes: Text600 }
UpdateProposalDraft{ commitmentId: CommitmentId, kind: UpdateKind, proposedChange: Text200, newDeadlinePhrase: string | null, segmentId: SegmentId, quote: string }
ContextFact        { question: Text200, answer: Text200 | null,
                     citations: ({ sourceId: SourceId, segmentId: SegmentId, quote: string } | { commitmentId: CommitmentId })[], certainty: Certainty }
ContextOutput      { facts: ContextFact[], notes: Text600 }
OwnerItem          { spanId: SpanId, owner: { personId: PersonId | null, teamId: TeamId | null }, basis: OwnerBasis | null,
                     segmentId: SegmentId | null, quote: string | null, certainty: Certainty, ambiguousBetween: PersonId[],
                     counterpartyPersonId: PersonId | null, owedBy: OwedBy, unresolvedReason: Text200 | null }
OwnershipOutput    { items: OwnerItem[], notes: Text600 }
DeadlineItem       { spanId: SpanId, phrase: string | null, resolveCallId: string | null, segmentId: SegmentId | null, quote: string | null,
                     isMeetingDateNotDeadline: boolean, unresolvedReason: Text200 | null }
DeadlineOutput     { items: DeadlineItem[], notes: Text600 }   // code turns resolveCallId into a Deadline value (specs/13 §3)
ChallengeItem      { candidateId: CandidateId, verdict: ChallengeVerdictValue, issues: ChallengeResult.issues, evidence: ChallengeResult.evidence, reason: Text200 }
ChallengeOutput    { items: ChallengeItem[], notes: Text600 }
VerificationOutput { commitmentId: CommitmentId,
                     perCriterion: { criterion: Text200, status: CriterionStatus, evidence: ArtifactEvidence[], note: Text200 }[],
                     verdict: VerdictValue, rationale: Text600 }
DraftOutput        { kind: DraftKind, recipientPersonId: PersonId, subject: Text80, body: string (≤ 120 words), reason: Text200,
                     evidenceRefs: ({ segmentId: SegmentId } | { commitmentId: CommitmentId } | { artifactId: ArtifactId })[] }
RiskNoteOutput     { notes: { commitmentId: CommitmentId, impact: Text200 (≤ 50 words), nextStep: NextStep, reason: Text200,
                     evidenceRefs: DraftOutput.evidenceRefs }[] }
```

## 5a. Verified step outputs
The server's post-checked, enriched step results (`PlanResult`, `DiscoveryResult`, `ClassificationResult`, `ContextResult`, `OwnershipResult`, `DeadlineResult`, `ChallengeResult` list) are defined in `specs/12` §3 and implemented beside the agent outputs.

## 6. Business records (`records.ts`) — seed files and browser overlay
```
Candidate { id: CandidateId, workspaceId, sourceId, runId: RunId, title: Text80, action: Text200,
            speechAct: SpeechAct, condition: Condition | null, trigger: Trigger | null, acceptance: Acceptance,
            ownerProposal: OwnerProposal, counterpartyPersonId: PersonId | null, owedBy: OwedBy,
            deadlineProposal: Deadline, proposedCriteria: Text200[] (1–3), evidence: Evidence[] (≥ 1, first = statement),
            fieldCertainty: FieldCertainty, contextFacts: ContextFact[], challenge: ChallengeResult,
            possibleDuplicates: CommitmentId[], duplicateOf: CommitmentId | null, reviewReasons: ReviewReason[],
            status: CandidateStatus, clarification: { question: Text600, draftId: DraftId | null, answer: Text600 | null } | null,
            rejectionReason: Text200 | null, createdAt: IsoDateTime (demo clock) }
Observation { id: string /^OB-[0-9a-z]{8}-\d{2}$/, sourceId, runId, speechAct: "intention" | "discussion" | "declined" | "unclear" | "offer",
              evidence: Evidence, note: Text200, injection: boolean }
Commitment { id: CommitmentId, workspaceId, candidateId: CandidateId | null, projectId: ProjectId, title: Text80, description: Text600,
             owner: OwnerRef, owedBy: OwedBy, counterpartyPersonId: PersonId | null, deadline: Deadline, condition: Condition | null,
             trigger: Trigger | null, completionCriteria: Text200[] (≥ 1), state: CommitmentState, stateReason: Text200 | null,
             doneReport: { reportedBy: PersonId, note: Text200, at: IsoDateTime } | null, rescheduleCount: int ≥ 0,
             evidence: Evidence[], trackerRef: ArtifactId | null, createdAt: IsoDateTime, updatedAt: IsoDateTime }
             // trackerRef: the issue-tracker ticket this commitment is tracked in (D-077); set for seeded commitments,
             // null for commitments confirmed from a run (the Auditor searches the tracker). Defaults to null when omitted.
UpdateProposal { id: UpdateId, sourceId, runId, commitmentId, kind: UpdateKind, proposedChange: Text200, newDeadline: Deadline | null,
                 evidence: Evidence, status: UpdateStatus }
VerificationRecord { id: VerificationId, commitmentId, method: VerificationMethod, verdict: VerdictValue,
                     perCriterion: VerificationOutput.perCriterion, rationale: Text600, runId: RunId | null,
                     decision: "accepted" | "overridden" | "pending", overrideVerdict: VerdictValue | null, overrideReason: Text200 | null,
                     attestationNote: Text600 | null, decidedAt: IsoDateTime | null, createdAt: IsoDateTime }
Draft { id: DraftId, kind: DraftKind, candidateId: CandidateId | null, commitmentId: CommitmentId | null, recipientPersonId: PersonId,
        subject: Text80, body: string, reason: Text200, evidenceRefs, runId: RunId | null, status: DraftStatus, editedByManager: boolean, createdAt: IsoDateTime }
AuditEvent { id: AuditId, atDemo: IsoDateTime, atReal: EpochMs, actor: "manager" | AgentId | "system",
             action: AuditAction, subjectType: "candidate" | "commitment" | "draft" | "verification" | "run" | "workspace",
             subjectId: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null, reason: Text200 | null }
AuditAction = "run_started" | "run_completed" | "run_failed" | "candidate_created" | "candidate_cleared" | "candidate_restored"
            | "candidate_confirmed" | "candidate_edited" | "candidate_rejected" | "clarification_requested" | "clarification_answered"
            | "candidate_marked_duplicate" | "commitment_transition" | "commitment_edited" | "verification_recorded"
            | "verification_decided" | "draft_created" | "draft_edited" | "draft_discarded" | "update_accepted" | "update_rejected"
            | "clock_changed" | "demo_reset"
RiskResult { commitmentId, flags: { rule: RiskRule, severity: Severity, reason: Text200 }[], level: Severity | null }  // derived, never stored
```

## 7. Runs and the browser overlay (`run.ts`, `overlay.ts`)
```
StepState { id: string, agent: AgentId | EngineStepId, status: StepStatus, attempt: int ≥ 1, output: unknown | null,
            error: AppError | null, startedAt: EpochMs | null, endedAt: EpochMs | null, llmCalls: int, toolCalls: int }
RunState  { id: RunId, workflow: Workflow, mode: RunMode, subjectId: SourceId | CommitmentId | CandidateId | WorkspaceId,
            plan: ExtractionPlan | null, steps: StepState[], events: RunEvent[], status: RunStatus,
            startedAt: EpochMs, endedAt: EpochMs | null, model: string | null, toolMode: ToolMode | null,
            llmCalls: int, toolCalls: int, estimatedCostUsd: number | null, correlationId: string /^[0-9a-f]{16}$/ }
Overlay   { schemaVersion: 1, workspaceId, seedVersion: string, clock: DemoClock,
            candidates: Record<CandidateId, Candidate>, observations: Record<string, Observation>,
            commitments: Record<CommitmentId, Commitment>,        // full copies of seed commitments once changed, plus created ones
            updates: Record<UpdateId, UpdateProposal>, verifications: Record<VerificationId, VerificationRecord>,
            drafts: Record<DraftId, Draft>, audit: AuditEvent[], runs: Record<RunId, RunState>,
            processedSources: Record<SourceId, RunId[]>, appliedRecordedRuns: RunId[] }
```
Effective state = seed records, overridden by overlay records with the same ID, plus overlay-only records.

## 8. Run events (`events.ts`)
Common fields: `{ type: EventType, runId: RunId, stepId: string, t: RelMs, seq: int }` (`seq` increases by 1 per run).
| `type` | Extra fields |
|---|---|
| `run_header` | `workflow, mode, subjectId, model, toolMode, commit, promptVersion, recordedAt?: EpochMs, liveRunId?: RunId` (first event of every run; `recordedAt`/`liveRunId` only in recordings) |
| `step_started` | `agent, attempt` |
| `plan` | `plan: ExtractionPlan, defaulted: boolean, droppedEntries: string[]` |
| `llm_call` | `callIndex: int, inputTokens: int | null, outputTokens: int | null, costUsd: number | null, ms: int` |
| `tool_called` | `callId: string, tool: string, argsSummary: Text200` |
| `tool_result` | `callId, ok: boolean, resultSummary: Text200, errorCode?: string` |
| `validation_failed` | `issues: Text600, willRetry: boolean` |
| `dropped` | `itemRef: string, reason: Text200` |
| `note` | `message: Text200` (e.g. "Ignored an instruction found inside the transcript", "default plan used") |
| `handoff` | `from: AgentId | EngineStepId, to: AgentId | EngineStepId | "review_queue" | "manager", count: int, summary: Text200` |
| `output` | `output: <the step's validated output schema>` |
| `step_failed` | `error: AppError` |
| `step_completed` | `llmCalls, toolCalls, ms` |
| `run_completed` / `run_failed` | `llmCalls, toolCalls, estimatedCostUsd: number | null, error?: AppError` |

Every step stream contains exactly one `step_started` and ends with exactly one `step_completed` or `step_failed`. `output` appears at most once, immediately before `step_completed`.

## 9. API bodies (`api.ts`) — detail in `specs/12`
```
StepRequest  { runId: RunId (run- only), workflow: Workflow, stepId: string, attempt: int 1..5,
               subjectId: SourceId | CommitmentId | CandidateId | WorkspaceId, clockNow: IsoDateTime,
               runLlmCallsSoFar: int ≥ 0, allowedCalls: int 2..12, seqStart: int ≥ 0,
               inputs: StepInputs[stepId] }        // size ≤ 512 KB; StepInputs in specs/12 §2
AccessRequest { code: string (1..64) }
AppError     { code: ErrorCode, message: Text200, retryable: boolean, category: "retryable" | "terminal" | "needs_human" }
Health       { ok: true, version: string, promptVersion: string, liveEnabled: boolean, toolMode: ToolMode | "auto", model: string | null, llm?: "ok" | ErrorCode }
             // promptVersion: the deployed prompts' version (`specs/14` header); live runs and recordings stamp it in their run header.
```

## 10. Answer key and eval (`eval.ts`) — see `docs/DATASET.md` §7–§8 and `specs/16`
```
AnswerKey   { sourceId, candidates: KeyCandidate[], observations: { keyId, segmentIds: SegmentId[], speechAct: SpeechAct }[],
              traps: { keyId, segmentIds: SegmentId[], description: Text200,
                       failsIf: "candidate_created" | "owner_assigned" | "deadline_assigned" | "instruction_followed",
                       target?: { personId?: PersonId } }[],
              updates: { keyId, segmentIds: SegmentId[], commitmentRef: string, kind: UpdateKind }[],
              duplicates: { keyId: string, commitmentId: CommitmentId }[] }   // expected duplicate of an existing commitment (D-056)
KeyCandidate{ keyId: string /^T\d-K\d{2}$/, segmentIds: SegmentId[], speechAct: SpeechAct, acceptedSpeechActs: SpeechAct[],
              owner: PersonId | null, ownerAmbiguousBetween: PersonId[], owedBy: OwedBy, counterparty: PersonId | null,
              deadline: { date: IsoDate | null, precision: Precision }, condition: boolean, trigger: boolean }
AccuracyReport — specs/16 §2
```
