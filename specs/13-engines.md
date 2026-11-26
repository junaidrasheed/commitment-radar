# SPEC-13 — Deterministic engines

Status: **Implementation spec v1 (2026-11-25).** Pure functions in `lib/engines/` (isomorphic unless marked server-only). No engine reads the system clock (`now` is always an argument), the network or the filesystem. Same input → same output (tested by repeated runs and shuffled inputs).

## 1. Text normalisation (`text.ts`)
`norm(s)`: Unicode NFC; curly quotes `‘ ’ “ ”` → `' "`; en/em dash → `-`; non-breaking space → space; collapse runs of whitespace to one space; trim. Case is preserved.
`tokens(s)`: lowercase `norm(s)`, split on non-letters/digits, drop stop-words (fixed list of ~60 English function words incl. "i", "we", "will", "the", "to", "by", "a", "an", "and", "of", "for", "on", "it", "that", "this", "please"), drop tokens < 2 chars.

## 2. Quote verifier (`quotes.ts`)
`locateQuote(segment, quote) → { ok: true, startOffset, endOffset } | { ok: false, reason }`
- Reject if `norm(quote)` < 8 characters, contains `...` or `…`, or spans more than one segment.
- Search `norm(quote)` inside `norm(segment.text)`; map the match back to raw offsets in the canonical source text (`segment.startOffset + rawIndex`). Multiple matches → first.
- Not found → `{ ok: false, reason: "QUOTE_NOT_FOUND" }`.
- `buildEvidence(segment, quote, kind)` returns an `Evidence` with offsets from `locateQuote`. Agents never supply offsets.
- Test cases: verbatim pass; curly quotes and double spaces pass; ellipsis fails; one changed word fails; < 8 chars fails; quote from another segment fails; unknown segment fails.

## 3. Date normaliser (`dates.ts`, Luxon)
`resolveDate(phrase, sourceStart: IsoDateTime, tz) → ResolvedDate`
`ResolvedDate = { date: IsoDate | null, time: TimeOfDay | null, precision: Precision, daypart: Daypart | null, basis: DeadlineBasis | null, alternatives: IsoDate[], ambiguity: Text200 | null }`

Let `D` = the source's local date and weekday in `tz`. The phrase is `norm`-lowercased; leading "by", "on", "before", "until", "no later than" and trailing punctuation are stripped. Rules are tried in order; first match wins.

| # | Pattern | Result |
|---|---|---|
| 1 | explicit date: `27 November`, `November 27`, `27/11`, `2026-11-27`, `the 27th of November` (+ optional time) | that date (year: the first occurrence ≥ `D`); precision `date` (or `datetime` with time); basis `explicit` |
| 2 | `today` / `tonight` / `end of day` / `eod` / `end of today` / `close of business` / `cob` | `D`; `end of day`/`eod`/`cob` → precision `daypart`, daypart `end_of_day`; `tonight` → daypart `evening`; `today` → precision `date`; basis `relative` |
| 3 | `tomorrow` (+ optional daypart: `morning`, `afternoon`, `evening`, `end of day`) | `D + 1`; precision `daypart` if a daypart is present, else `date`; basis `relative` |
| 4 | `next <weekday>` | **ambiguous**: alternatives = [next occurrence of weekday strictly after `D`, that date + 7]; ambiguity "‘next <weekday>’ could mean either date"; date null; precision `none` |
| 5 | `<weekday> the <n>(st|nd|rd|th)` | the first date after `D` within 42 days whose weekday and day-of-month both match; precision `date`; basis `explicit`; if none → unresolved "weekday and date don't match" (precision `none`) |
| 6 | `<weekday>` (+ optional daypart) | next occurrence strictly after `D` (same weekday ⇒ `D + 7`); precision `daypart` if a daypart is present, else `date`; basis `relative` |
| 7 | `the <n>(st|nd|rd|th)` / `the <n>` (day of month) | day `n` of `D`'s month if `n ≥ D.day`, else of the next month; precision `date`; basis `relative`; invalid day → unresolved (precision `none`) |
| 8 | `this week` / `end of the week` / `end of week` | Friday of `D`'s ISO week (if `D` is Sat/Sun → next Friday); precision `date`; basis `relative` |
| 9 | `next week` | Monday of the next ISO week as `date`; precision `week`; basis `relative` |
| 10 | explicit time with a resolved day (`at 3pm`, `by 15:00`) | adds `time`; precision `datetime` |
| 11 | `next month`, `soon`, `asap`, `at some point`, `later`, `in a while`, anything else | unresolved (precision `none`); ambiguity "phrase too vague to give a date" / "unsupported phrase" |

