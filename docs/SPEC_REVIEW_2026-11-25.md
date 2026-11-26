# Specification review — Commitment Radar (2026-11-25)

Status: **DECISIONS RECORDED; APPLIED IN PHASE 5 (2026-11-25).** Outcomes are in `DECISIONS.md` D-009…D-044; Medium/Low items applied as recommendations and confirmed by the owner (O-011 resolved). Original status: This is a review, not a change. No existing document was edited. Nothing here is decided until the owner answers the questions in §6; agreed outcomes will then be written into the real docs and `DECISIONS.md` (Phase 5).

Scope read: every file in `commitment-radar/` (README, AGENTS, ARCHITECTURE, DESIGN, PLAN, DECISIONS, SPECS, `.env.example`, `specs/01–09`, `docs/*`) and in `../unbilled/` (AGENTS, CLAUDE, `docs/SPEC, PLAN, DECISIONS, COMPLIANCE, RULES_SNAPSHOT, DESIGN, PROMPTS, DATASET`, `docs/specs/01–10`, `design/*` prototypes by title).

---

## 1. Executive summary

1. **The competition rules are missing from Commitment Radar entirely.** Unbilled's `RULES_SNAPSHOT.md` (captured 2 Nov) defines hard constraints: solo entry, build weekend **Fri 27 Nov 00:00 → Sun 29 Nov 23:59 PKT** (kickoff is ~2 days away), organizer **LiteLLM key** called server-side only, **live on Vercel Hobby**, **Next.js or FastAPI/Flask**, **public/made-up data only**, public GitHub repo, ≤ 600-char summary, app kept live until mid-December, five equally weighted judging criteria (J-1…J-5) judged by SSI upper management. None of this appears in the CR docs.
2. **The CR docs are written as a multi-month enterprise blueprint** (stakeholder interviews, SSO, multi-tenant, durable workflow engine, worker processes, object storage, connectors). The real envelope is a ~72-hour solo build on serverless Hobby hosting. The MVP cut is the single biggest open decision.
3. **CR's architecture assumes durable server state; Vercel Hobby gives none by default** (5-minute requests, nothing persists between requests, no always-on workers). Unlike Unbilled (a one-shot analysis that could live in the browser), CR is a *tracking* product — commitments, review decisions and audit history must persist. A persistence strategy is required, not optional.
4. **The public demo model is undefined.** Judges open the URL unguided over several weeks. With shared server state, one judge's confirms/rejects change what the next judge sees; with a login wall, judges can't get in. CR needs a demo-identity and per-visitor sandbox decision.
5. **The lifecycle/data model contradicts itself** (candidate as entity vs status; auto-confirm arrow vs "no auto-confirm"; Completed vs Verified; rejected → "cancelled"; missing transitions). This blocks schema work.
6. **J-1 explicitly rewards agents "checking each other's results". CR has no critic/cross-check agent**, and its extraction agents have no defined tools (R-10 requires agents that call tools and act on the results).
7. **Time breaks the demo.** "Overdue / due soon" are computed from *now*; the demo transcript is dated 2026-11-24; judges evaluate into December. Without a demo clock, everything is overdue and the scenario collapses.
8. **There is no measured-accuracy story.** Unbilled's strongest technical differentiator was a ground-truth eval (precision/recall, traps) shown in the app. CR has only post-pilot metrics.

---

## 2. Understanding of both projects

### 2.1 Unbilled (sibling, previous direction)
- Month-end revenue-leakage check for a fictional T&M services firm: contracts ↔ timesheets ↔ invoices.
- **5 LLM agents + 1 deterministic engine**: Close Lead (planner, then assembler), Contract Reader ×4 (parallel), Timesheet Analyst, Leakage Investigator (hypothesis testing with a calculator tool), Client-Risk Reviewer (skeptic, ≤ 2 revise rounds). Money computed only by code; quotes verified verbatim.
- Stateless architecture fitted to Vercel Hobby: browser holds run state, `POST /api/run/step` runs one agent step and streams NDJSON events; recorded "golden run" replay for judges with no key spend; access code for live runs; per-run LLM call caps.
- Seeded synthetic dataset with a hidden answer key (13 planted issues, 5 traps); `npm run eval` + in-app Accuracy panel.
- Status at abandonment: docs DRAFT v1; design direction B "Control Room" approved; organizer questions Q-1…Q-5 **all still PENDING** in its `DECISIONS.md`; no code.

### 2.2 Commitment Radar (current direction, per `D-001`, dated today)
- Discovers commitments in business conversations (MVP: pasted/uploaded meeting transcripts), resolves owner and deadline with evidence, routes every candidate to human review, tracks lifecycle, verifies completion against evidence, flags risk with deterministic rules, drafts reminders behind approval, and shows a management overview.
- Proposed agents (ARCHITECTURE §3.5): Commitment Discovery, Classification, Ownership Resolution, Deadline Resolution, Context Investigator, Verification, Risk & Escalation, Communication Drafting, under a Supervisor/Task Planner and a durable orchestrator.
- Strong existing principles worth keeping: evidence spans mandatory; field-level confidence; unknown stays unknown; deterministic code for dates/state/permissions/risk; no auto-confirm; approval for any outbound action; no chain-of-thought exposure; honest metrics.

---

## 3. Competition requirements (competition-wide vs Unbilled-specific)

Source: `../unbilled/docs/RULES_SNAPSHOT.md`, captured **2026-11-02**, which itself says to re-verify at kickoff. Coverage = whether CR docs currently address it.

