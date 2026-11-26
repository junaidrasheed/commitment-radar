# Compliance matrix and release gate

Every official rule (R-), platform limit (L-) and judging criterion (J-) from `RULES_SNAPSHOT.md`, traced to the requirement that satisfies it, the plan task that builds it, and the **evidence** that proves it. A row is ✅ only when its Evidence cell points to a test result, command output, screenshot or checked URL. Code existing is not evidence.

Status: ⬜ not started · 🟨 in progress · ✅ verified · ⚠️ risk/blocked

## 1. Rules
| ID | Rule | Requirement | Plan task | Verification method | Evidence | Status |
|---|---|---|---|---|---|---|
| R-01 | Individual work; own repo and Vercel | — | P0-2 | Repo and Vercel project under the owner's personal accounts; only the owner commits | | ⬜ |
| R-02 | Registered with SSI email | — | — | Owner confirmation (2026-11-25) | Owner confirmed in chat 2026-11-25 | ✅ |
| R-03 | Built in the weekend | Q-1 answered "yes" | CP-1 | Organizer answer recorded in RULES_SNAPSHOT | Q-1 recorded 2026-11-25 | 🟨 |
| R-04 | Submit before 29 Nov 23:59 PKT | SPECS §9 | P4-6 | Portal confirmation, timestamped | | ⬜ |
| R-10 | Agents plan, call tools, act on results | FR-02, FR-12, `specs/10` | P1-4, P2-1…P2-4 | Live extraction run shows the Supervisor plan and ≥ 1 tool call by every specialist that has tools; unit test proves tool results feed the next model call | | ⬜ |
| R-11 | Multi-agent, distinct roles, handoffs | ARCHITECTURE §5–§6 | P2-1…P2-4 | Run log shows distinct agents and handoff events across the extraction and verification workflows | | ⬜ |
| R-12 | Made-up data only | D-005 (as amended by D-017), D-017, `docs/DATASET.md` | P0-3 | All data from `docs/DATASET.md`; review of bundled data for real names/emails; names checked against real companies; "fictional" label visible in UI; no paste/upload path exists | | ⬜ |
| R-13 | Live public Vercel URL | SPECS §9 | P1-6, P4-3 | Incognito run of the primary journeys on the production URL | | ⬜ |
| R-14 | Next.js or FastAPI/Flask | D-031 | P1-1 | Manifest inspection | | ⬜ |
| R-15 | Working core first; show agent steps | FR-12, PLAN order | P1-5 | CP-2 met before any SHOULD work; activity timeline visible | | ⬜ |
| R-20 | Key only in env vars | `specs/09` §3 | P1-2, P4-2 | Secrets scan output; GitHub search for `sk-` returns nothing; history scan | | ⬜ |
| R-21 | LLM calls only from server code | `specs/09` §3 | P1-2 | Server-only module boundary enforced by the build; no client-exposed key variable; client bundle scan | | ⬜ |
| R-22 | Accept Edits mode; no unattended agents | AGENTS §0a | all | Owner attestation in DECISIONS | | ⬜ |
| R-23 | Don't share keys; report leaks | AGENTS §0a | — | Owner attestation | | ⬜ |
| R-24 | Use provided tools | D-031 | P1-2 | Model calls go only to the LiteLLM base URL; Vercel plan = Hobby | | ⬜ |
| R-30 | Repo URL, live URL, ≤ 600-char summary | SPECS §9 | P4-5, P4-6 | Character count; both URLs open in incognito | | ⬜ |
| R-31 | Short production domain | SPECS §9 | P4-3 | URL has no deployment hash; no Vercel login wall | | ⬜ |
| R-32 | Repo public, no keys | SPECS §9 | P4-2 | Incognito open of repo; `sk-` search | | ⬜ |
| R-33 | Incognito end-to-end check; Ready | SPECS §9 | P4-3 | Checklist with timestamps | | ⬜ |
| R-34 | Stays live until results | D-016, D-024 | P4-7 | Weekly check (Dec 6, 13, 20): recorded runs play; live run works or fails gracefully; demo clock still yields the intended states | | ⬜ |