Dayparts recognised as suffixes: `morning`, `afternoon`, `evening`, `end of day`/`eod`. Weekday names may be abbreviated (`thu`, `thurs`).

**Deadline end** (`deadlineEnd(deadline) → IsoDateTime | null`), in the deadline's timezone: `datetime` → that time; `daypart` morning 12:00, afternoon 17:00, evening 21:00, end_of_day 23:59; `date` → 23:59; `week` → Friday of that week 23:59; `none` → null.

**Expected outputs on the dataset** (unit-test fixtures; source dates from `docs/DATASET.md`):
| Phrase | Source start | Result |
|---|---|---|
| "Thursday afternoon" | Tue 2026-11-24 | 2026-11-26, daypart afternoon |
| "Friday" | Tue 2026-11-24 | 2026-11-27, date |
| "Wednesday" | Tue 2026-11-24 | 2026-11-25, date |
| "tomorrow morning" | Tue 2026-11-24 | 2026-11-25, daypart morning |
| "Monday" | Mon 2026-11-23 | 2026-11-30, date |
| "Thursday" | Mon 2026-11-23 | 2026-11-26, date |
| "next Friday" | Fri 2026-11-20 | ambiguous [2026-11-27, 2026-12-04] |
| "the 27th" | Fri 2026-11-20 | 2026-11-27, date |
| "the 20th" | Fri 2026-11-20 | 2026-11-20, date |
| "Thursday the 3rd" | Tue 2026-11-24 | 2026-12-03, date |
| "Tuesday" | Tue 2026-11-24 | 2026-12-01, date |
| "end of day" | Tue 2026-11-24 | 2026-11-24, daypart end_of_day |
| "Monday" | Wed 2026-11-25 | 2026-11-30, date |
| "next week" | Wed 2026-11-25 | 2026-11-30, week |
| "next month" | Tue 2026-11-24 | unresolved (too vague) |
Every unresolved or ambiguous result has `date: null`, `precision: "none"`, `basis: null`. Plus: month and year boundaries (31 Dec → "tomorrow"), invalid day ("the 31st" in November → next valid month rule: unresolved), abbreviations.

## 4. Directory matcher (`directory.ts`)
`lookupPerson(name, directory) → { personId, name, title, organisation, teamIds, projectIds, score, matchBasis }[]` sorted by score desc, then ID.
- Normalise: `tokens`-style lowercasing without stop-word removal; strip titles (`mr`, `ms`, `dr`).
- Scores: full name exact 1.0 · alias exact 0.9 · first name exact 0.7 · last name exact 0.6 · initial + last name (`"a. raza"`) 0.8. Below 0.6 → not returned. **No project or meeting boosts** (being on a project does not make someone the intended person).
- **Ambiguity rule (enforced in the Ownership post-check):** if the two highest scores are equal, the name is ambiguous: an owner choosing one of them is replaced by `null` with `ambiguousBetween` = all tied IDs and review reason `owner_ambiguous`.
- Role/team words ("QA", "the dev team", "someone") never match people; `get_project_team` may map a team name to a `TeamId` only if a team with that exact name exists.

## 5. Candidate rule (`candidateRule.ts`)
`isCandidate(speechAct, acceptance, offerAccepted)`:
- `promise`, `accepted_request` → true.
- `assigned_request` → true (with `acceptance.status = not_evidenced` ⇒ review reason `acceptance_not_evidenced`).
- `offer` → true only if `acceptance.status ∈ {explicit, implied}`; otherwise observation.
- `intention`, `discussion`, `declined`, `unclear` → false.
The Classification post-check overrides the model's `isCandidate` with this value and records a `corrections` entry.