| ID | Requirement (competition-wide) | CR coverage |
|---|---|---|
| R-01 | Individual entry; own GitHub repo and own Vercel account | Missing |
| R-03/R-04 | Build weekend Fri 27 Nov 00:00 → Sun 29 Nov 23:59 PKT; latest resubmission counts | Missing (`O-003` still asks for the deadline) |
| R-10 | Agents must **plan, call tools/APIs and act on results**, live via the organizer LiteLLM key — not a single prompt | Partial (agents named; no tools defined; no LiteLLM) |
| R-11 | Multi-agent with distinct roles handing off scores higher | Partial |
| R-12 | **Public or made-up data only**, not even for testing | Partial (`D-005` synthetic demo) but CR docs repeatedly assume eventual SSI data and "interview users", and allow free-text paste with no guard |
| R-13 | Live, public, usable Vercel URL | Missing |
| R-14 | Next.js or FastAPI/Flask; no Streamlit/Gradio | Missing (`D-006` says stack undecided) |
| R-15 | Working core first; show each agent's steps | Partial (agent activity view exists, as a SHOULD) |
| R-20/R-21 | Key only in env vars; LLM called only from server code; never `NEXT_PUBLIC_*` | Partial (generic "secrets out of source control") |
| R-22 | Accept Edits mode; no unattended agent on the work laptop | Missing |
| R-23 | Don't share keys; report leaks | Missing |
| R-30…R-33 | Submit repo URL + short `.vercel.app` URL + ≤ 600-char summary; repo public with no keys; incognito end-to-end check | Missing |
| R-34 | Keep app live and working until winners are announced (mid-Dec); evaluators open it directly | Missing — and interacts with demo clock (CR-013) and budget (CR-014) |
| J-1 | Completeness incl. multi-agent orchestration; "planning, using tools, checking each other's results" | Partial (no cross-checking) |
| J-2 | Creativity & uniqueness — "fresh and specific" | Not argued (see CR-018) |
| J-3 | Technical execution — clean build, sensible agents, key out of code | Partial |
| J-4 | Presentation & live product — live on Vercel, easy to demo | Partial (5-minute demo goal; no unguided-judge path) |
| J-5 | Business value — "would someone at SSI or a client actually use it?" | Partial |
| L-1…L-6 | Hobby limits: 5 min/request; no state between requests; 4.5 MB payload; key budget/rate limits; tool calling may be unsupported by the model; public URL spends budget | Missing |
| Q-1…Q-5 | Open organizer questions: pre-kickoff work allowed? enabled models + tool calling? recorded run acceptable? access code acceptable? key cap through December? | Missing; status unknown |

**Unbilled-specific — do not copy:** the dataset (Halden & Ross, contracts, money in cents), the five-agent roster, the reconciliation engine, the domain `unbilled.vercel.app`, the Node 26 pin, the Control Room colour tokens (unless you choose to reuse the design direction), finding statuses.

### 3.1 Reusable conventions from Unbilled (proposed, not adopted)
| Convention | Recommendation |
|---|---|
| Order of authority (rules → owner decisions → specs → design) in AGENTS.md | Adopt |
| `RULES_SNAPSHOT.md` + `COMPLIANCE.md` matrix (rule → requirement → task → evidence) and a release gate | Adopt |
| Checkpoints CP-0…CP-4 tied to the weekend calendar | Adopt, re-dated |
| One agent step per request, streamed as NDJSON events; dual-mode tool adapter (native tools / JSON action protocol) | Adopt (fits L-1, L-5) |
| Every agent output zod-validated, one repair retry, then visible failure; hard per-step and per-run LLM call caps | Adopt |
| Deterministic code owns numbers/dates/state; agents may only use values a tool returned; verbatim quote verification | Adopt (CR already states the principle) |
| Untrusted-data wrapping of source text; tools are read-only and cannot reach network/files | Adopt |
| Skeptic agent with bounded revise loop | Adapt (CR-006) |
| Seeded synthetic dataset + hidden answer key + `eval` + in-app Accuracy panel; `check:prompts` anti-overfitting guard | Adapt (CR-015) |
| Recorded real run, labelled, replayed through the same UI; access code for live runs | Adapt (CR-014, CR-017) |
| `check:secrets`, `server-only` LLM module, no secrets in logs | Adopt |
| Weekly health checks until results | Adopt |
| "Five agents and an engine" honesty about agent count | Adopt the principle |

---

## 4. Issue register

Priority: **Critical** blocks product/architecture definition · **High** materially affects function or competition readiness · **Medium** resolve before implementation · **Low** can wait.

### Critical

**CR-001 · Missing requirement · Competition rules and submission requirements absent**
- Files: all CR docs; `DECISIONS.md` O-003; `AGENTS.md` §1–§3; `PLAN.md` §3.
- Description: §3 above. CR has no rules snapshot, compliance trace, submission checklist, or judging-criteria mapping. `O-003` asks for the deadline that Unbilled already recorded.
- Why it matters: violating R-10/R-12/R-13/R-14/R-20/R-21 can disqualify or sink scoring regardless of product quality; there is no traceability from features to J-1…J-5.
- Suggested resolution: add `docs/RULES_SNAPSHOT.md` (re-verified against the live site) and `docs/COMPLIANCE.md` (matrix + release gate); add the competition guardrails and order of authority to `AGENTS.md`; tag every MUST feature with the criterion it serves.
- Alternatives: fold the rules into `SPECS.md` §-new (less traceable).
- Recommendation: separate files as in Unbilled; first confirm whether the 2 Nov snapshot is still current and whether organizers answered Q-1…Q-5 (question A1).

**CR-002 · Scope inconsistency · No MVP cut for a ~72-hour solo build**
- Files: `PLAN.md` §3–§10 (Phase 0 stakeholder interviews; six phases); `README.md` milestone; `SPECS.md` §3–§4 (13 FRs); `DESIGN.md` §9; `docs/DEMO_SCENARIO.md`; `docs/PRODUCT_BRIEF.md`.
- Description: The plan has no dates or checkpoints. PLAN lists verification, reminders, risk and the agent activity view as **SHOULD**, yet the PRODUCT_BRIEF names verification as *the* differentiator, the PLAN §12 demo script and DEMO_SCENARIO steps 7–10 depend on verification, risk and reminders, and R-15/J-1 need the agent activity view. Phase 0 tasks (user interviews, validating SSI processes, approved data sources) cannot happen before kickoff and are partly prohibited by R-12.
- Why it matters: the demo you've scripted can't be built from the MUST list; the differentiator is optional.
- Suggested resolution: define MUST/SHOULD/COULD against the weekend with checkpoints. Proposed MUST: transcript paste + seeded sources; agent pipeline with visible activity (live + recorded); candidates with verified evidence; review queue; lifecycle with audit; deterministic risk (overdue/due-soon/no owner); verification of at least one evidence type with agent + human confirmation; management overview with drill-down; eval/accuracy. SHOULD: reminder drafts + simulated approval-gated send; follow-up-meeting updates (CR-012); duplicate detection. COULD: file upload, mock connectors, persona switching beyond two roles. Replace Phase 0 interviews with "assumptions recorded as such".
- Alternatives: (a) keep PLAN's current split and drop verification from the demo; (b) narrow further to extraction + review + tracking only.
- Recommendation: the proposed MUST above — verification is what separates CR from a meeting-notes tool (J-2), so it must be in.

