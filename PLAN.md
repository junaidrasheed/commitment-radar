# PLAN.md — Delivery plan

Status: **Baseline v2 (2026-11-25).** All times PKT. Phases end at checkpoints (CP). A phase is done only when its acceptance criteria are verified and the evidence is in `docs/COMPLIANCE.md`. Budget: 20–35 build hours (owner, A3); model budget $25 total, one-off (Q-5 update, D-062).

## 1. Delivery objective
A live, login-free competition MVP that shows the complete lifecycle:

**Meeting → plan → discovery → classification → context → owner/deadline → challenge → human review → tracking → verification → risk → management overview**, with measured accuracy and labelled recorded runs.

## 2. Delivery principles
- Working core first (R-15): one workflow end to end on the production URL before adding agents.
- Deterministic code for dates, state, risk, metrics and validation.
- Every agent contribution visible and testable.
- Nothing is sent; all data fictional and bundled.
- Spend the model budget deliberately (allocation in `ARCHITECTURE.md` §12).
- Build only MUST items until every MUST passes; SHOULD in the listed order; COULD only with owner approval.

## 3. Phase 0 — Specification and setup (now → Thu 26 Nov)
| Task | Deliverable | Acceptance |
|---|---|---|
| P0-1 | Spec baseline v2 (this set of documents) | Owner approves (CP-0) |
| P0-2 | Personal GitHub + Vercel Hobby ready; empty public repo | Logged in; repo created |
| P0-3 | Dataset authored from `docs/DATASET.md` (transcripts, directory, artifacts, answer key) | Owner review; names checked for real-company clashes |
| P0-4 | Phase 6 technical decisions (done: D-045…D-049) and implementation specs 11–18 | Recorded; owner go-ahead = CP-1 |
| P0-5 | Prompt text per agent per `specs/14` (contracts in `specs/10`) | Each names its tools, schema and caps |
Q-1 allows code before kickoff; implementation starts only on the owner's explicit go-ahead (given 2026-11-26, CP-1).

**Status 2026-11-26:** P0-3 data generated (`npm run data`; owner review and the name-clash web search still open). P1-1 scaffold and scripts done locally (git repo, no remote or deploy yet). P1-3 agent runtime (both tool modes, caps, validation) and all ten agents with post-checks, tested with a scripted model. P1-4 engines done. Step API (`/api/step`, `/api/access`, `/api/health`), run driver and overlay reducer done. UI (`specs/15`) built and checked in the browser (all screens, lifecycle actions, clock, replay controls, 768 px). Not yet: keyboard shortcuts (COULD), recorded runs and accuracy numbers (need the key). WF-4 (SHOULD) not built. Next: eval/recording tooling (`specs/16`); live model calls wait for the key (Fri 27 Nov).

## 4. Phase 1 — Walking skeleton (Fri 27 Nov) → CP-2
| Task | Deliverable | Acceptance |
|---|---|---|
| P1-1 | App scaffold, scripts (typecheck, lint, test, build, secrets scan, prompt-leak scan), deploy from main | Build passes; production URL live |
| P1-2 | Server-only LiteLLM client; env vars; probe models and tool-calling (Q-2) | One live call on production; tool mode recorded in DECISIONS |
| P1-3 | Agent runtime (both tool modes), event stream, caps, validation | Fake-LLM unit tests pass |
| P1-4 | Bundled data loader, segments, quote verifier, date normaliser, directory matcher | Unit tests pass (offsets, dates, ambiguity) |
| P1-5 | WF-1 minimal: Discovery → Classification → review queue list (unstyled), activity feed | Works on production in incognito |
| P1-6 | Access code + cookie; live gate | **CP-2:** owner confirms on production |

## 5. Phase 2 — All MUST features (Sat 28 Nov) → CP-3
| Task | Deliverable | Acceptance |
|---|---|---|
| P2-1 | Supervisor plan + validator; Context Investigator; Ownership; Deadline | Plans shown; unresolved stays unresolved |
| P2-2 | Challenger (single pass); Cleared list | Every candidate has a verdict |
| P2-3 | Review actions, candidate and commitment lifecycle engine, browser overlay, audit timeline, reset | Transition tests pass; reload keeps state |
| P2-4 | Verification agent + mock artifact tools; accept/override; attestation | C-02 → verified, C-03 → conflicting |
| P2-5 | Risk engine + demo clock; overview metrics and headline; commitments list/detail | Metric counts equal list filters |
| P2-6 | Clarification drafts (Communication Drafting) | Draft created, never sendable |
| P2-7 | Eval script + matcher on T1–T5; first numbers | Report recorded; gap analysis if below target |
| P2-8 | **CP-3:** all MUST features meet acceptance | Owner sign-off |