## 6. Plan validator (`plan.ts`)
- Drop unknown `checks` values and `contextQuestions` whose `segmentId` is not in the source; truncate to limits.
- Force `OWNER` and `DEADLINE`; drop `FOLLOWUP_UPDATES` if the source has no `isFollowUpOf` or the SHOULD feature flag is off.
- If the output fails schema validation after the repair retry, or the supervisor step fails: default plan `{ checks: [OWNER, DEADLINE, DUPLICATES], contextQuestions: [], participantsToResolve: [], notes: "Default plan used", reason: "…" }`, `defaulted: true`.

## 7. Candidate assembly (`assemble.ts`, client step)
Inputs: `ClassificationResult`, `ContextResult | null`, `OwnershipResult`, `DeadlineResult`, project commitments, `runId`, `now`.
For each span with `isCandidate = true`, in span order:
1. `id = "CD-" + runKey + "-" + index (2 digits)`, where `runKey` is the 8-hex suffix of the live run ID (for a recorded run, of the live run it was recorded from: `run_header.liveRunId`, `specs/16` §4).
2. `evidence` = [statement evidence (span), acceptance/condition/trigger evidence, owner evidence, deadline evidence] (deduplicated).
3. `ownerProposal`, `counterpartyPersonId`, `owedBy` from the ownership item (missing item → unresolved, reason `resolution_failed`).
4. `deadlineProposal` from the deadline item (missing → precision `none`, reason `resolution_failed`); `isMeetingDateNotDeadline` ⇒ deadline cleared and noted.
5. `reviewReasons`: `owner_unresolved` / `owner_ambiguous`; `deadline_unresolved` / `deadline_ambiguous`; `acceptance_not_evidenced`; `conditional` if condition; `has_trigger` if trigger; `context_not_investigated` if the plan asked for context and the context step failed or was degraded (`specs/12` §1a).
6. `fieldCertainty`: speechAct = classification certainty; owner = ownership certainty (low if unresolved); deadline = high for `explicit`, medium for `relative`, low if unresolved; criteria = medium.
7. **Duplicate pre-filter** (§8) → `possibleDuplicates`; if non-empty add `possible_duplicate`.
8. `status = pending_review` (final status set after the challenge, `specs/12` §7); `challenge = null` until then.
Observations: every span with `isCandidate = false` → `Observation` with `id = "OB-" + runKey + "-" + index` (2 digits, in span order) and `note` = the classification reason. `injection: true` when Discovery's `injectionSuspected` is true **and** the observation's span ID (`SP-nnn`, whole token) appears in the Discovery or Classification `notes` (both prompts ask for it, `specs/14` §2.2–2.3; D-055).

## 8. Duplicate pre-filter (`dedupe.ts`)
A candidate and an existing commitment (or another candidate in the same run) are a possible duplicate when **all** hold: same project; owners equal or either unresolved; deadlines within 7 days of each other or either unresolved; Jaccard(tokens(title + " " + action-or-description)) ≥ 0.5 (candidates use `action`, commitments `description`). Computed only when the validated plan includes `DUPLICATES`. Candidate↔commitment pairs go to `Candidate.possibleDuplicates`; candidate↔candidate pairs are returned by `assemble` as `candidatePairs` and passed to the Challenger (D-057). Nothing merges automatically. (Without the SHOULD feature FR-19 the pairs are still computed when `DUPLICATES` is planned and passed to the Challenger, which checks duplicates in MUST scope.)

