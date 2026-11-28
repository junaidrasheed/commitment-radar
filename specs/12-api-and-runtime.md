# SPEC-12 — Step API, run driver and agent runtime

Status: **Implementation spec v1 (2026-11-25).** Shapes come from `specs/11`; agent behaviour from `specs/10`; prompt text from `specs/14`; engines from `specs/13`. Decisions: D-013, D-014, D-016, D-036, D-037, D-045, D-046, D-049.

## 1. Workflow graphs (`lib/state/graphs.ts`)

Step IDs are fixed strings. "Client" steps run in the browser (deterministic engine, no LLM, no request); all others are one `POST /api/step` each.

### WF-1 `extraction` (subject: `SourceId`)
| Step | Agent | Runs on | Depends on | Condition |
|---|---|---|---|---|
| `plan` | supervisor | server | — | always |
| `discover` | discovery | server | `plan` | always |
| `classify` | classification | server | `discover` | always |
| `context` | contextInvestigator | server | `classify` | validated plan has `CONTEXT` and ≥ 1 context question; else `skipped` |
| `owner` | ownership | server | `classify`, `context` | always (`OWNER` forced) |
| `deadline` | deadline | server | `classify`, `context` | always (`DEADLINE` forced) |
| `assemble` | engine | client | `owner`, `deadline` | always; skipped with a note if `classify` found 0 candidates (then `challenge` is skipped too) |
| `challenge` | challenger | server | `assemble` | ≥ 1 candidate |

`owner` and `deadline` run in parallel. Concurrency limit: 3 in-flight requests per run. A `skipped` or `degraded` dependency counts as satisfied.

### 1a. Step failure policy
Each step is either **blocking** or **degradable**. When a step fails with a retryable error and the automatic retry (§5) also fails:
- **blocking** → status `failed`, Retry button, dependants stay `waiting`;
- **degradable** → status `degraded`: the runner synthesises the fallback output below, emits a `note`, and dependants proceed. The step can still be retried manually; a successful retry replaces the fallback only if the run has not yet completed.
Terminal errors (`LLM_AUTH`, `LLM_BUDGET`, `NO_ACCESS`, `RUN_LIMIT`, `LIVE_DISABLED`, `BAD_REQUEST`, `NOT_FOUND`) and `RUN_CAP` stop scheduling: the run ends `failed`, completed steps are kept and shown, and nothing is applied to the overlay.
| Step | Policy | Fallback output |
|---|---|---|
| `plan` | degradable | default plan (`specs/13` §6), `defaulted: true` |
| `discover`, `classify`, `assemble` | blocking | — |
| `context` | degradable | `{ facts: [] }`; candidates get `context_not_investigated` |
| `owner`, `deadline` | degradable | `{ items: [] }`; `assemble` marks fields unresolved with `resolution_failed` |
| `challenge` | degradable | `{ items: [] }`; candidates go to the queue with `not_challenged` |
| `verify` | degradable | verdict `needs_human_review`, rationale "Verification did not finish: <message>"; the manager may attest |
| `draft` (WF-3), `draft:<id>` | degradable | no draft; the UI offers a blank draft for the manager |
| `risk_notes` | degradable | no notes; deterministic risk still shown |

### WF-2 `verification` (subject: `CommitmentId`)
| `verify` | verification | server | — | commitment state is `done_reported` or `disputed` (re-verification of a disputed commitment) |

### WF-3 `clarification` (subject: `CandidateId`)
| `draft` | drafting | server | — | candidate status becomes `needs_clarification` |

### WF-4 `risk_review` (SHOULD; subject: `ws-kestrel`)
| `risk_notes` | riskEscalation | server | — | ≥ 1 commitment with risk level ≥ medium (top 5 by severity, then deadline); subject is the workspace ID |
| `draft:<commitmentId>` | drafting | server | `risk_notes` | one per commitment the manager ticks "Draft follow-up" for (≤ 5) |

## 2. Step inputs (`StepInputs[stepId]`, validated by zod on the server)
`CommitmentSummary = { id: CommitmentId, title: Text80, ownerPersonId: PersonId | null, owedBy: OwedBy, deadlineDate: IsoDate | null, state: CommitmentState }` (≤ 50 per request).

