# ARCHITECTURE.md

Status: **Baseline v2 (2026-11-25).** Stack: Next.js + TypeScript (D-045), `openai` SDK against LiteLLM with an in-house agent runtime (D-046), Tailwind + Radix primitives (D-047), Luxon (D-048). Remaining technical details: `docs/TECH_RECOMMENDATION.md` (D-049, accepted).

## 1. Architectural goals

1. **Evidence first:** every candidate, commitment field and verification verdict traces to a source span or artifact.
2. **Human-accountable:** agents propose; the manager confirms, edits, rejects and accepts verdicts.
3. **Agents reason, code decides:** LLMs interpret language and investigate; deterministic code owns dates, state, risk, metrics, validation and caps (D-004).
4. **Real agent collaboration:** a planner, specialists with tools, and agents that check other agents' work (Challenger, Verification).
5. **Stateless and cheap:** fits Vercel Hobby and a $25 one-off model budget (L-1…L-6, D-062).
6. **Honest demo:** what judges see is what the product does; recorded runs are real and labelled.
7. **Demo-to-production path:** the domain model keeps tenant, permission and provenance concepts so the later architecture (§16) can be added without redesign.

## 2. Fixed constraints (from `docs/RULES_SNAPSHOT.md`)

| Constraint | Source | Consequence |
|---|---|---|
| Next.js or FastAPI/Flask, deployed on Vercel Hobby | R-13, R-14, R-24 | Serverless functions only; no always-on worker or queue |
| 5 min per request; no state between requests; 4.5 MB payloads | L-1, L-2, L-3 | One agent step per request; the browser drives the run; bundled data loaded server-side |
| LiteLLM key, server-only, model list arrives Friday | R-10, R-20, R-21, Q-2 | Single model gateway; runtime works with or without native tool calling |
| $25 one-off total model budget | Q-5, L-4, D-062 | Per-step and per-run call caps; recorded runs for normal viewing; live runs behind an access code |
| Made-up data only | R-12 | All data bundled from `docs/DATASET.md`; no paste or upload |
| No server-side writes (owner decision) | D-013 | No database, no object storage; visitor state in browser storage (D-014) |

## 3. Conceptual system

```mermaid
flowchart LR
  subgraph Browser
    UI[Web UI]
    RD[Run driver<br/>sequences steps]
    VS[(Visitor state<br/>browser storage:<br/>review decisions, lifecycle,<br/>audit, live-run results,<br/>demo clock offset)]
    REC[Recorded run player]
  end
  subgraph Server["Server (stateless functions)"]
    STEP[Step endpoint<br/>one agent step per request]
    ACC[Access-code check]
    RT[Agent runtime<br/>prompts, tool loop,<br/>validation, caps]
    TOOLS[Read-only tools]
    ENG[Deterministic engines<br/>quote check, dates, dedupe,<br/>lifecycle, risk, metrics, plan validator]
  end
  DATA[(Bundled data files<br/>workspace, directory, sources,<br/>artifacts, answer key*,<br/>recorded runs)]
  LLM[LiteLLM gateway]

  UI <--> VS
  UI --> RD --> STEP
  UI --> REC --> DATA
  STEP --> ACC
  STEP --> RT --> LLM
  RT --> TOOLS --> DATA
  RT --> ENG
  UI --> ENG
```
\* The answer key is used only by the eval script and the Accuracy panel; no agent tool can read it.

Deterministic engines are pure modules usable on both sides: the browser runs lifecycle, risk and metrics over the bundled seed plus the visitor's overlay; the server runs validation, quote checks and tool logic.

## 4. Components

### 4.1 Web UI
Overview, Review queue, Commitments, Sources, Agent activity, Accuracy, demo controls (clock, reset, access code, judge guide). See `DESIGN.md`.