## 6. Phase 3 — Recording, accuracy, hardening (Sun 29 Nov morning)
| Task | Deliverable | Acceptance |
|---|---|---|
| P3-1 | Recorded runs from the production build (WF-1 on T1 and T2, WF-2 on C-02 and C-03); regenerate seed | Replay works with the key unset |
| P3-2 | Accuracy panel from the latest eval report (`specs/16` §5) | Same numbers as the eval report |
| P3-3 | Judge guide, labels, empty/error states, 768 px layout, keyboard pass | Checklist done |
| P3-4 | Browser checklist (`specs/17` §3) on recorded mode at 1280 and 768 px (automated e2e dropped, D-059) | All scenarios pass |
| P3-5 | README with agent diagram and "judge in 60 seconds" | Owner review |
| P3-6 | SHOULD items if time remains, in order: FR-19 duplicates → FR-10 reminder drafts → FR-20 risk notes → FR-18 follow-up updates | Each meets its acceptance; no MUST regressions |

## 7. Phase 4 — Release gate and submit (Sun 29 Nov, finish by 17:00, ≥ 6 h before the deadline)
| Task | Acceptance |
|---|---|
| P4-1 | Re-check the live rules site; update snapshot and compliance |
| P4-2 | Secrets scan, GitHub `sk-` search, history check |
| P4-3 | Incognito end-to-end on the short production domain at 1280 and 768 px, incl. a live run with the code |
| P4-4 | Freeze: after the gate, only fixes for gate failures |
| P4-5 | Summary ≤ 600 chars from real numbers, with the access code |
| P4-6 | Submit; capture confirmation |
| P4-7 | Weekly health checks until results (6, 13, 20 Dec): recorded runs, live run, spend |

## 8. MUST / SHOULD / COULD
- **MUST:** FR-01–FR-09, FR-10 (clarification drafts), FR-11–FR-17.
- **SHOULD (in order):** FR-19 duplicate detection, FR-10 reminder/escalation drafts, FR-20 risk impact notes, FR-18 follow-up updates.
- **COULD (owner approval):** run-log download polish, extra sample transcripts, keyboard shortcuts for review.
- **Later:** FR-21 and every "Later" section in the specs.

## 9. Test strategy
Unit (no network): date normaliser; quote verifier; directory matcher; candidate rule; lifecycle transitions; risk rules and clock boundaries; metrics reconciliation; plan validator; post-checks per agent; tool isolation (no answer-key access); access-code checks; caps.
Integration: step endpoint (validation, auth, caps, timeout, events); WF-1/WF-2 with a fake LLM; replay equals live reducer.
Browser checklist (recorded mode, no LLM; manual, D-059): judge path; review a candidate; verify C-02 and C-03; advance the clock; accuracy panel; reset; live gate without code; failure state; keyboard; no horizontal scroll at 768 px.
Live eval (spends budget, capped): WF-1 on T1–T5.
Adversarial: injection in T4; fake names and dates; withdrawn commitments; conditional/trigger language; ambiguous names; malformed output; timeout; repeated processing.

## 10. Demo script (≤ 5 minutes)
1. Overview: headline and at-risk client promises; "all data fictional; demo date 25 Nov".
2. Watch the agents process T1 (recorded): plan, discovery, classification, context, owner/deadline, Challenger.
3. Review queue: conditional promise, unresolved owner reason, Challenger flag; confirm Omar's API plan.
4. Commitment detail: evidence and provenance.
5. Verify C-02 (verified) and C-03 (conflicting → disputed) with cited artifacts.
6. Advance the clock 3 days: due-soon items turn overdue; risk reasons.
7. Accuracy panel: honest numbers, traps, injection handled.
8. (Optional) Live run on T4 with the access code.

## 11. Risks and mitigations
| Risk | Mitigation |
|---|---|
| Budget runs out | Caps; recorded runs; eval runs limited; spend tracked; live behind code |
| Model lacks tool calling | JSON action protocol from day one |
| 10 LLM roles too much for 20–35 h | SHOULD agents (Risk & Escalation, reminder drafting) last; MUST path first; shared runtime |
| Accuracy below target | Answer-key eval Saturday; Challenger; report true numbers with gap analysis |
| Demo decays over weeks | Demo clock; bundled data; weekly checks |
| Agent demo feels like chained prompts | Visible plan, tool calls, Challenger rejections, verification with artifacts |
| Scope creep Sunday | Freeze at P4-4 |

## 12. Metrics to evaluate after a pilot (later)
Candidate precision on real data, owner/deadline accuracy, review time per source, share of commitments with evidence and resolved owners/deadlines, on-time fulfilment rate (clear denominator), verification coverage, false escalation rate, workflow failure rate, cost and latency per source. No improvement claims without baseline and post-pilot measurements.