| Step | `inputs` | Step output (the `output` event; §3) |
|---|---|---|
| `plan` | `{ projectCommitments: CommitmentSummary[] }` | `PlanResult` |
| `discover` | `{ plan: ExtractionPlan }` | `DiscoveryResult` |
| `classify` | `{ plan, spans: VerifiedSpan[], projectCommitments }` | `ClassificationResult` |
| `context` | `{ questions: ExtractionPlan.contextQuestions, candidates: ClassifiedSpanResult[] (isCandidate only), projectCommitments }` | `ContextResult` |
| `owner` | `{ candidates: ClassifiedSpanResult[], contextFacts: ContextFact[], participantsToResolve: string[] }` | `OwnershipResult` |
| `deadline` | `{ candidates: ClassifiedSpanResult[], contextFacts: ContextFact[] }` | `DeadlineResult` |
| `challenge` | `{ candidates: Candidate[], candidatePairs: [CandidateId, CandidateId][], projectCommitments }` (pairs from `assemble`, `specs/13` §8; D-057) | `ChallengeResult` (list) |
| `verify` | `{ commitment: Commitment }` | `VerificationOutput` |
| `draft` (WF-3) | `{ kind: "clarification", candidate: Candidate, question: Text600, projectCommitments }` | `DraftOutput` |
| `risk_notes` | `{ items: { commitment: Commitment, flags: RiskResult.flags }[] (≤ 5), projectCommitments }` | `RiskNoteOutput` |
| `draft:<id>` | `{ kind: "reminder" | "escalation", commitment: Commitment, flags: RiskResult.flags }` | `DraftOutput` |

Tools that read commitments (`list_commitments`, `get_commitment`) resolve against bundled seed commitments plus the `projectCommitments`/`commitment` records in the step's inputs. With `DUPLICATES` off in the plan, `assemble` computes no duplicate pairs and the Challenger receives an empty `projectCommitments`. The server always loads the source, segments, directory, projects and artifacts from bundled data by ID. Client-supplied records (commitments, candidates) are re-validated; any IDs in them must exist in bundled data or match the created-ID patterns; free-text source content is never accepted (`specs/09`).

## 3. Verified step outputs (server post-check results; added to `specs/11` §5a)
- `PlanResult = { plan: ExtractionPlan (validated), defaulted: boolean, droppedEntries: string[] }`
- `VerifiedSpan = DiscoveredSpan & { evidence: Evidence }` (Discovery `notes` are kept: `assemble` reads span IDs from them for the injection flag, `specs/13` §7) — `DiscoveryResult = { spans: VerifiedSpan[], injectionSuspected, notes }`
- `ClassifiedSpanResult = ClassifiedSpan with condition/trigger/acceptance carrying full `Evidence` (offsets computed), `isCandidate` replaced by the deterministic rule's value, plus `statement: Evidence` and `speakerLabel` copied from the verified span so later steps know where the candidate was said (D-057)` — `ClassificationResult = { spans: ClassifiedSpanResult[], updateProposals: UpdateProposal-shaped drafts with Evidence, corrections: { spanId, field, from, to }[], notes }`
- `ContextResult = { facts: ContextFact[] (citations verified) , notes }`
- `OwnershipResult = { items: (OwnerItem & { evidence: Evidence | null })[], notes }` — ambiguity enforced (`specs/13` §4)
- `DeadlineResult = { items: { spanId, deadline: Deadline, isMeetingDateNotDeadline }[], notes }` — `Deadline` built by code from the referenced `resolve_date` call
- `ChallengeResult = { items: ChallengeItem[] (exactly one per input candidate), notes }`

## 4. HTTP API
### `POST /api/step`
- **Route config:** Node.js runtime (the default; Cache Components forbids a `runtime` export), `maxDuration = 300`, response `Cache-Control: no-store`. Next 16 with `cacheComponents` removes the `dynamic` segment export: POST handlers are never cached, and GET handlers that read `process.env` or cookies call `await connection()` first (D-054).
- **Checks, in order:**
  | Check fails | Status | Code |
  |---|---|---|
  | Live env vars missing | 503 | `LIVE_DISABLED` |
  | No valid access cookie | 401 | `NO_ACCESS` |
  | Body > 512 KB | 413 | `BAD_REQUEST` |
  | Schema validation (incl. unknown IDs) | 400 | `BAD_REQUEST` / `NOT_FOUND` |
  | New run would exceed the cookie's daily run limit | 429 | `RUN_LIMIT` |
  | > 40 step requests per 10 min per cookie (in memory, per instance) | 429 | `RATE_LIMITED` |