### 4.2 Visitor state (browser storage)
- An **overlay** on the bundled seed: candidate decisions, created/edited commitments, state transitions, verification records, drafts, audit events, live-run results, demo clock offset.
- Keyed by workspace ID and a seed version; a changed seed version invalidates the overlay with a notice.
- "Reset demo" clears the overlay. Nothing is sent to or stored on the server (D-014).
- Unavailable storage (private mode, blocked) → the app still works for the session, with a notice.

### 4.3 Step endpoint and run driver
- The browser's run driver starts a workflow, calls the step endpoint once per agent step, and stores each step's output in the run state.
- The server loads bundled data by ID, re-validates every input against its schema, never trusts data content from the client, runs one agent step with its tool loop, and streams run events back.
- A step that fails or is interrupted (reload, timeout) is marked retryable; completed steps are kept. This is the meaning of "resumable" in the competition build.
- Live steps require a valid access-code session (D-016).

### 4.4 Agent runtime
- Each agent = system prompt + allowed tools + input schema + output schema + caps + post-checks (`specs/10`).
- Tool use through one adapter with two modes: native tool calling when the model supports it, otherwise a strict JSON action protocol parsed by code. Both emit the same run events (D-036).
- Source text is wrapped as untrusted data; instructions inside it are ignored and reported.
- Output validation: schema parse → post-checks (quotes, IDs, enums) → one repair retry → visible failure.

### 4.5 Tools
Read-only, deterministic functions over bundled data (and, where needed, the browser-held state passed in the step input and re-validated). No network, no filesystem outside the data folder, no access to the answer key. Catalogue in `specs/10` §2.

### 4.6 Deterministic engines
| Engine | Responsibility |
|---|---|
| Quote verifier | Every quote must match the stored segment text at the cited offsets (whitespace/quote-mark normalisation only) |
| Date normaliser | Resolves deadline phrases against source date/time and timezone; exposed to agents as the `resolve_date` tool |
| Directory matcher | Resolves names to people; returns all plausible matches; exposed as `lookup_person` |
| Plan validator | Validates the Supervisor's plan against allowed options; substitutes the default plan if invalid |
| Duplicate pre-filter | Proposes candidate/commitment pairs by owner, project, date window and text similarity |
| Lifecycle | Candidate and commitment state machines; reason requirements; audit events |
| Risk rules | Flags and reasons relative to the demo clock (§11) |
| Metrics | Overview counts with definitions; reconcile with list filters |
| Budget guard | Per-step and per-run call caps; per-session live-run limit |
| Eval matcher | Matches extraction output to the answer key; shared by the eval script and the Accuracy panel |

### 4.7 Bundled data
Defined in `docs/DATASET.md`: workspace, clients, projects, teams, people (internal and client contacts), sources (5 labelled transcripts T1–T5 + context sources S-00 and S-01), seeded candidates/commitments in every state, mock artifact store (documents with versions and share history, tracker tickets), answer key, recorded runs.

## 5. Workflows

Each workflow is a small deterministic graph executed by the run driver; the Supervisor's plan selects optional steps in WF-1 only. Agents batch their work per source or per request (one step handles all candidates), keeping call counts low.

### WF-1 Extraction (MUST) — trigger: "Process meeting" on a source
```mermaid
flowchart LR
  P[Supervisor: plan] --> D[Discovery]
  D --> C[Classification]
  C --> X{plan: context needed?}
  X -- yes --> CI[Context Investigator]
  X -- no --> R
  CI --> R
  subgraph R[Resolution, parallel]
    O[Ownership]
    DL[Deadline]
  end
  R --> V[Assemble: duplicate pre-filter,<br/>review reasons — engine, no AI]
  V --> CH[Challenger]
  CH --> Q[Review queue]
```
- Discovery is high-recall; Classification decides what is a candidate (`specs/02`).
- Each agent step's post-checks drop items whose evidence doesn't verify (shown as `dropped` events in the timeline, never silently); the client-side Assemble step builds candidates (`specs/13` §7).
- Challenger verdicts: `uphold` → queue; `flag` → queue with the flag on top; `reject` → "Cleared by Challenger" list, restorable by the manager (D-038).
- Follow-up variant (SHOULD, FR-18): when the plan enables `FOLLOWUP_UPDATES`, Classification also emits update proposals against existing commitments.