**CR-003 · Architectural conflict / open decision · Architecture assumes durable infrastructure the platform doesn't provide**
- Files: `ARCHITECTURE.md` §3.4 ("durable state machine"), §12 (worker/orchestrator, relational DB, object storage, queue later); `SPECS.md` §5 ("durable, resumable workflow execution"); `PLAN.md` Phase 1/3; `DECISIONS.md` D-006, D-008, O-001, O-002; `.env.example`.
- Description: Rules fix much of the stack (Vercel Hobby, LiteLLM, Next.js or FastAPI) while D-006 says everything is undecided. Hobby functions are stateless, capped at 5 min, with no background workers; Vercel cron on Hobby is very limited (verify current limits). CR must persist commitments, reviews, audit and agent traces across sessions, and an agent run (≈5–8 agent steps) will not fit comfortably in one request.
- Why it matters: determines data model, orchestration design, demo reliability and what "durable/resumable" can honestly mean.
- Suggested resolution: record the rules as fixed constraints now; decide the *persistence model* at the product level (who must see what, for how long — see D1–D3 questions) and defer the specific products to Phase 6. Orchestration pattern consistent with L-1: one agent step per request, run state persisted after each step, the client (or the next request) drives the next step — "resumable" means "a failed or interrupted step can be retried from persisted state", not a workflow engine.
- Alternatives: (a) hosted serverless database (e.g. Postgres via the Vercel marketplace) holding all state; (b) browser-only state like Unbilled (fails "tracking over time" and cross-device); (c) hybrid: seeded workspace bundled read-only + per-visitor sandbox persisted server-side keyed by an anonymous session.
- Recommendation: (c) with a hosted database for the sandbox and traces — but confirm in Phase 6. Update D-006/D-008 to say "constrained by rules, specifics pending" rather than "undecided".

**CR-004 · Open decision · Public demo model: identity, roles and shared state**
- Files: `SPECS.md` §2, FR-13; `ARCHITECTURE.md` §9; `specs/09` roles; `PLAN.md` Phase 1 ("demo identity mode"); `DESIGN.md` §9; `docs/DEMO_SCENARIO.md` (reset function); `.env.example` (AUTH_ISSUER/AUDIENCE).
- Description: CR requires authentication, roles, tenant isolation and server-side authorization. Judges must open a public URL with no login wall (R-31, J-4), unguided, over weeks (R-34). If state is shared, judges overwrite each other's review decisions and the "fresh" scenario is gone after the first visitor; anyone can vandalise it. A global "reset" button doesn't solve concurrent judges.
- Why it matters: decides auth design, data partitioning and whether the demo still works on 15 December.
- Suggested resolution: no real authentication in the competition build. Each visitor gets a **sandbox workspace** (tenant-scoped, cloned from the seed, keyed to an anonymous signed cookie, expires after N days, "Reset demo" per visitor). A **persona switcher** (e.g. Manager / Team member / Executive viewer) sets the acting user; authorization is still enforced server-side against that persona so permission behaviour is demonstrable. Keep `tenant_id` everywhere.
- Alternatives: (a) one shared workspace with nightly reset; (b) real auth (judges must sign up — fails J-4); (c) browser-only state.
- Recommendation: sandbox + persona switcher.

**CR-005 · Conflict · Commitment lifecycle and candidate model contradict each other**
- Files: `ARCHITECTURE.md` §4 (Commitment.status includes `candidate | needs_review`, yet `CommitmentCandidate` is a separate entity and "keep candidate extraction separate"), §5 (state diagram); `specs/04` lifecycle; `DESIGN.md` §6 status language; `specs/05`; `specs/07` definitions; `D-002`.
- Description:
  1. Candidate is both a separate entity and a Commitment status.
  2. §5 has `Candidate → Confirmed: permitted auto-confirm policy`, contradicting D-002 and SPECS §8 ("no auto-confirmation in MVP").
  3. "Completed": DESIGN says "owner or source indicates completion"; ARCHITECTURE requires "verification policy satisfied" to enter Completed. Then "Verified" is shown as a status in DESIGN §6 but is not a lifecycle state; SPEC-05 makes verification a separate outcome. So Completed may or may not imply Verified depending on the document.
  4. Rejecting a candidate goes to `Cancelled` (ARCH §5) — but cancellation means an accepted commitment was cancelled; rejected candidates need their own terminal state.
  5. Review actions "request clarification" and "mark duplicate" (SPEC-04, DESIGN §4.4) have no state.
  6. Missing transitions: Confirmed → Completed; Blocked → Completed/Cancelled; Disputed → Completed/Cancelled; Completed → reopened (verification fails / new contrary evidence); NeedsReview vs Candidate distinction.
  7. "Disputed" is entered by "conflicting evidence" but the verification outcome `conflicting` is a separate concept; the link is undefined.
  8. SPEC-07 "Open" = confirmed/in_progress/blocked — disputed commitments silently drop out of every metric.
- Why it matters: schema, transitions, dashboards and tests all depend on it.
- Suggested resolution (proposal): two entities. **Candidate** (`pending_review | needs_clarification | confirmed | rejected | duplicate`) produced by agents; confirming creates a **Commitment** (`open | in_progress | blocked | done_reported | verified | disputed | cancelled`), with **verification status** as the step from `done_reported` to `verified`, and `disputed` when verification returns `conflicting` or a later source contradicts. Overdue/due-soon/at-risk remain derived flags. Full transition table to be written into SPEC-04.
- Alternatives: (a) single entity with a long enum (simpler schema, muddier semantics); (b) keep `completed` and a separate `verification_status` field (equivalent, two axes to filter on).
- Recommendation: two entities; for the Commitment, choose between `done_reported → verified` as states vs. `completed + verification_status` (question F2).

### High

**CR-006 · Agentic gap · No agent checks another agent's work**
- Files: `ARCHITECTURE.md` §3.5, §6; `specs/02`; `PLAN.md` §13 risk "agent demo feels like sequential prompts".
- Description: J-1's own wording rewards "checking each other's results". CR's agents form a pipeline; the Verification agent checks *completion*, not other agents' extraction. The deterministic validator checks structure, not meaning.
- Why it matters: weakest point under the criterion that names orchestration; also the best defence against false commitments.
- Suggested resolution: add a **skeptic/Challenger agent** that tries to refute each candidate (is this really a commitment or just discussion? does the cited evidence support the owner? is the date the deadline or the meeting date? is the condition preserved?) returning `uphold | revise(reason) | reject(evidence)`, with ≤ 2 revise rounds back to the resolver, and its challenge shown on the review card.
- Alternatives: (a) Classification re-checks Discovery (weaker); (b) two independent extractions + deterministic reconciliation (costs 2× tokens, less legible).
- Recommendation: dedicated skeptic.