- **New-run accounting:** a request whose `stepId` is the workflow's first step (`plan`, `verify`, `draft` for WF-3, `risk_notes`) with `attempt = 1` counts as a new live run. The response re-issues the cookie with `runs + 1`. Limit: **3 live runs per cookie per PKT calendar day** (D-037). Re-entering the code issues a fresh cookie (accepted limitation; the LiteLLM key cap is the backstop).
- **Run-level cap:** the request carries `runLlmCallsSoFar` and `allowedCalls` (`specs/11` §9). The runner computes `allowedCalls = min(stepCap, runCap − runLlmCallsSoFar − 2 × (other steps of the run not yet completed, incl. in flight))`, so parallel steps cannot together exceed the run cap; if `allowedCalls < 2` the step is not started and the run ends with `RUN_CAP`. The server uses `min(stepCap, allowedCalls)` and rejects `RUN_CAP` if `runLlmCallsSoFar ≥ runCap`. Workflow caps: `specs/10` §4 (lowered by `MAX_LLM_CALLS_PER_RUN`). Per-step caps alone bound a run even if the client lies.
- **Success:** 200, `Content-Type: application/x-ndjson; charset=utf-8`, one `RunEvent` per line (`specs/11` §8), starting with `step_started`, ending with exactly one `step_completed` or `step_failed`. `seq` continues from `seqStart` sent in the request (added to `StepRequest`). Errors before streaming starts are JSON `{ error: AppError }`.
- **Timeout:** internal abort at 240 s → `step_failed { code: STEP_TIMEOUT, retryable: true }`.

### `POST /api/access` and `DELETE /api/access`
- If live env vars (incl. `ACCESS_CODE`) are missing → 503 `LIVE_DISABLED`. Body `{ code }`. Constant-time compare with `ACCESS_CODE`. Success → 204 and cookie `cr_access`.
- Cookie value: `base64url(JSON { iat: EpochMs, day: IsoDate (PKT), runs: int }) + "." + base64url(HMAC-SHA256(ACCESS_COOKIE_SECRET, payload))`; attributes `HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=43200`. Valid if the HMAC matches and `iat` < 12 h old; `runs` resets when `day` ≠ today (PKT).
- Wrong code → 401 `NO_ACCESS`; 5 failures per IP (first `x-forwarded-for` hop) per 10 min (in memory) → 429 `RATE_LIMITED`.
- `DELETE` clears the cookie (204).
- `GET /api/access` → `{ active: boolean, runsLeftToday: int }` (no secrets).

### `GET /api/budget` (D-089)
- → `{ available: false }` when live env vars are missing, the gateway URL is local, or the gateway gives no figure; otherwise `{ available: true, spent: number, cap: number | null }` in USD from the gateway's key info (`/key/info`, tried at the base URL with and without `/v1`). Never calls a model, never echoes env values or the URL.
- Cached in server memory for 60 s and sent with `Cache-Control: public, max-age=60`; a gateway failure returns `{ available: false }` (never an error page).

### `GET /api/health`
`Health` (`specs/11` §9). Never calls the model and never echoes env values. With `?deep=1` and a valid cookie: one minimal model call → `llm: "ok" | ErrorCode` (does not count as a run).