### WF-2 Verification (MUST) — trigger: "Verify" on a commitment marked done (or disputed, to re-verify)
Verification agent → (engine) record verdict → manager accepts or overrides → lifecycle transition (`specs/05`).

### WF-3 Clarification draft (MUST) — trigger: reviewer chooses "Needs clarification"
Communication Drafting writes an unsent question to the proposed owner if internal, else the internal counterparty, else the project manager (`specs/06`), using the reviewer's question (`specs/06`).

### WF-4 Risk review (MUST engine, SHOULD agents) — trigger: overview load, clock change, or "Draft follow-ups"
Risk engine computes flags (always, no LLM). On request (SHOULD): Risk & Escalation writes impact notes for at-risk commitments, then Communication Drafting writes reminder drafts.

### Recorded runs
One recorded run per demo workflow (WF-1 on the main transcript, WF-2 on the clean and the conflicting commitment, WF-4 if built) is produced from a real run of the deployed code and bundled (`specs/08` §5).

## 6. Agents

The Supervisor plus **nine specialists**. Detailed contracts in `specs/10`.

| Agent | Workflow | Responsibility | Key tools | Output | Priority |
|---|---|---|---|---|---|
| Supervisor (planner) | WF-1 | Reads the source outline and workspace context; chooses which optional checks run and which references need investigation | `get_source_outline`, `list_participants`, `find_related_sources` | `ExtractionPlan` | M |
| Discovery | WF-1 | Finds every span that may express an obligation, request, offer, decline or schedule change | `get_segments`, `search_source` | `DiscoveryOutput` | M |
| Classification | WF-1 | Speech act, condition/trigger/acceptance, action summary, proposed completion criteria; decides candidate vs observation | `get_segments`, `search_source` | `ClassificationOutput` | M |
| Context Investigator | WF-1 (when planned) | Resolves references using earlier sources, existing commitments and the directory | `find_related_sources`, `search_sources`, `list_commitments`, `lookup_person` | `ContextOutput` | M |
| Ownership Resolution | WF-1 | Owner and counterparty with basis and evidence, or unresolved | `lookup_person`, `get_project_team`, `get_segments` | `OwnershipOutput` | M |
| Deadline Resolution | WF-1 | Deadline phrase → normalised deadline via the date tool, or unresolved | `resolve_date`, `get_source_metadata`, `get_segments` | `DeadlineOutput` | M |
| Challenger | WF-1 | Tries to refute each candidate; uphold / reject / flag with evidence | `get_segments`, `search_source`, `lookup_person`, `resolve_date`, `list_commitments` | `ChallengeOutput` | M |
| Verification | WF-2 | Checks a done-reported commitment against its completion criteria using artifacts | `search_artifacts`, `get_artifact`, `get_artifact_history`, `get_ticket`, `get_commitment` | `VerificationOutput` | M |
| Communication Drafting | WF-3, WF-4 | Clarification drafts (M); reminder/escalation drafts (S); internal recipients only; never sent | `get_commitment`, `lookup_person`, `get_project_team` | `DraftOutput` | M / S |
| Risk & Escalation | WF-4 | Impact note and proposed next step on top of deterministic risk flags; never sets the risk level | `get_commitment`, `get_segments`, `list_commitments`, `get_artifact_history` | `RiskNoteOutput` | S |

Overlap rules: Discovery never classifies; Classification never resolves owners or dates; Ownership and Deadline never decide whether something is a commitment; the Challenger never creates candidates or edits fields (it may say what is wrong); Risk & Escalation never computes risk; nothing an agent outputs changes state until code validates it and, where required, a human accepts it.