**CR-007 · Missing requirement · Agents have no tools or contracts**
- Files: `AGENTS.md` §4 (every agent task must define tools, schemas, limits); `ARCHITECTURE.md` §3.5–3.6; `specs/02`, `specs/03`.
- Description: R-10 needs agents that call tools and act on the results. Discovery, Classification, Ownership and Deadline as described are text-in/JSON-out. No tool list, no input/output schemas, no caps, timeouts, retry rules or failure behaviour per agent — what AGENTS.md itself demands.
- Why it matters: risks the "single prompt in disguise" judgement; nothing to implement against.
- Suggested resolution: a new `specs/10-agent-contracts.md` (Unbilled's PROMPTS.md equivalent): per agent purpose, tools, schemas, caps, post-checks, failure behaviour. Candidate tools (read-only, deterministic): `get_segments(range)`, `search_source(query)`, `lookup_person(name)` against the directory, `resolve_date(phrase, source_datetime, tz)` (deterministic normaliser exposed as a tool), `find_similar_commitments(text)`, `get_commitment(id)`, `get_artifact(id)` / `search_artifacts`, `check_criteria(commitment, artifact)`.
- Alternatives: keep agents tool-free and rely on orchestration (fails R-10 spirit).
- Recommendation: as suggested; the date tool is a good showcase of "agent reasons, code computes".

**CR-008 · Agentic gap · Agent roster overlaps; planner vs state machine is ambiguous**
- Files: `ARCHITECTURE.md` §2, §3.4, §3.5, §8; `PLAN.md` §10 ("at least three specialists plus supervisor"); `D-004`.
- Description: Discovery and Classification overlap (Discovery must already judge "may represent a promise"). Ownership and Deadline are thin and share inputs. Context Investigator has nothing to investigate when the only source is one pasted transcript. Risk & Escalation is an agent, while §8 and SPEC-05 make risk deterministic. The supervisor "can choose which specialist to invoke" yet the orchestrator is "a durable state machine, not an autonomous loop" — what the LLM plans versus what code decides is unstated.
- Why it matters: 8 agents is too many to build and too blurry to explain; judges score "sensible agents" (J-3).
- Suggested resolution (one option): ~5 LLM agents + deterministic engines — **Planner** (LLM: reads source metadata, decides which segments/participants need attention, which checks apply; output validated against an enum and executed by a deterministic graph with a fallback plan), **Commitment Extractor** (discovery + classification), **Resolver** (owner + deadline via directory and date tools), **Challenger** (CR-006), **Verifier** (completion against criteria using artifact tools); **Follow-up Drafter** optional. Engines: validator/quote check, dedupe, lifecycle, risk rules, metrics. Context-investigation becomes a tool used by the Resolver.
- Alternatives: (a) keep 8 as described; (b) 3 agents + supervisor (PLAN minimum).
- Recommendation: the ~5 + engines shape; final roster is question E2.

**CR-009 · Conflict · Classification taxonomy and conditionality modelling**
- Files: `ARCHITECTURE.md` §3.5 (7 labels), §6 (examples); `specs/02` (8 values); `SPECS.md` FR-03; `docs/DEMO_SCENARIO.md` items 2, 5.
- Description: Three different label sets. `conditional` is a class, yet "represent conditionality and acceptance explicitly" implies attributes — Sara's "report by Friday, assuming staging is stable" is *both* a promise and conditional. Policy for which classes enter the review queue is "according to product policy" (undefined). `assigned_request` acceptance policy is open: is Maya's "Sara, please flag it…" + "Understood." accepted?
- Why it matters: drives extraction schema, eval labels and the review queue contents.
- Suggested resolution: classification = speech act (`promise | accepted_request | assigned_request | intention | discussion | declined | unclear`) plus orthogonal attributes `condition {text, evidence}`, `acceptance {status, evidence}`, `trigger` (event-based, e.g. "once I have a result"). Queue rule: promise/accepted_request → candidate; assigned_request without acceptance → candidate flagged "acceptance not evidenced"; intention/discussion → "observations" list, not candidates.
- Alternatives: keep a flat 8-value enum.
- Recommendation: speech act + attributes (question F5 for the assigned-request rule).

**CR-010 · Data gap · People, teams, directory and counterparties are not modelled**
- Files: `ARCHITECTURE.md` §4; `specs/03` ("authorized directory"); `specs/06` ("validate recipient against directory"); `DESIGN.md` §4.2 (Team/project column).
- Description: `User` (a login) is the only person entity. Transcript participants include a client representative (Daniel) who is not a user; owners may be teams; the API plan is sent *to* Daniel (recipient/beneficiary). No `Person/DirectoryEntry`, `Team`, `Project/Client` entities, and no commitment direction (we owe the client vs the client owes us).
- Why it matters: ownership resolution, recipients for reminders, "overdue by team", and client-commitment framing all need them.
- Suggested resolution: add `Person` (directory, may or may not be a `User`, internal/external flag), `Team`, `Project` (+ client), and on Commitment: `owner_person_id | owner_team_id`, `counterparty_person_id`, `project_id`, `direction` (`internal | to_client | from_client`).
- Alternatives: owners only as free-text names (fails "resolve via directory").
- Recommendation: as suggested; question G3 on whether external people can own commitments.

**CR-011 · Functional gap · Verification workflow under-defined**
- Files: `ARCHITECTURE.md` §7; `specs/05`; `SPECS.md` FR-08; `DESIGN.md` §6; `D-…` O-008; `docs/DEMO_SCENARIO.md` steps 7–8.
- Description: All MVP methods in SPEC-05 are human (attestation, upload/link, manual reviewer validation) — so what does the Verification agent do? Who sets completion criteria, and when (agent proposes at extraction, reviewer confirms)? What state change does each outcome cause? How is the "conflicting completion claim" produced? File upload implies storage (CR-028).
- Why it matters: verification is the stated differentiator.
- Suggested resolution: at extraction, the Extractor/Resolver proposes **completion criteria** ("revised API integration plan document delivered to Daniel") which the reviewer edits/confirms. When completion is reported, the **Verifier** uses artifact tools against a seeded **mock document/task store** (e.g. "Project Atlas shared drive": files with versions, recipients, timestamps) and returns `verified | not_verified | conflicting | needs_human_review` with cited evidence; a human accepts the verdict. Conflict demo: owner reports done but the artifact found is v0.9 marked draft, or shared with the wrong recipient.
- Alternatives: human-only verification with agent summary (weaker J-1); real connectors (not allowed — R-12/data).
- Recommendation: mock store + Verifier agent + human acceptance.

**CR-012 · Missing workflow · Later sources don't update existing commitments**
- Files: `SPECS.md` §3 journey 6 ("record progress and blockers"); `specs/01–04`; `ARCHITECTURE.md` §6 (only creates candidates; dedupe only).
- Description: Tracking is described, but the only way a commitment changes is manual. Real follow-through happens in the *next* meeting ("I sent the plan Thursday", "can we push to Monday?", "we're dropping that"). No spec covers progress entry either.
- Why it matters: without it CR is "extract once, then a task list" — the crowded space (CR-018). With it, the radar actually tracks.
- Suggested resolution: when a new source is processed, the Extractor also emits **update proposals** against existing open commitments (`progress | completion_claim | reschedule | blocker | cancellation`), each evidence-linked and reviewed like candidates; reschedules feed the "repeated deadline changes" risk rule. Demo: a second synthetic meeting a week later. Plus a simple manual progress note on the detail page.
- Alternatives: manual updates only (current docs).
- Recommendation: include as SHOULD, promoted to MUST if time allows (question G2).

**CR-013 · Missing requirement · Demo clock across a weeks-long evaluation**
- Files: `specs/07` definitions; `ARCHITECTURE.md` §8; `docs/DEMO_SCENARIO.md` (source date 2026-11-24, "Thursday afternoon", "tomorrow morning"); `DESIGN.md` §9.
- Description: Risk and metrics are derived from "now". Judges open the app 27 Nov – mid-Dec. By then every seeded commitment is overdue, "due soon" is empty, and relative dates in a freshly pasted copy of the demo transcript resolve against 24 Nov.
- Why it matters: the demo silently degrades; R-34.
- Suggested resolution: a workspace **as-of clock**. Options: (a) seed data generated relative to sandbox creation time ("source dated today − 1 day"); (b) a fixed, visibly labelled demo date ("Demo date: Wed 25 Nov 2026") used by all deterministic rules in demo workspaces, with an option to "advance time" by days to show risk escalation.
- Alternatives: as above.
- Recommendation: (b) — deterministic, testable, and "advance clock by 3 days" is a strong demo moment for risk/reminders. All date logic must take `now` as an input (Unbilled convention).

**CR-014 · Missing requirement · Live-run budget protection and user-supplied content**
- Files: `specs/01` (paste/upload); `specs/09` ("rate limits and abuse controls"); `PLAN.md` §13; none on budget.
- Description: Any visitor can paste text and trigger the agent pipeline on the capped organizer key (L-4, L-6). Judges might paste a real SSI transcript, which would then be sent to the model and stored — conflicting with R-12 and CR's own privacy rules.
- Why it matters: budget exhaustion kills the live demo before evaluation ends; storing real data is a rule and privacy breach.
- Suggested resolution: access code for live agent runs (shown in the submission summary), recorded run open to all; per-run and per-session LLM call caps; size limit on pasted text; prominent "synthetic data only — do not paste real company data" notice; pasted sources live only in the visitor's sandbox and expire. Pre-loaded sample transcripts selectable with one click.
- Alternatives: (a) no live runs for the public (fails J-1/R-13 spirit); (b) unlimited live runs (budget risk).
- Recommendation: access code + caps + notice + expiry (question D3).

**CR-015 · Missing requirement · No ground truth or accuracy measurement**
- Files: `PLAN.md` §11, §14 ("metrics after pilot"); `specs/02` acceptance (unit tests only).
- Description: No labelled synthetic corpus, no eval harness, no in-app accuracy. Judges cannot tell whether extraction is good.
- Why it matters: Unbilled's main J-1/J-3 differentiator; also the only honest way to tune prompts in a weekend.
- Suggested resolution: `docs/DATASET.md` with N synthetic transcripts (e.g. 5–8) and an answer key per transcript: expected candidates (span, class, owner, deadline, condition), **traps** that must not become commitments (intentions, declined, meeting date mistaken for deadline, job-title owner, injected instruction), and update proposals for follow-up meetings. `eval` script reports precision/recall, field accuracy (owner, deadline), trap avoidance; Accuracy panel reuses the same matcher; prompts guarded against answer-key leakage.
- Alternatives: manual spot checks.
- Recommendation: as suggested (question G4 for corpus size).

**CR-016 · Data inconsistency · Demo dataset under-specified and inconsistent**
- Files: `docs/DEMO_SCENARIO.md`; `DESIGN.md` §9; `PLAN.md` §9, §12.
- Description: DESIGN lists "one missing owner", PLAN "one ambiguous owner", DEMO has neither explicitly (only the staging-issue owner). The overdue item, completed-with-evidence item and conflicting completion claim come from undefined "seeded data". No people directory, teams, projects or artifacts are specified. No prompt-injection example in the demo source.
- Why it matters: the scenario drives the seed, eval and the 5-minute demo.
- Suggested resolution: fold into `DATASET.md` (CR-015): seeded workspace (fictional firm, 2–3 projects, ~10 people incl. one external client contact and two people sharing a first name for ambiguity, 3–4 historical sources, ~10 commitments across all states, artifact store with one verifying and one conflicting artifact, one injected line), plus the live demo transcript.
- Recommendation: as suggested.

**CR-017 · Conflict · Fallback demo mode honesty**
- Files: `docs/DEMO_SCENARIO.md` ("deterministic fixture mode"); `PLAN.md` §9 ("fallback deterministic/mock mode").
- Description: A "deterministic fixture mode" risks looking like agents ran when they didn't. Unbilled's rule: a fallback must be a labelled **recording of a real run** of the deployed code, replayed through the same UI.
- Why it matters: J-4 demo reliability with key caps/outages, without misrepresenting the product.
- Suggested resolution: recorded real run (labelled with date and model) as the default "watch the agents work" path; fixtures only in tests.
- Recommendation: recorded run (question D3; organizer Q-3 still open).

**CR-018 · Competition-readiness gap · Differentiation and business-value narrative (J-2, J-5)**
- Files: `docs/PRODUCT_BRIEF.md`; `DESIGN.md` §4.1; `README.md`.
- Description: "Extract action items from meetings" is a crowded space (meeting-assistant tools and office-suite copilots already do it). Judges (SSI upper management) will ask "why not what we already have?". The docs state the differentiator (verification, evidence) but no SSI-specific use framing (e.g. client delivery commitments at a services firm) and no first-screen "so what".
- Why it matters: J-2 and J-5 are 40% of the score.
- Suggested resolution: position as **"promise assurance" for client delivery**: what was promised to clients, who owns it, is there proof it happened, what's at risk this week. Lead the overview with a plain-English headline ("3 client promises at risk this week; 1 claimed done without proof"). Pitch lines: evidence for every item, a skeptic agent, verification against artifacts, measured accuracy.
- Recommendation: owner to confirm the framing (question B2).

### Medium

**CR-019 · Data inconsistency · Role model differs across documents**
- Files: `SPECS.md` §2 (5 users incl. Reviewer); `ARCHITECTURE.md` §9 (member, manager, workspace admin); `specs/09` (member, manager, reviewer, admin, executive viewer); `AGENTS.md` §7 approvals.
- Description: Three role lists; "Reviewer" is a role in one and a capability in another; who may approve reminders/escalations is unspecified.
- Suggested resolution: MVP roles **Member, Manager, Executive viewer** (+ Admin as non-demo). Reviewing is a Manager capability scoped to their projects; Members can confirm candidates where they are the proposed owner (optional). Permission matrix in SPEC-09.
- Recommendation: three demo personas (question D2).

**CR-020 · Functional gap · Deadline representation**
- Files: `specs/03`; `ARCHITECTURE.md` §4 (`due_at`, `timezone`); `specs/07` overdue.
- Description: "Do not invent a time of day", but `due_at` is a timestamp. "Thursday afternoon", "tomorrow morning", "by Friday" need a precision field and an end-of-period rule for overdue. Conditional deadlines (Friday, if staging stable by Wednesday) and event triggers have no fields. Viewer timezone display rule absent.
- Suggested resolution: `deadline {phrase, date, time?, precision: date|daypart|datetime|none, daypart?, tz, basis: explicit|relative|inferred, evidence}`; overdue = after end of the stated period in the source timezone (documented); conditions recorded via CR-009 attributes; display in source tz with viewer-tz hint.

**CR-021 · Functional gap · Reminder and approval semantics**
- Files: `specs/06`; `AGENTS.md` §7; `ARCHITECTURE.md` §4 (Reminder, ApprovalRequest); `DESIGN.md` §4.7.
- Description: Approver vs recipient vs requester undefined; self-approval allowed?; is a manager editing a due date in-app an "approval" (AGENTS §7) or simply an authorised action?; escalation (to whom?) vs reminder; external (client) recipients; "simulated send" behaviour.
- Suggested resolution: ApprovalRequest only for **agent-proposed outbound actions**; a direct human edit by an authorised user is an audited action, not an approval. Reminders to internal owners only; escalation = reminder to the owner's manager; client-facing messages out of scope. Approver ≠ requester; approval bound to a hash of content + recipient. Send is always simulated in the competition build ("Logged as sent — no email leaves the app").

**CR-022 · Agentic gap · "Risk & Escalation agent" vs deterministic risk**
- Files: `ARCHITECTURE.md` §3.5, §8; `specs/05`.
- Description: The displayed risk must come from deterministic rules, so the agent's role reduces to impact prose. Unclear whether it exists.
- Suggested resolution: risk is an engine; the drafting agent may write a one-sentence impact note labelled as AI-written. Drop the separate agent (part of E2).

**CR-023 · Security gap · Evidence visibility vs aggregated views**
- Files: `ARCHITECTURE.md` §9; `specs/07`, `specs/09`; `specs/01` (visibility field).
- Description: Source `visibility` values are undefined. An Executive viewer can drill from a metric into commitments whose evidence comes from sources they can't read — behaviour undefined (hide row? redact quote?).
- Suggested resolution: visibility `project | workspace | restricted`; commitments visible by project membership or role; evidence quotes shown only if the viewer can see the source, otherwise "Evidence restricted" with source title hidden. Demonstrate once via persona switch.

**CR-024 · Ambiguity · Duplicate detection**
- Files: `ARCHITECTURE.md` §6 step 8; `D-004` (dedupe enforcement deterministic); `specs/02`, `specs/04`.
- Description: Semantic duplicates need judgement (LLM or similarity), but D-004 says deterministic. Source-level dedupe by checksum conflicts with per-visitor sandboxes re-pasting the sample.
- Suggested resolution: deterministic pre-filter (same owner/project, overlapping dates, token similarity) proposes pairs; the Challenger or Extractor judges; reviewer decides "mark duplicate". Checksum dedupe scoped per workspace.

**CR-025 · Gap · Live activity streaming and trace storage**
- Files: `specs/08`; `ARCHITECTURE.md` §10; `DESIGN.md` §4.6.
- Description: No mechanism for showing agent activity live (judges need to see steps — R-15), no event schema, no statement of where traces live or how long.
- Suggested resolution: typed run events (`step_started`, `llm_call`, `tool_called`, `tool_result`, `output`, `step_failed`, `handoff`) streamed per step and persisted with the run; same events drive the recorded replay.

**CR-026 · Technical gap · Model capability uncertainty**
- Files: `.env.example` (`LLM_PROVIDER`, `LLM_MODEL`); `DECISIONS.md` O-002.
- Description: The model is whatever the organizer key enables; tool calling/JSON mode support is unknown (L-5, Q-2). Generic provider variables suggest provider choice that doesn't exist.
- Suggested resolution: LiteLLM-specific config; dual-mode tool adapter; probe on Friday; record in DECISIONS.

**CR-027 · Missing requirement · AGENTS.md lacks competition guardrails**
- Files: `AGENTS.md`.
- Description: No order of authority, no Accept Edits rule, no pre-kickoff code rule, no secrets scan, no honest-demo rule, no "trace every feature to a criterion", no verification command list.
- Suggested resolution: add those sections, adapted from Unbilled AGENTS §0–§1, §2, §6, §8 (checkpoints re-dated).

**CR-028 · Open decision · Upload formats, limits and storage**
- Files: `specs/01` open questions; `ARCHITECTURE.md` §3.3; `DECISIONS.md` O-004; `.env.example` object storage.
- Description: Upload format undecided; uploads need storage and safe parsing; 4.5 MB request limit.
- Suggested resolution: MVP = paste text + `.txt/.md/.vtt` upload parsed in memory, ≤ 200 KB, text stored in the database; no object storage. Artifacts for verification are seeded (CR-011).

### Low

**CR-029 · Documentation drift**
- `.env.example` generic names vs LiteLLM; README "first milestone" duplicates and diverges from PLAN; D-006 "undecided" vs rule-fixed constraints; O-003 already known; GLOSSARY lacks Workspace, Persona, Reviewer, Approval, Verified vs Done-reported, Observation, Update proposal, Demo clock; all specs "Draft" with no version/date.

**CR-030 · Responsive target**
- `DESIGN.md` §8 says desktop-primary. Unbilled assumed judges may use iPads and targeted ≥ 768 px. Recommend: MUST works at 1280 and 768 px; dark mode out of scope.

**CR-031 · Retention and deletion in the demo**
- `specs/09` requires documented deletion behaviour and lists "source deleted while a candidate references it". For the competition: sandbox expiry (e.g. 7 days), no source deletion UI, and a stated rule (soft-delete; evidence shows "Source removed").

**CR-032 · Metrics needing history**
- `DESIGN.md` §4.1 "health trend", "verified this period" need history; seed historical events or show trends only "when enough history exists" (SPEC-07 already says so — keep consistent).

**CR-033 · Relationship to Unbilled**
- Unbilled's `D-1` is not superseded anywhere; reuse of its approved design direction ("Control Room") is undecided. Record in CR `DECISIONS.md` why CR replaced Unbilled, and what is reused.

---

## 5. Relationship check (areas the brief asked about)

| Relationship | Finding |
|---|---|
| Agents ↔ orchestrator | Ambiguous planner authority (CR-008); no tools (CR-007); no cross-check (CR-006) |
| Extraction ↔ human confirmation | Principle consistent (D-002) but ARCH §5 auto-confirm arrow contradicts (CR-005); queue entry rules undefined (CR-009) |
| Ownership ↔ deadline resolution | No directory/person model (CR-010); deadline representation (CR-020); conditional deadlines (CR-009) |
| Verification ↔ lifecycle | Completed vs Verified contradictory (CR-005); agent role unclear (CR-011) |
| Reminders ↔ approvals | Approver/recipient/escalation semantics (CR-021); send must be simulated (R-12/non-goal) |
| Permissions ↔ evidence visibility | Values undefined; aggregated drill-down undefined (CR-023); demo identity (CR-004) |
| Observability ↔ audit | Principles fine; no event schema, streaming or storage (CR-025); audit persistence depends on CR-003 |

---

## 6. Decisions needed from you (grouped)

My recommendation is listed first in each.

**A. Competition facts**
- A1. Is the 2 Nov rules snapshot still accurate, and have the organizers answered Q-1…Q-5 (pre-kickoff code, enabled models/tool calling, recorded-run fallback, access code, key cap through December)?
- A2. Confirm Unbilled is formally dropped. Reuse its approved design direction (Control Room) and engineering conventions (§3.1)? *Rec: reuse conventions; design direction your call.*
- A3. Confirm solo entry and the weekend window; roughly how many hours can you commit Fri–Sun? (Sets the MVP cut.)

**B. Scope and positioning**
- B1. Approve the proposed MUST/SHOULD/COULD split in CR-002? *Rec: yes; verification in MUST.*
- B2. Positioning: "promise assurance for client delivery at a services firm" (CR-018), or broader internal-operations commitments?

**C. Platform (product-level only; tool choices wait for Phase 6)**
- C1. Must state persist across sessions/devices for a visitor (true tracking), or is per-browser enough? *Rec: server-persisted sandbox.*
- C2. Next.js or FastAPI? *Rec: Next.js — same path as Unbilled; I'll detail in Phase 6.*

**D. Demo and access**
- D1. Per-visitor sandbox cloned from the seed, with reset and expiry (CR-004)? Or one shared workspace with nightly reset?
- D2. Personas: Manager / Team member / Executive viewer switcher, enforced server-side (CR-004, CR-019)?
- D3. Live runs behind an access code with recorded real run open to all, plus caps and a "synthetic only" paste notice (CR-014, CR-017)?

**E. Agents**
- E1. Add a Challenger (skeptic) agent with ≤ 2 revise rounds (CR-006)?
- E2. Roster: ~5 agents (Planner, Extractor, Resolver, Challenger, Verifier, optional Follow-up Drafter) + deterministic engines (CR-008), or keep the 8 in ARCHITECTURE?
- E3. LLM Planner constrained to a validated plan executed by a deterministic graph (CR-008)?

**F. Lifecycle semantics**
- F1. Candidate and Commitment as separate entities (CR-005)?
- F2. "Done reported" and "Verified" as successive states, or `completed` + separate `verification_status`?
- F3. Rejected candidates get their own terminal state (not "cancelled")?
- F4. "Needs clarification": who is asked and how (a note to the proposed owner, drafted but not sent)?
- F5. Unaccepted assigned requests ("Sara, please…") → candidate flagged "acceptance not evidenced", or excluded?

**G. Data and time**
- G1. Demo clock: fixed labelled demo date with "advance time" control (CR-013)?
- G2. Follow-up meetings proposing updates to existing commitments (CR-012): MUST, SHOULD or later?
- G3. Can external people (client contacts) own commitments, or only be counterparties (CR-010)?
- G4. Eval corpus size: 5–8 transcripts with answer keys and traps (CR-015)?

**H. Verification and reminders**
- H1. Verification via a seeded mock document/task store queried by the Verifier agent, human accepts the verdict (CR-011)?
- H2. Reminders internal-only, escalation = owner's manager, send always simulated, approver ≠ requester (CR-021)?

---

### 6.1 Answers recorded so far (not yet written into the docs)

| Q | Answer (2026-11-25) | Effect |
|---|---|---|
| A1 | Organizer answers: **Q-1** pre-kickoff code — "Yes" (read as: code may be written before 27 Nov; implementation still waits for the owner's go-ahead). **Q-2** model access via LiteLLM only; key and model list shared Friday 27 Nov, so tool-calling/JSON support is unknown until then. **Q-3** a clearly labelled recorded run is acceptable. **Q-4** an access code printed in the submission summary is acceptable. **Q-5** budget is low, about **$5–10 total**; exact figure to follow | The design must work with or without native tool calling; the agent pipeline must be cheap per run; the budget must cover the build, tests, evaluation, the recorded run and live judge runs through mid-December, so a recorded run and an access code become near-necessities, and every run needs a hard LLM-call cap. Rules snapshot otherwise treated as current |
| A2 | Unbilled is dropped. **Start fresh**: nothing carries over except the competition-wide rules | §3.1 "reusable conventions" are withdrawn as defaults; any similar mechanism (recorded run, access code, step runner) must be justified on its own and decided in its own group |
| A3 | 20–35 build hours over the weekend | The proposed must-have list plus a few should-haves |
| A4 | Registered, solo entry, submit by Sun 29 Nov 23:59 PKT | Confirmed |
| B1 | **Core + verification.** Must: paste a transcript or pick a sample; visible agent pipeline (live and recorded); candidates with verified quotes; review queue; lifecycle with audit; rule-based risk; agent-checked completion verification; management overview with drill-down; accuracy against labelled samples. Should: reminder drafts with approval, follow-up meetings updating commitments, duplicate detection | Resolves CR-002; PLAN and SPECS priorities to be rewritten to match |
| B2 | **Client delivery promises** ("promise assurance" for a services firm) | Resolves CR-018; drives the demo data, first screen and summary; commitment direction (to/from client vs internal) still modelled (CR-010) |
| C2 | Framework choice deferred to Phase 6 (technical discussion) | — |
| C1/D1 | **All data is hard-coded in files bundled with the Vercel project; nothing is inserted into the product at runtime** | No database, no object storage, no server-side writes. Supersedes the persistence options in CR-003/CR-004 and the "durable workflow" wording. Seeded workspace, sample transcripts, artifacts and the recorded run are files. How in-session actions (review decisions, live-run output) behave: see C1a |
| C1a | **In-session actions are kept in the visitor's browser storage** (survive reload, never sent to the server), with a "Reset demo" button | Review decisions, lifecycle changes, verification acceptance and live-run results are browser-local overlays on the bundled seed; the audit timeline is browser-local too. "Durable/resumable" in the docs is redefined accordingly (a failed live step can be retried from browser-held state). The demo clock (CR-013) still applies |
| D2 | **Single manager persona**; no login | Roles/permissions stay in the model and tests where cheap, but are not demonstrated in the UI; simplifies CR-019 and CR-023 |
| D3 | **Recorded real run open to all + live runs behind the access code**, with per-run model-call cap and a per-visitor limit | Resolves CR-014 (budget) and CR-017 (honest fallback) |
| E1 | **Challenger agent, single pass**: uphold / reject / flag for human, no revise loop | Resolves CR-006 at lower cost |
| E2 | **Keep the 8 described agents** (Discovery, Classification, Ownership, Deadline, Context Investigator, Verification, Risk & Escalation, Communication Drafting), plus the Challenger from E1 | 10 LLM roles in total (the Supervisor plus 9 specialists; corrected from "9" during Phase 5). To be settled in Phase 5: exact Discovery/Classification boundary; Context Investigator gets real material from the seeded workspace (directory, earlier meetings, existing commitments); Risk & Escalation writes labelled impact notes on top of deterministic risk rules (CR-022); budget control by running agents on separate triggers (extraction run vs verification run vs risk/reminder run), never all 9 per run |
| E3 | **Bounded LLM Planner (the Supervisor); code validates and executes the plan**, with a default plan on failure; plan shown in the timeline | Resolves the planner-authority part of CR-008 |
| F1/F3 | **Candidate and Commitment are separate records.** Candidate states: pending review, needs clarification, confirmed, rejected, duplicate. Confirming creates a Commitment; "cancelled" only applies to a real commitment | Resolves CR-005 items 1, 4, 5 |
| F2 | **Successive states**: open → in progress / blocked → done (reported) → verified; disputed when verification finds conflicting evidence; cancelled | Resolves CR-005 item 3 and 7; full transition table (incl. reopen, blocked → done, disputed exits) to be written in SPEC-04 |
| F4 | **Needs clarification** parks the candidate with the reviewer's question and generates an unsent draft note to the proposed owner | Communication Drafting agent also serves clarification drafts |
| F5 | **Unaccepted assigned requests become candidates flagged "acceptance not evidenced"** | Part of CR-009; taxonomy (speech act + condition/acceptance attributes) still to confirm in Phase 5 |
| G1 | **Fixed, visibly labelled demo date with an "advance clock" control** | Resolves CR-013; every date rule takes "now" as an input; the clock offset is browser-local (C1a) |
| G2 | **Follow-up meetings updating existing commitments stay a should-have**; the dataset still includes a follow-up meeting | CR-012 scoped |
| G3 | **External (client) people can own commitments, flagged as "owed by client"**; reminders only to internal people | CR-010: Person entity with internal/external flag and commitment direction |
| G4 | **5 labelled synthetic transcripts** with answer keys and traps | CR-015/CR-016 sizing |
| H1 | **Bundled mock artifact store** (fictional shared drive / task tracker as files); the Verification agent searches it with tools and returns a cited verdict; the manager accepts or overrides; includes one clean match and one conflict | Resolves CR-011; no uploads, no object storage (CR-028 closed) |
| H2 | **Agents propose completion criteria; the reviewer edits/confirms them** when confirming the candidate | Closes O-008 for the MVP |
| H3 | **Reminders (should-have) are drafts only**: no approval step, no send step | SPEC-06 and the DESIGN approval queue shrink to "draft shown, never sent"; D-007 still holds (nothing is sent). Communication Drafting produces reminder and clarification drafts |
| D4 | **Samples only**: no free-text paste; live runs only on bundled synthetic transcripts | Removes the real-data risk under R-12; simplifies SPEC-01 (no upload/paste, no file validation); source dedupe by checksum becomes unnecessary |

## 7. What happens after your answers (Phase 5 preview)

Files expected to change once decisions are made: `AGENTS.md` (competition guardrails, authority order, checkpoints), new `docs/RULES_SNAPSHOT.md` and `docs/COMPLIANCE.md`, `SPECS.md` (scope, FR changes, MUST/SHOULD/COULD with criterion tags), `ARCHITECTURE.md` (constraints, agents, entities, lifecycle, run model), `DESIGN.md` (status language, persona switcher, demo clock, recorded-run entry, accuracy panel), `PLAN.md` (weekend checkpoints), `DECISIONS.md` (one entry per decision; D-006/D-008 superseded, not rewritten), `docs/DEMO_SCENARIO.md` → expanded, new `docs/DATASET.md`, new `specs/10-agent-contracts.md`, specs 01–09 updated, `docs/GLOSSARY.md`, `.env.example`.

Phase 6 (technical recommendation: framework, database, orchestration, LiteLLM usage, step runner, auth-less identity, hosting, testing, observability) follows once the questions above are settled.