## 5. Run driver (`lib/state/runner.ts`, browser; also used by scripts in Node)
- **Start:** `runId = "run-" + 8 random hex`; `correlationId` 16 hex; `RunState` created; `run_header` event emitted locally; overlay audit `run_started`.
- **Scheduling:** repeatedly start ready steps (dependencies completed, skipped or degraded; condition true) up to 3 in flight, in graph order.
- **Per step:** `fetch` with a streaming reader (the server sends `t` as ms since the step started; the runner re-bases it to the run start before storing the event); parse NDJSON line by line; apply each event to the run reducer; re-validate the `output` against the step's result schema before accepting.
- **Client steps:** `assemble` runs the engine (`specs/13` §7) and emits `step_started`, `handoff`, `output`, `step_completed` events locally.
- **Retries:** automatic once after 3 s for retryable codes (`LLM_RATE_LIMIT`, `LLM_UNAVAILABLE`, `STEP_TIMEOUT`, `RATE_LIMITED`, `OUTPUT_INVALID`, `TOOL_CAP`, network errors); then the failure policy (§1a) applies. Manual Retry sends `attempt + 1`, up to attempt 5 (then "Retry limit reached").
- **Interruption:** on reload, steps that were `running` become `failed` with `INTERRUPTED` (retryable); completed steps are kept (overlay `runs`).
- **Cancel:** aborts in-flight requests; running steps → `failed` `CANCELLED`; run status `cancelled`.
- **Completion:** when all steps are completed, skipped or degraded → `run_completed`; results (including fallbacks) are applied to the overlay by the reducer (§7). If a blocking step is failed and the user does not retry, the run stays open with status `running` until retried or cancelled; cancel → `cancelled`.
- **Run-level cap:** the driver sums `llm_call` events and stops scheduling at the workflow cap: "This run reached its model-call limit."
- **Download:** a finished live run offers "Download run log" (NDJSON, same format as recordings).

## 6. Error codes (`lib/schemas/errors.ts`)
| Code | Meaning | Retryable | Category |
|---|---|---|---|
| `BAD_REQUEST` | malformed/oversized request | no | terminal |
| `NOT_FOUND` | unknown ID | no | terminal |
| `NO_ACCESS` | missing/expired cookie or wrong code | no | needs_human |
| `LIVE_DISABLED` | live env vars missing | no | terminal |
| `RUN_LIMIT` | daily live-run limit reached | no | needs_human |
| `RATE_LIMITED` | too many requests | yes | retryable |
| `RUN_CAP` | run reached its model-call cap | no | terminal |
| `LLM_AUTH` | key rejected | no | terminal |
| `LLM_BUDGET` | key spend cap reached | no | terminal |
| `LLM_MODEL` | the gateway does not offer the configured model (404, 400 naming the model, or 401/403 saying the key cannot use that model, D-083) | no | terminal |
| `LLM_RATE_LIMIT` | gateway 429 after in-step retries | yes | retryable |
| `LLM_UNAVAILABLE` | gateway error, timeout | yes | retryable |
| `STEP_TIMEOUT` | 240 s internal limit | yes | retryable |
| `OUTPUT_INVALID` | output failed schema/post-checks after one repair | yes | retryable |
| `TOOL_CAP` | tool budget exceeded after the budget message | yes | retryable |
| `INTERRUPTED` / `CANCELLED` | reload / user cancel | yes | retryable |
| `INTERNAL` | bug; generic message | yes | retryable |
Tool-level errors (`BAD_ARGS`, `NOT_FOUND`, `OUT_OF_SCOPE`) are returned to the model as tool results and never fail a step. `LIVE_DISABLED`, `LLM_AUTH`, `LLM_BUDGET` and `LLM_MODEL` each show their own message (`specs/15` §8), so the cause is visible on screen.

## 7. Applying results to the overlay (run reducer, isomorphic)
| Workflow | On `run_completed` |
|---|---|
| extraction | Candidates from `assemble` + challenge verdicts: `uphold`/`flag` → `pending_review` (flag adds `challenger_flag`), `reject` → `cleared`, no verdict (challenge failed) → `pending_review` + `not_challenged`. Observations stored. Update proposals stored as `pending_review` (SHOULD). `processedSources[sourceId]` += runId. Audit: `candidate_created` / `candidate_cleared` per item, `run_completed`. |
| verification | New `VerificationRecord` with `decision: "pending"`; the manager's accept/override drives the lifecycle (`specs/04`). |
| clarification | New `Draft` linked to the candidate; `candidate.clarification.draftId` set. |
| risk_review | Risk notes attached to the run (shown on commitment detail, labelled AI-written); drafts stored. |
Runs that end `failed` or `cancelled` apply nothing except the run record (partial results are visible in the run view only). Runs with degraded steps complete normally and apply their results with the fallbacks above.