Honest copy: "a supervisor and nine specialist agents, plus deterministic engines". Not every agent runs in every workflow.

## 7. Domain model

All records carry `workspace_id`. Seed records come from bundled files; visitor-created or changed records live in the browser overlay. This table gives meaning; exact field names and types are in `specs/11` (which wins on shape).

| Entity | Key fields |
|---|---|
| Workspace | id, name (fictional firm), timezone, demo_date, seed_version |
| Client | id, name (fictional) |
| Project | id, client_id, name, team_id, manager_person_id |
| Team | id, name, manager_person_id |
| Person | id, name, aliases, title, team_id, organisation (`internal` / client_id), email (fictional, `.example`), is_demo_persona |
| Source | id, project_id, title, source_type (`meeting_transcript`), started_at, timezone, participants[], is_follow_up_of?, checksum, visibility (`project` default) |
| SourceSegment | id (stable), source_id, ordinal, speaker_person_id?, speaker_label, text, start_offset, end_offset |
| Evidence | id, source_id, segment_id, quote, start_offset, end_offset, kind (`statement`, `owner`, `deadline`, `condition`, `acceptance`, `context`); artifact evidence is a separate reference type (`specs/11` §4) |
| AgentRun | id, workflow (`extraction`, `verification`, `clarification`, `risk_review`), mode (`live`, `recorded`), subject_id, plan, status, started_at, ended_at, model, tool_mode, call counts, correlation_id |
| AgentStep | id, run_id, agent, status, attempt, inputs_ref, output, error_code, started_at, ended_at, llm_calls, tool_calls |
| RunEvent | run_id, step_id, t, type, payload (redacted, summarised) |
| Candidate | id, source_id, run_id, title, action, speech_act, condition?, trigger?, acceptance, owner_proposal, counterparty_person_id, owed_by, deadline_proposal, proposed_criteria[], evidence[], field_certainty, context_facts, challenge, possible_duplicates, duplicate_of?, review_reasons[], status, clarification?, rejection_reason? |
| Observation | id, source_id, run_id, speech_act (`intention`, `discussion`, `declined`, `unclear`, or an unaccepted `offer`), evidence, note, injection flag |
| Commitment | id, candidate_id?, project_id, title, description, owner_person_id? / owner_team_id?, owed_by (`firm` / `client`), counterparty_person_id?, deadline, condition?, completion_criteria[], state, risk (derived), created_at, updated_at |
| Deadline (value) | phrase, date?, time?, precision (`datetime`, `daypart`, `date`, `week`, `none`), daypart?, timezone, basis (`explicit`, `relative`, `inferred`), evidence_id, certainty |
| UpdateProposal (S) | id, source_id, commitment_id, kind (`progress`, `completion_claim`, `reschedule`, `blocker`, `cancellation`), proposed_change, evidence[], status |
| Artifact | id, project_id, kind (`document`, `ticket`), title, versions[{version, status, created_at, author}], shares[{to_person_id, at}], ticket_state? |
| VerificationRecord | id, commitment_id, method (`artifact_check`, `manager_attestation`), verdict (`verified`, `not_verified`, `conflicting`, `needs_human_review`), per_criterion[], rationale, run_id?, decision (`pending`, `accepted`, `overridden`), override_verdict?, override_reason?, attestation_note?, decided_at?, created_at |
| Draft | id, kind (`clarification`, `reminder`, `escalation`), commitment_id? / candidate_id?, recipient_person_id (internal only), subject, body, reason, evidence[], run_id, status (`draft`, `discarded`) |
| AuditEvent | id, at (demo clock and real time), actor (`manager`, agent name, `system`), action, subject, before?, after?, reason? |
| AnswerKey | per source: expected candidates, observations, traps (eval only) |

Field certainty is categorical (`high`, `medium`, `low`) and always paired with a basis and evidence; no numeric percentages in the UI (D-034).

## 8. Lifecycles

