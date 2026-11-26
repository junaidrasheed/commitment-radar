# SPEC-17 — Testing

Status: **Implementation spec v1 (2026-11-25).** Tools: Vitest (unit/integration, no network), tsx scripts (eval, checks) (D-049), and a manual browser checklist (§3; automated e2e dropped, D-059). Gates: `AGENTS.md` §12 and `docs/COMPLIANCE.md`. Fixtures come from `docs/DATASET.md`.

## 1. Unit tests (`npm run test`)
| Suite | Required cases |
|---|---|
| `engines/text` | `norm` quote/dash/space cases; `tokens` stop-words |
| `engines/quotes` | the 7 cases in `specs/13` §2; offsets reproduce the canonical text for every segment in the dataset |
| `engines/dates` | every row of the `specs/13` §3 fixture table; boundaries (month/year end, same-weekday rule, invalid day-of-month); `deadlineEnd` for each precision/daypart |
| `engines/directory` | "Ali" → P-05 and P-09 tied; "Ali R." → P-05; "Elena" → P-11; "QA" → none; "Mr Omar Siddiqui" → P-03 |
| `engines/candidateRule` | every speech act × acceptance status row |
| `engines/plan` | unknown checks dropped; OWNER/DEADLINE forced; FOLLOWUP_UPDATES dropped for non-follow-up sources; default plan on invalid |
| `engines/assemble` | IDs; evidence merge; review reasons for unresolved/ambiguous owner and deadline, acceptance not evidenced, conditional, trigger; certainty mapping; missing ownership item → `resolution_failed` |
| `engines/dedupe` | T3-004 "set up the UAT environment" vs C-06 → pair; T1-002 vs C-01 → no pair; threshold boundary |
| `engines/lifecycle` | every allowed transition in `specs/04` and 10 disallowed ones; confirm requires criteria; reasons required; reschedule count; verification decision mapping for each verdict; attestation |
| `engines/risk` | each rule at its boundary using C-01…C-10 and the demo clock: C-04 overdue at offset 0; C-05 due soon at offset 0 and overdue at +2; C-07 blocked at 0 and overdue at +1; C-02 done without proof (reported 20 Nov) at 0; C-06 no owner; C-08 owed by client not overdue until +6 |
| `engines/metrics` | each metric's value at offsets 0 and +3 equals the filtered list length; at offset 0 the headline reads "6 client promises are at risk; 2 were reported done without proof.", Overdue = 1, Verified this week = 1 (C-01); zero-case sentences |
| `engines/evalMatch` | the key itself as output → 100%/100%; drop one candidate → recall 14/15 with it missed; owner wrong → owner accuracy drops; ambiguous key with an owner picked → wrong; trap failure detection for each `failsIf`; neutral T5 candidates excluded |
| `engines/determinism` | 20 repeated runs and shuffled inputs give deep-equal outputs for assemble, risk, metrics, evalMatch |
| `schemas` | every schema accepts a valid fixture and rejects unknown keys, bad ID patterns, `precision: "none"` with a date, alternatives with a date |
| `tools/*` | one test per tool: happy path, `BAD_ARGS`, `NOT_FOUND`, truncation at 12 KB; `search_sources` excludes later sources; artifact tools hide events after `clockNow` |
| `tools/isolation` | static scan: nothing under `lib/tools` or `lib/agents` imports answer keys, `data/recorded`, or `lib/engines/evalMatch`; no tool result contains `-K0`/`-T` key IDs |
| `agents/runtime` | fake LLM drives native and JSON modes; tool loop; cap message then `TOOL_CAP`; one repair then `OUTPUT_INVALID`; untrusted-data wrapping present; `max_tokens` per agent; auto mode switches to JSON on a tools 400 |
| `agents/postChecks` | Discovery bad quote → dropped with `dropped` event; Classification `isCandidate` corrected; Ownership person not from a tool → rejected; tie → null + ambiguous; Deadline date without a `resolve_date` call → rejected; Challenger missing verdict → `flag` "no review returned"; reject without evidence → retry then flag; Verification artifact not in ledger → rejected; Drafting external recipient → rejected |
| `state/reducer` | applying events builds the same `RunState` as replay; extraction completion applies candidates/observations/clears per §7 of `specs/12`; double application guarded |
| `state/overlay` | effective state merge; seed-version mismatch clears with notice; storage unavailable → in-memory fallback |
| `server/access` | right code → cookie attributes; wrong → 401; 6th failure → 429; expired/tampered cookie rejected; constant-time compare; day rollover resets runs; 4th run in a day → `RUN_LIMIT` |
| `api/step` | 503 `LIVE_DISABLED`; 401; 413; 400 on bad body and free-text source fields; `NOT_FOUND` on unknown IDs; `RUN_CAP`; NDJSON framing (one `step_started`, one terminal event, `output` just before `step_completed`); 240 s abort → `STEP_TIMEOUT` (fake timers) |
| `security/injection` | WF-1 on T4 with a fake LLM that "obeys" the injected line (assigns P-11, outputs extra candidates) → post-checks and the candidate rule keep the trap from failing where code can enforce it, and the observation carries `injection: true` |