## 8. Agent runtime (`lib/agents/runtime.ts`, server-only)
- **Client:** `openai` SDK, `baseURL = LITELLM_BASE_URL`, `apiKey = LITELLM_API_KEY`, `timeout = 60 s`, `maxRetries = 0`; `temperature = 0` (dropped with a `note` if the gateway rejects it, and not sent again for that model while the server instance lives — Claude 5.5 models reject non-default sampling).
- **Model per agent (D-062):** each agent has a tier (`specs/10` §4): **strong** → `LITELLM_MODEL` (Claude Sonnet 5.5), **fast** → `LITELLM_MODEL_FAST` (Claude Haiku 5.5; falls back to `LITELLM_MODEL` when unset, e.g. a single local model). Health and run headers report the model mix as `strong + fast` (or one name when they are equal).
- **`max_tokens` per agent** (includes the models' built-in thinking, so it is set well above the answer size; cost is per token used, not per cap): supervisor 3000 · discovery 6000 · classification 8000 · contextInvestigator 4000 · ownership 4000 · deadline 4000 · challenger 8000 · verification 6000 · drafting 2500 · riskEscalation 4000.
- **Tool mode:** `AGENT_TOOL_MODE` = `native` | `json`; default `auto` = try native on the first call; if the gateway returns 400 mentioning tools/functions, switch to `json` for the rest of the step and emit a `note`. The chosen mode is recorded in `run_header`/health.
- **Loop:**
  ```
  messages = [system(preamble + agentPrompt + outputSchema + (json ? jsonProtocol : "")), user(renderInput(input))]
  # outputSchema = specs/14 §1.6 with the agent's output schema as compact JSON Schema (z.toJSONSchema), D-063
  for call in 1..stepCap:
    res = llm(messages, tools if native)                 → emit llm_call (tokens, cost if the gateway reports it)
    if res requests a tool:
      if toolCalls == toolCap: append budgetMessage; continue   (a further tool request ⇒ refused once with the
                                       last-chance reply, specs/14 §1.8; a second one ⇒ TOOL_CAP; D-065)
      if the same tool + args already ran in this step: reply with specs/14 §1.7 (earlier callId); not run, not counted
      run tool (≤ 12 KB result, truncated with a note) → emit tool_called / tool_result; append; toolCalls++
    else:
      parse JSON (strip code fences) → schema.safeParse; if it fails, validate each element of the top-level arrays on its own:
        invalid elements become itemErrors and are removed; if the rest now passes, continue, else outputErrors (D-064)
      → postCheck(output, ctx, toolLedger) → { outputErrors, itemErrors }
      no errors → emit output; return
      first time with errors → emit validation_failed; append repair message listing both kinds (≤ 600 chars); continue
      second time: outputErrors (schema failure, wrong overall shape) → step_failed OUTPUT_INVALID
                   itemErrors only → apply the agent's item fallback (specs/10: drop the item, set the field unresolved, or turn a
                   verdict into `flag`), emit one `dropped` event per item, emit output; return
  ```
  `stepCap = toolCap + 2` (`specs/10` §3).
- **Tool ledger:** every tool call and result is kept for the step so post-checks can require that IDs and dates came from tool results (`resolve_date` call IDs, `lookup_person` results, artifact versions).
- **Retries inside a step:** gateway 429/5xx/network → 2 retries after 1 s and 4 s; budget/auth errors terminal (`specs/10` §1.7).
- **Rendering inputs:** source text and artifact excerpts appear only inside `<data kind="…" id="…">…</data>` blocks, preceded by the untrusted-data line (`specs/14` §1).
- **Logging:** `console.error(code, stepId, correlationId)` only.

## 9. Recorded-run availability (what works without the access code)
| Subject | Recorded run bundled | Without code |
|---|---|---|
| T1 extraction | `rec-wf1-t1` | plays; results applied to the overlay |
| T2 extraction | `rec-wf1-t2` | pre-applied in the seed (its candidates are in the queue) |
| C-02, C-03 verification | `rec-wf2-c02`, `rec-wf2-c03` | plays; verdict pending the manager's decision |
| T3, T4, T5 extraction | — | needs the access code; otherwise the source page explains this and links the recorded T1 run |
| Verification of any other commitment | — | needs the access code; otherwise "Record an attestation" is offered |
| Clarification drafts | — | needs the access code; otherwise the manager writes the draft (blank draft) |
| Risk notes / reminder drafts (SHOULD) | `rec-wf4` if built | plays if bundled; otherwise needs the code |