### 8.1 Candidate
```mermaid
stateDiagram-v2
  [*] --> PendingReview: Challenger uphold / flag
  [*] --> Cleared: Challenger reject
  Cleared --> PendingReview: manager restores
  PendingReview --> Confirmed: manager confirms (creates Commitment)
  PendingReview --> Rejected: manager rejects (reason)
  PendingReview --> NeedsClarification: question + unsent draft
  PendingReview --> Duplicate: linked to existing commitment
  NeedsClarification --> PendingReview: answer recorded
  NeedsClarification --> Confirmed
  NeedsClarification --> Rejected
```
No automatic confirmation (D-002). "Cleared" is a view of Challenger-rejected candidates, not a deletion.

### 8.2 Commitment
```mermaid
stateDiagram-v2
  [*] --> Open
  Open --> InProgress
  Open --> Blocked: reason
  InProgress --> Blocked: reason
  Blocked --> InProgress
  Open --> DoneReported
  InProgress --> DoneReported
  Blocked --> DoneReported
  DoneReported --> Verified: verdict verified accepted, or attestation
  DoneReported --> Disputed: verdict conflicting accepted
  DoneReported --> InProgress: verdict not_verified accepted
  Disputed --> InProgress: resolved, not done
  Disputed --> Verified: re-verification verified accepted, or attestation
  Disputed --> Disputed: re-verification conflicting accepted
  Verified --> InProgress: reopened (reason)
  Open --> Cancelled: reason
  InProgress --> Cancelled: reason
  Blocked --> Cancelled: reason
  Disputed --> Cancelled: reason
```
- Derived flags (not states): overdue, due soon, no owner, no deadline, acceptance not evidenced, conditional, done without proof (done reported more than 1 day ago and not verified, or disputed).
- Every transition is validated by the lifecycle engine and appended to the audit timeline.
- `needs_human_review` verdict leaves the commitment in Done reported with a flag.

## 9. Classification model
- **Speech act:** `promise`, `accepted_request`, `assigned_request`, `offer`, `intention`, `discussion`, `declined`, `unclear`.
- **Attributes:** `condition {text, evidence}`, `trigger {text, evidence}` (event-based start such as "once I have a result"), `acceptance {status: explicit | implied | not_evidenced | not_applicable, evidence}`.
- **Candidate rule:** `promise` and `accepted_request` → candidate; `assigned_request` → candidate flagged "acceptance not evidenced" unless acceptance is explicit (D-023); `offer` → candidate only if accepted in the source, else observation; `intention`, `discussion`, `declined`, `unclear` → observation (visible on the source page, never in the queue).
- Conditions and triggers are preserved on the candidate and the commitment.

## 10. Verification model
- Completion criteria are proposed by Classification at extraction and confirmed/edited by the manager (D-029).
- Methods: `artifact_check` (Verification agent against the mock store) and `manager_attestation` (labelled "Verified by attestation", requires a note; fallback when no artifact can exist).
- Verdicts: `verified`, `not_verified`, `conflicting`, `needs_human_review`, each with cited artifact evidence and a short rationale. A keyword match or a status label alone is never sufficient.
- The manager accepts or overrides (override requires a reason); only then does the lifecycle change.

## 11. Risk model and demo clock
- **Demo clock:** the workspace has a labelled `demo_date` (Wed 25 Nov 2026, Asia/Karachi). The visitor may advance it by days (stored as an offset in the overlay); reset returns it. All date logic takes `now` as an input; no engine reads the system clock (D-024).
- **Rules** (deterministic, each producing a reason string):
  - Overdue: deadline end passed and state not Done reported / Verified / Cancelled.
  - Due soon: deadline end within the horizon (default 2 days), not yet passed, and state not Done reported / Verified / Cancelled.
  - Blocked.
  - No owner, or owner unresolved.
  - Done without proof: Done reported and not Verified for more than 1 day, or Disputed (the same definition drives the metric and headline).
  - Condition at risk: a recorded condition's own date passed without a recorded resolution.
  - Rescheduled twice or more (needs FR-18 data).