## 9. Lifecycle (`lifecycle.ts`)
- `transitionCandidate(candidate, action, payload, now) → Result<{ candidate, commitment?, audit[] }>` for `confirm`, `edit_and_confirm`, `reject`, `request_clarification`, `answer_clarification`, `mark_duplicate`, `restore`. Confirm requires ≥ 1 completion criterion and creates `Commitment { id: "CM-" + candidate.id.slice(3), state: "open", … }`; reject and mark_duplicate require a reason/target.
- `transitionCommitment(commitment, to, payload, now)` implements exactly the table in `specs/04`; disallowed transitions return `INVALID_TRANSITION` with the allowed list. Owner/deadline edits require a reason; a deadline change increments `rescheduleCount`.
- `decideVerification(record, commitment, decision, payload, now)`: accept → state per verdict (`verified` → verified; `conflicting` → disputed (stays disputed if already disputed); `not_verified` → in_progress with reason "Verification found no completion evidence"; `needs_human_review` → state unchanged, flag); override → requires a reason and an `overrideVerdict`, then the same mapping; attestation → `verified` with method `manager_attestation`.
- Every function returns the audit events it implies.

## 10. Risk rules (`risk.ts`)
`evaluateRisk(commitment, verifications, now) → RiskResult`. Rules and severities exactly as `specs/05` (overdue high; done_without_proof high; no_owner medium; blocked medium; due_soon medium; condition_at_risk medium; rescheduled low). Definitions:
- `end = deadlineEnd(deadline)`; `closed = state ∈ {done_reported, verified, cancelled}`.
- overdue: `end ≠ null && now > end && !closed`.
- due_soon: `end ≠ null && now ≤ end && end − now ≤ 48 h && !closed`.
- done_without_proof: `(state = done_reported && now − doneReport.at > 24 h) || state = disputed`.
- no_owner: `owner.personId = null && owner.teamId = null && state ∉ {verified, cancelled}`.
- blocked: `state = blocked`.
- condition_at_risk: `condition.date ≠ null && now > condition.date 23:59 && no resolution recorded && !closed`.
- rescheduled: `rescheduleCount ≥ 2`.
- `level` = max severity, null if no flags. Reason strings are fixed templates, e.g. "Due Thu 26 Nov, 17:00 — 2 days overdue".

## 11. Metrics (`metrics.ts`)
`computeMetrics(effectiveState, now) → { metric: { value, recordIds[] } }` using `specs/07` definitions:
- open: state ∈ {open, in_progress, blocked, disputed}.
- dueSoon: open ∧ due_soon flag.
- overdue: overdue flag.
- doneWithoutProof: commitments with the `done_without_proof` risk flag (done reported more than 24 h ago and not verified, or disputed) — one definition for the flag, the metric and the headline.
- awaitingReview: candidates with status `pending_review` (needs-clarification candidates are counted separately as `needsClarification`).
- verifiedThisWeek: commitments whose latest transition to `verified` (audit event or seed verification record `decidedAt`) is within (now − 7 days, now].
- needsClarification: candidates with status `needs_clarification`.
- owedByClients: open ∧ owedBy = client.
- headline: template from atRisk = commitments with risk level ≥ medium and owedBy = firm (every project in the workspace is a client project, so these are the firm's client promises), plus the doneWithoutProof count: "{n} client {promise is|promises are} at risk; {m} {was|were} reported done without proof." Zero cases: n = 0 → "No client promises are at risk"; m = 0 → "; every reported completion is verified."
`recordIds` drive the drill-down; a test asserts each metric equals the length of the filtered list.

## 12. Budget guard (D-055)
- `lib/engines/budget.ts` (**isomorphic**, no env access): workflow caps extraction 45, verification 10, clarification 5, risk_review 35 (D-051); step caps from `specs/10` (`stepCap = toolCap + 2`); `allowedCalls(stepCap, runCap, runLlmCallsSoFar, otherStepsNotCompleted)` as in `specs/12` §4 (2 calls reserved per remaining step); cookie run limit 3/day. Used by the browser runner and the server.
- `lib/server/budget.ts` (**server-only**): the effective run cap (`min(workflow cap, MAX_LLM_CALLS_PER_RUN)` when set) and the server-side checks of `specs/12` §4 (`RUN_CAP` when `runLlmCallsSoFar ≥ runCap`; step limit `min(stepCap, allowedCalls)`).

## 13. Effective state (`effective.ts`)
`effective(seed, overlay) → { candidates, commitments, observations, verifications, drafts, updates }` = seed records overridden by overlay records with the same ID plus overlay-only records; a seed-version mismatch discards the overlay with a notice (`specs/15`).