## 2. Platform limits
| ID | Limit | Design response | Verification | Evidence | Status |
|---|---|---|---|---|---|
| L-1 | 5 min per request | One agent step per request; internal abort well below the limit | Log max step duration over 3 live runs | | ⬜ |
| L-2 | No server state | Bundled data files; visitor state in browser storage (D-013, D-014) | Reload mid-run → completed steps kept, interrupted step retryable | | ⬜ |
| L-3 | 4.5 MB payloads | Bundled data loaded server-side; requests carry step inputs only | Max request size logged in eval | | ⬜ |
| L-4 | Budget / rate limits | Per-step and per-run call caps; recorded runs for normal viewing; budget allocation (D-037) | Eval reports calls and estimated cost per run; spend tracked against the allocation | | ⬜ |
| L-5 | Tool calling may be unsupported | Agent runtime supports native tool calls and a JSON action fallback (D-036) | Unit tests for both modes; live run in the mode the model supports | | ⬜ |
| L-6 | Public URL spends budget | Access code for live runs (D-016) | Live run without code is blocked gracefully | | ⬜ |

## 3. Judging criteria
Only what the site says each criterion looks for; no assumed weighting.

| ID | Site's wording | How Commitment Radar answers it | Requirements | Verification | Evidence | Status |
|---|---|---|---|---|---|---|
| J-1 | Works end to end; orchestration; "planning, using tools, checking each other's results" | Bounded Supervisor plan; specialists with tools; Challenger checks every candidate; Verification agent checks completion claims against artifacts; all visible in the activity timeline | FR-01…FR-09, FR-12, FR-16, FR-17 | Source → candidates → review → commitment → done → verification → overview, with no manual fixes, 3 runs in a row; browser checklist on recorded runs (`specs/17` §3) | | ⬜ |
| J-2 | "Is the idea fresh and specific?" | Promise assurance for client delivery: verifies fulfilment with evidence instead of just listing action items; a skeptic agent; honest accuracy panel | SPECS §1, FR-08, FR-14 | Owner review of pitch against generic meeting-assistant features | | ⬜ |
| J-3 | "Clean build, sensible agents, API key kept out of the code" | Validated agent outputs, verified quotes, deterministic dates/state/risk, tests, secrets scan, measured accuracy | SPECS §5, `specs/10` | Typecheck/lint/test/build outputs; secrets scan; eval report | | ⬜ |
| J-4 | "Live on Vercel and easy to demo" | Recorded runs play with one click; "judge in 60 seconds" guide; demo clock; reset; works at 768 px | FR-15, DESIGN §9 | Cold-start incognito demo by someone who hasn't seen it, timed | | ⬜ |
| J-5 | "Would someone at SSI or a client actually use it?" | First screen answers "which client promises are at risk this week, and which were claimed done without proof" | FR-11, PRODUCT_BRIEF | Owner asks one delivery/account colleague (synthetic demo only) and notes the answer | | ⬜ |

## 4. Release gate (CP-4): all must be ✅ with evidence
- [ ] Live rules site re-checked; snapshot and matrix updated.
- [ ] Every R-, L- and J- row above is ✅ with evidence.
- [ ] Typecheck, lint, unit tests, build and secrets scan pass on the commit deployed to production (outputs pasted); browser checklist (`specs/17` §3) done on the production domain.
- [ ] Eval numbers recorded and the in-app Accuracy panel shows the same numbers.
- [ ] Recorded runs were produced from the deployed code version; label, date and model visible.
- [ ] Incognito on the production domain: primary journeys complete at 1280 px and 768 px; a live run with the access code completes.
- [ ] Repo public; README complete; no keys in history.
- [ ] Every claim in the summary, README and UI copy is backed by the product (no invented statistics).
- [ ] Spend to date recorded against the budget allocation; enough budget remains for judges' live runs.
- [ ] Submission made; confirmation captured; ≥ 6 h before the deadline.