- Deadline end: precision `datetime` → that time; `daypart` → end of daypart (morning 12:00, afternoon 17:00, evening 21:00, end of day 23:59); `date` → 23:59 local; `week` → Friday 23:59; `none` → no deadline rules. All in the source timezone.
- Risk level shown = highest-severity rule triggered, with all reasons listed. LLM impact notes (S) are labelled as AI-written and never change the level.

## 12. Budget and caps
- Per-step LLM call cap = tool cap + validation retry + budget message (values per agent in `specs/10`).
- Per-run caps (hard ceilings, D-051): extraction ≤ 45 calls (typical 15–25), verification ≤ 10, clarification ≤ 5, risk review ≤ 35 (Risk & Escalation 8 + up to 5 drafts × 5); reset to 1.3 × the Friday measurement, never above these.
- Per access session: ≤ 3 live runs per PKT day, counted in the signed access cookie (re-entering the code starts a new count — accepted limitation; the key's own spend cap is the hard backstop).
- Budget allocation (D-037, refine when the exact cap is known): development and smoke tests 30%, evaluation 25%, recordings 10%, judges' live runs 35%.

## 13. Security (competition build)
- LLM key and access-code secret only in server env; the LLM module is server-only; logs contain error codes and step IDs, never prompts, source text or keys.
- Access code: server-side constant-time check → signed, HttpOnly, time-limited cookie; failed attempts rate-limited.
- No visitor-supplied text reaches the model (samples only), but all source text is still treated as untrusted and wrapped; one sample contains an injected instruction to prove the defence.
- Tools are read-only and scoped to bundled data; no tool can read the answer key (test enforced).
- Evidence visibility inherits source visibility in the model; with a single persona everything in the demo workspace is visible.

## 14. Observability
- Every run has a run ID and correlation ID; every step emits typed events (`run_header`, `step_started`, `plan`, `llm_call`, `tool_called`, `tool_result`, `validation_failed`, `dropped`, `note`, `handoff`, `output`, `step_failed`, `step_completed`, `run_completed`, `run_failed`; full definitions in `specs/11` §8) with redacted summaries.
- Events drive the live timeline, the recorded-run player, the eval report and the audit timeline.
- Captured per step: agent, model, tool mode, prompt and schema version, duration, call counts, error category, retries.
- No chain-of-thought; concise rationale fields only.

## 15. Key non-functional requirements
- Every confirmed commitment has source provenance; every verified commitment has a verification record.
- Agent failures are visible and retryable; nothing is silently dropped.
- Dates are timezone-aware and computed only by code.
- The full demo runs without a model key (recorded runs).
- Keyboard accessible; 1280 px and 768 px layouts.

## 16. Later architecture (post-competition, retained)
These requirements stay valid for a production version and are deliberately out of the competition build:
- Authentication (SSO), memberships, roles (member, manager, reviewer capability, executive viewer, admin) and server-side row-level authorization on every read and write.
- Tenant isolation enforced in a relational database; object storage for uploaded sources.
- Durable workflow execution (queue/workflow engine) with idempotency keys, bounded retries with backoff, resumable runs and scheduled risk checks.
- Ingestion of pasted/uploaded transcripts (with type/size validation, malware scanning, safe extraction), email, calendar, Teams/Slack; checksum deduplication per tenant.
- Policy-gated tool gateway with approval tokens for consequential actions; dry-run mode; least-privilege, revocable, opt-in connectors (read-only first).
- Real reminder/escalation sending behind an approval bound to the exact content and recipient; delivery status; opt-outs.
- Verification adapters for task systems (Jira/Linear/Azure DevOps) and document repositories (SharePoint/Drive/Confluence).
- Audit of sensitive reads; retention, deletion, export and legal hold policies; encryption at rest; no model training on company data without approval.