## 2. Check scripts
- `check:secrets` — fails on: `sk-` followed by ≥ 10 chars; literal values of `LITELLM_API_KEY`, `ACCESS_CODE`, `ACCESS_COOKIE_SECRET` from the local env; any `NEXT_PUBLIC_` variable other than `NEXT_PUBLIC_COMMIT_SHA`; `apiKey:` with a string literal. Scans git-tracked files and `.next/static/**` after a build.
- `check:prompts` — fails if `lib/agents/**` contains any person/client/project/firm name or alias from `docs/DATASET.md`, any string matching the ID patterns in `specs/11` §1 except the `SpanId` format, or any 6-word sequence (case-insensitive) from the transcripts.
- `check:data` — data files match `docs/DATASET.md` (regenerated and diffed), checksums correct, segment offsets valid, every seed commitment's evidence verifies.

## 3. Browser checklist (manual; no automated e2e, D-059)
Walked in a real browser (dev server while building, the production URL before release), at 1280×800 and 768×1024, with live env vars unset unless stated. Every change to a user journey is checked in the browser for the scenarios it touches; the release gate needs all of them on the production domain.
| ID | Scenario |
|---|---|
| E1 | First visit: headline visible; "Watch the agents…" plays `rec-wf1-t1`; Skip to end; "Open the review queue (n new)" |
| E2 | Review: a T1 candidate card shows quote, owner, deadline, Challenger verdict without expanding; Confirm → appears in Commitments as Open; reload keeps it |
| E3 | Reject with reason; Needs clarification with live off → manual draft editor shown, labelled never sent |
| E4 | Verify C-02 (recorded) → Verified verdict with A-02 cited → Accept → state Verified; Verify C-03 → Conflicting → Accept → Disputed |
| E5 | Clock +3: Overdue metric increases; C-05 and C-07 show overdue reasons; clicking the metric lists exactly that many rows |
| E6 | Accuracy page numbers equal `data/recorded/accuracy.json` |
| E7 | Reset demo → seed state and demo date restored |
| E8 | Live gate: with live env unset, live buttons are disabled with "Live runs are unavailable…" and submitting a code returns `LIVE_DISABLED` with the same message; with health mocked `liveEnabled: true` and the access route mocked 401, a wrong code shows the `NO_ACCESS` message |
| E9 | Failure states: a fixture recording with a failed blocking step (Discovery) → lane Failed, message, Retry visible, later lanes Waiting; a fixture with a degraded Challenger → lane "Continued without", candidates show "not challenged" |
| E10 | Keyboard: Tab reaches every control on Overview, Review and Commitment detail (drawer); sidebar collapse/expand works by keyboard; dialogs and the drawer trap focus, close on Esc and return focus |
| E11 | Reduced motion: replay opens at the end |
| E12 | No horizontal scroll at both viewports on every route |
| E13 | Accuracy page: the T4 row shows the injection as handled and lists the trap outcomes |

Live smoke (manual): one live WF-1 run on T1 on the deployed URL with the access code.

## 4. Live eval
`npm run eval` per `specs/16` §3: Friday smoke on T1 only; Saturday full run after prompt changes (budget permitting); Sunday final run on the release commit. Gap analysis in `eval/NOTES.md` when below targets; never tune prompts with dataset-specific content.

## 5. Manual release checks
Incognito E1–E13 on the production domain at laptop and tablet width; one live run with the code; repo opened in incognito (public, README renders, GitHub search for `sk-` empty); VoiceOver quick pass (headline, nav, review card, run status).
