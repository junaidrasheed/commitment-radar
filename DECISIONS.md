# DECISIONS.md — Product and engineering decision log

This is an append-only decision record. Do not silently rewrite historical decisions. If a decision changes, add a new entry that supersedes the previous one.

Statuses:
- **Proposed** — suggested but not approved.
- **Accepted** — approved and current.
- **Superseded** — replaced by a later decision.
- **Rejected** — considered and declined.

---

## D-001 — Product direction: commitment tracking and verification

- **Date:** 2026-11-25
- **Status:** Accepted
- **Context:** The competition requires a multi-agent application with visible business value and a workflow understandable to non-technical judges.
- **Decision:** Build Commitment Radar, an agentic platform that extracts business commitments from conversations and sources, resolves ownership/deadlines, tracks fulfillment, verifies completion, and escalates risks.
- **Alternatives:** Generic meeting summarizer; generic task manager; lead-generation workflow.
- **Consequences:** The product must focus on commitment lifecycle and evidence, not broad productivity features.

## D-002 — Human confirmation for extracted commitments

- **Date:** 2026-11-25
- **Status:** Accepted for MVP
- **Context:** An incorrect inferred promise, owner, or due date could create business and client risk.
- **Decision:** Every extracted candidate requires human review before becoming a confirmed commitment in the MVP.
- **Alternatives:** Automatically confirm candidates above a confidence threshold; auto-confirm explicit commitments.
- **Consequences:** Review queue is a core MVP feature. Future auto-confirm policies require measured accuracy, explicit approval, and auditability.

## D-003 — Evidence is mandatory

- **Date:** 2026-11-25
- **Status:** Accepted
- **Context:** AI-generated summaries and inferred facts must be verifiable.
- **Decision:** Every candidate must retain source provenance and an exact supporting evidence span. Owner and deadline inferences must carry separate evidence and confidence/certainty information.
- **Alternatives:** Store only generated summaries and overall confidence.
- **Consequences:** Source segmentation, evidence references, and provenance are foundational data-model requirements.

## D-004 — Separate specialist agents from deterministic business logic

- **Date:** 2026-11-25
- **Status:** Accepted
- **Context:** Agentic depth is important, but business state and calculations must be reliable.
- **Decision:** Use specialist agents for semantic interpretation and investigation. Use deterministic services for authorization, date calculations, state transitions, deduplication enforcement, risk rules, and approval gates.
- **Alternatives:** Let the supervisor LLM control all workflow decisions and state changes.
- **Consequences:** The orchestrator coordinates bounded tasks; it cannot bypass domain rules.

## D-005 — Synthetic data for competition demonstration

- **Date:** 2026-11-25
- **Status:** Accepted for initial demo; amended by D-017 (2026-11-25: no manual submission — bundled sample transcripts only)
- **Context:** Availability and authorization for real SSI emails, transcripts, and employee information have not been established.
- **Decision:** The competition demo must work using synthetic data and manually submitted sample transcripts. Real integrations/data require explicit approval.
- **Alternatives:** Connect directly to company systems from the first iteration.
- **Consequences:** Build connector interfaces and seeded demo data; do not assume access to production systems.

## D-006 — Stack and infrastructure remain undecided

- **Date:** 2026-11-25
- **Status:** Superseded by D-031 (2026-11-25)
- **Context:** No target repository, framework, database, model provider, or deployment environment has been specified in this project brief.
- **Decision:** Do not prescribe a technology stack in this blueprint. Inspect the target repository and team constraints, then record an accepted decision before implementation.
- **Alternatives:** Select a new stack immediately.
- **Consequences:** Architecture is expressed in technology-neutral components and interfaces.

## D-007 — External actions require approval

- **Date:** 2026-11-25
- **Status:** Accepted
- **Context:** Reminders and escalations can affect employees, clients, and management relationships.
- **Decision:** The MVP may draft reminders and escalation messages, but sending or changing external systems requires explicit authorization and an auditable approval.
- **Alternatives:** Allow autonomous sending.
- **Consequences:** Approval queue and policy-gated tool gateway are required before write-capable integrations.

## D-008 — Start as a modular application

- **Date:** 2026-11-25
- **Status:** Superseded by D-013 and D-031 (2026-11-25)
- **Context:** Competition delivery favors a small deployable system; microservices add operational overhead.
- **Decision:** Prefer a modular monolith with a worker/orchestrator boundary initially. Revisit when scale or deployment constraints justify service separation.
- **Alternatives:** Separate microservices for every agent and subsystem.
- **Consequences:** Keep domain modules and adapters cleanly separated; do not create one service per agent.

---

## Decisions from the 2026-11-25 specification review

Context for all entries below: `docs/SPEC_REVIEW_2026-11-25.md` (issue IDs CR-xxx). "By: owner" = answered by the owner in the review session; "proposed by Claude" = a recommendation applied to a Medium/Low issue; all were confirmed by the owner on 2026-11-25.

## D-009 — Competition rules are the top authority
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (A1, A4)
- **Context:** CR-001. The rules were missing from the CR docs.
- **Decision:** Adopt `docs/RULES_SNAPSHOT.md` (rules captured 2 Nov, organizer answers recorded 25 Nov) and `docs/COMPLIANCE.md`; `AGENTS.md` §0 puts the rules above all other documents. Solo entry; submission by Sun 29 Nov 23:59 PKT. Organizer answers: pre-kickoff code allowed; LiteLLM only, key and models shared Fri 27 Nov; labelled recorded run acceptable; access code in summary acceptable; budget ~$5–10.
- **Alternatives:** fold rules into SPECS.md.
- **Consequences:** every feature traces to a criterion; re-verify rules at kickoff.

## D-010 — Unbilled dropped; start fresh
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (A2)
- **Decision:** Commitment Radar replaces Unbilled. Nothing carries over except the competition-wide rules. Any similar mechanism (recorded runs, access code, step-per-request runner, dual tool mode) is adopted only on its own merits via its own decision.
- **Alternatives:** reuse Unbilled's engineering conventions and/or its approved design direction.
- **Consequences:** new visual direction; conventions re-justified (D-016, D-036).

## D-011 — MVP scope: core + verification
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (B1, A3: 20–35 build hours)
- **Context:** CR-002; verification was the differentiator but a SHOULD.
- **Decision:** MUST = sample sources, visible agent pipeline (live and recorded), evidence-verified candidates, review queue, lifecycle with audit, deterministic risk, agent-checked verification, management overview, accuracy against labelled samples, demo controls, context investigation, Challenger, clarification drafts. SHOULD (in order) = duplicate detection, reminder drafts, risk impact notes, follow-up updates.
- **Alternatives:** follow-up updates as MUST; narrow extract-and-track MVP.
- **Consequences:** `SPECS.md` §4 and `PLAN.md` §8.

## D-012 — Positioning: promise assurance for client delivery
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (B2)
- **Context:** CR-018 (J-2, J-5; crowded meeting-assistant space).
- **Decision:** Position for a professional-services firm: what was promised to clients, who owns it, proof it happened, what's at risk this week.
- **Alternatives:** internal operations; both, client-led.
- **Consequences:** dataset (two client projects), overview headline, summary wording; commitments still carry owed-by (firm/client).

## D-013 — All data bundled as files; no runtime server writes
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (C1/D1)
- **Context:** CR-003, CR-004; Vercel Hobby is stateless.
- **Decision:** All product data is hard-coded in files in the deployed project; nothing is inserted into the product at runtime. No database or object storage. Supersedes D-008.
- **Alternatives:** per-visitor server-side sandbox in a hosted database; one shared workspace.
- **Consequences:** durable/resumable redefined as browser-held step state; server-side persistence moves to later architecture (`ARCHITECTURE.md` §16).

## D-014 — Visitor actions kept in browser storage
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (C1a)
- **Decision:** Review decisions, lifecycle changes, verification results, drafts, audit events, live-run results and the demo-clock offset are an overlay in the visitor's browser storage; "Reset demo" clears it; nothing is sent to the server.
- **Alternatives:** page-lifetime only; read-only showcase.
- **Consequences:** each judge has an isolated experience; state doesn't follow a judge across devices; storage-unavailable fallback required.

## D-015 — Single manager persona, no login
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (D2)
- **Context:** CR-004, CR-019.
- **Decision:** Every visitor acts as the Delivery Manager. Roles/permissions stay in the data model and as tested policy functions but are not shown in the UI.
- **Alternatives:** persona switcher; real sign-in.
- **Consequences:** role inconsistencies (CR-019) resolved for the MVP; multi-role model kept in `specs/09` §6 (later).

## D-016 — Recorded runs for everyone; live runs behind an access code
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (D3); organizers allow both (Q-3, Q-4)
- **Context:** CR-014, CR-017; ~$5–10 budget.
- **Decision:** Labelled recorded runs (real runs of the deployed code) are the default way to watch agents; live runs need the access code printed in the submission summary; hard per-step/per-run caps and a per-session live-run limit.
- **Alternatives:** recorded only with live for the owner; open live runs with caps.
- **Consequences:** recording procedure and re-recording rule (`specs/08` §5); "deterministic fixture mode" in the old demo doc is replaced.

## D-017 — Sample transcripts only
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (D4)
- **Decision:** Visitors cannot paste or upload text; live runs use the bundled synthetic transcripts only.
- **Alternatives:** paste behind the access code; open paste.
- **Consequences:** R-12 risk removed; upload/validation requirements move to later (`specs/01`).

## D-018 — Agent roster: Supervisor + eight specialists + single-pass Challenger
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (E1, E2)
- **Context:** CR-006, CR-008; J-1 rewards agents checking each other.
- **Decision:** Keep the eight specialists (Discovery, Classification, Ownership Resolution, Deadline Resolution, Context Investigator, Verification, Risk & Escalation, Communication Drafting) under the Supervisor, and add a Challenger that reviews every candidate once (uphold / flag / reject, no revise loop). Product copy: "a supervisor and nine specialist agents, plus deterministic engines".
- **Alternatives:** 5 agents + engines; 4 agents; Challenger with 2 revise rounds; no Challenger.
- **Consequences:** agents run per workflow trigger, never all per run (`ARCHITECTURE.md` §5–§6); boundaries in `specs/10`; Risk & Escalation and reminder drafting are SHOULD (D-042).

## D-019 — Bounded Supervisor plan, executed by code
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (E3)
- **Decision:** The Supervisor chooses from fixed options (checks, context questions, participants to resolve); code validates and executes the plan with a default-plan fallback; the plan is visible.
- **Alternatives:** free supervisor loop; no LLM planner.
- **Consequences:** D-004 holds; `specs/10` §3.1.

## D-020 — Candidates and commitments are separate records
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (F1, F3)
- **Context:** CR-005.
- **Decision:** Candidate states: pending review, needs clarification, confirmed, rejected, duplicate (+ Challenger-cleared view). Confirming creates a Commitment. "Cancelled" applies only to commitments. The old auto-confirm arrow is removed (D-002 stands).

## D-021 — Commitment lifecycle with successive done/verified states
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (F2)
- **Decision:** open → in progress / blocked → done (reported) → verified; disputed when an accepted verdict is conflicting; cancelled with reason; reopen with reason. Overdue, due soon etc. are derived flags. Full table in `specs/04`.
- **Alternatives:** completed + separate verification-status field.

## D-022 — Needs clarification
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (F4)
- **Decision:** The candidate is parked with the reviewer's question and Communication Drafting creates an unsent note to the proposed owner (or the project manager if none).

## D-023 — Unaccepted assigned requests are flagged candidates
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (F5)
- **Decision:** An assigned request without evidenced acceptance becomes a candidate flagged "acceptance not evidenced".
- **Alternatives:** observation only; unflagged candidate.

## D-024 — Fixed demo date with an advance control
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (G1)
- **Context:** CR-013; judges evaluate until mid-December.
- **Decision:** The workspace runs as of Wed 25 Nov 2026 18:00 Asia/Karachi, visibly labelled; visitors may advance it by days and reset. All date logic takes "now" as input.

## D-025 — Follow-up updates are a SHOULD
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (G2)
- **Decision:** Later meetings proposing updates to existing commitments (CR-012) is a SHOULD; T5 is in the dataset regardless.

## D-026 — Client contacts can own commitments
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (G3)
- **Decision:** Owners may be internal people/teams or client contacts; the latter are labelled "owed by client"; drafts go only to internal people.
- **Consequences:** Person, Team, Project, Client entities and owed-by/counterparty fields (CR-010).

## D-027 — Five labelled transcripts for evaluation
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (G4)
- **Decision:** T1–T5 with answer keys and traps (`docs/DATASET.md`); eval script and Accuracy panel share one matcher; prompts may not contain answer-key content.

## D-028 — Verification against a bundled mock artifact store
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (H1)
- **Decision:** The Verification agent checks completion with tools over fictional documents (versions, shares) and tickets; the manager accepts or overrides. Includes a clean case (C-02) and a conflicting case (C-03).

## D-029 — Completion criteria proposed by agents, confirmed by the reviewer
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (H2)
- **Decision:** Classification proposes 1–3 observable criteria; confirmation requires at least one. Closes O-008 for the MVP.

## D-030 — Drafts only, never sent
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (H3)
- **Decision:** Reminder/escalation drafts (SHOULD) and clarification drafts (MUST) are shown and copyable; no approval or send step exists. D-007 continues to hold.

## D-031 — Stack constrained by the rules; specifics in Phase 6
- **Date:** 2026-11-25 · **Status:** Accepted (constraints) / Open (specific choices) · **By:** owner (C2 deferred) + rules
- **Decision:** Next.js or FastAPI/Flask on Vercel Hobby, LiteLLM as the only model gateway, no database (D-013). Framework, libraries and testing tools are chosen in Phase 6. Supersedes D-006.

## D-032 — Speech-act taxonomy with orthogonal attributes
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** proposed by Claude, confirmed by owner 2026-11-25 (CR-009)
- **Decision:** Speech acts `promise, accepted_request, assigned_request, offer, intention, discussion, declined, unclear` plus `condition`, `trigger`, `acceptance` attributes; deterministic candidate rule (`ARCHITECTURE.md` §9).
- **Alternatives:** flat eight-value enum including `conditional`.

## D-033 — Deadline representation with precision
- **Date:** 2026-11-25 · **Status:** Accepted (amended by D-051: evening daypart) · **By:** proposed by Claude, confirmed by owner 2026-11-25 (CR-020)
- **Decision:** phrase, date, time, precision (datetime/daypart/date/week/none), daypart, timezone, basis, evidence, certainty; deadline-end rules for risk (morning 12:00, afternoon 17:00, end of day 23:59, date 23:59, week → Friday 23:59), all in the source timezone; only the date tool produces dates.

## D-034 — Categorical certainty, no percentages
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** proposed by Claude, confirmed by owner 2026-11-25 (DESIGN principle 7)
- **Decision:** Field certainty is High/Medium/Low with a basis and evidence.

## D-035 — Manager attestation as a labelled fallback verification method
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** proposed by Claude, confirmed by owner 2026-11-25 (CR-011)
- **Decision:** Besides artifact checks, the manager may record an attestation with a note; shown as "Verified by attestation".

## D-036 — Agent runtime works with and without native tool calling
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** proposed by Claude, confirmed by owner 2026-11-25 (L-5, Q-2: model unknown until Friday)
- **Decision:** One tool adapter with native tool calls and a strict JSON action fallback; same events either way.

## D-037 — Budget allocation and call caps
- **Date:** 2026-11-25 · **Status:** Accepted (caps amended by D-051; budget and allocation superseded by D-062) · **By:** proposed by Claude, confirmed by owner 2026-11-25 (Q-5)
- **Decision:** Caps per `specs/10` §4 (extraction ≤ 30 calls, verification ≤ 8, clarification ≤ 2, risk review ≤ 12), reset to 1.3× the Friday measurement; allocation: development 30%, evaluation 25%, recordings 10%, judges' live runs 35%; ≤ 3 live runs per session per day.

## D-038 — Challenger-rejected candidates stay visible and restorable
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** proposed by Claude, confirmed by owner 2026-11-25 (AGENTS.md "do not silently drop")

## D-039 — Duplicate detection: deterministic pre-filter, agent judgement, reviewer decides
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** proposed by Claude, confirmed by owner 2026-11-25 (CR-024)

## D-040 — Judge guide and recorded-run first entry
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** proposed by Claude, confirmed by owner 2026-11-25 (J-4; judges unguided)
- **Decision:** A "How to judge in 60 seconds" panel and "Watch the agents process a meeting" as the first call to action.

## D-041 — Layout targets 1280 px and 768 px; light mode only
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** proposed by Claude, confirmed by owner 2026-11-25 (CR-030)

## D-042 — Risk & Escalation notes and reminder drafting are SHOULD; clarification drafting is MUST
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** proposed by Claude, confirmed by owner 2026-11-25 (time budget; D-018 keeps both agents in the architecture)
- **Decision:** All eight specialists remain in the architecture; Risk & Escalation and the reminder/escalation use of Communication Drafting are built after all MUST items pass. Risk itself (deterministic) is MUST.

## D-043 — Overdue, due soon and "open" definitions
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** proposed by Claude, confirmed by owner 2026-11-25 (CR-005 item 8)
- **Decision:** Open includes disputed; overdue and due soon apply to any state except done (reported), verified and cancelled; due-soon horizon 2 days (`specs/05`, `specs/07`).

## D-044 — Retention in the competition build
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** proposed by Claude, confirmed by owner 2026-11-25 (CR-031)
- **Decision:** No server storage; browser overlay cleared by "Reset demo" or by the browser; no source deletion feature. Production retention rules stay in `specs/09` §6.

## D-045 — Next.js (App Router) + TypeScript, single app
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (Phase 6 Q1)
- **Context:** `docs/TECH_RECOMMENDATION.md` §2. Engines must run in the browser and on the server.
- **Decision:** One Next.js App Router app in strict TypeScript for UI, step endpoint, scripts and shared engines; Node.js runtime for API routes.
- **Alternatives:** FastAPI backend + separate JS frontend.
- **Consequences:** resolves O-001; one language, one deployment.

## D-046 — `openai` SDK against LiteLLM + own agent runtime; no agent framework
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (Phase 6 Q2)
- **Context:** §3–§4. Step-per-request on serverless, browser-held state, dual tool mode, exact event schema, strict caps.
- **Decision:** OpenAI-compatible client pointed at the LiteLLM base URL; in-house tool loop (native + JSON fallback), caps, validation, events; workflows as code-defined graphs.
- **Alternatives:** Vercel AI SDK; LangGraph.js; OpenAI Agents SDK; Mastra.
- **Consequences:** resolves the library part of O-002; the runtime needs thorough fake-LLM tests.

## D-047 — Tailwind CSS + copied-in Radix primitives
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (Phase 6 Q3)
- **Decision:** Tailwind for styling with CSS-variable tokens (light mode); accessible dialog/tabs/tooltip/dropdown primitives from Radix via the shadcn/ui copy-in pattern; tables, chips, evidence and agent lanes are own components.
- **Alternatives:** plain Tailwind only.

## D-048 — Luxon for dates and time zones
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner (Phase 6 Q4)
- **Decision:** Luxon under an own deterministic date normaliser; `now` always passed in (demo clock).
- **Alternatives:** date-fns v4 + tz; Temporal polyfill.

## D-049 — Remaining Phase 6 recommendations
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** proposed by Claude (`docs/TECH_RECOMMENDATION.md`), approved by owner 2026-11-25
- **Decision:** zod for all schemas; NDJSON streamed per step; browser run driver with retryable steps, no jobs/cron; `localStorage` overlay with a shared reducer for live and replay; HMAC-signed access cookie with Node `crypto`; Vercel Hobby with `maxDuration` 300 on the step route; Vitest + Playwright + tsx scripts; own run-event observability, no third-party tracing; dependency list in §1.
- **Consequences:** the dependency list in §1 is approved for installation at CP-1; any package beyond it needs a new approval (AGENTS.md §3).

## D-050 — Dataset revision for the implementation specs
- **Date:** 2026-11-25 · **Status:** Accepted (follows D-012, D-024, D-026, D-027; within the owner's instruction to write and cross-check the detailed specs) · **By:** Claude, while writing `docs/DATASET.md` v1
- **Context:** writing full transcripts showed seeded commitments lacked source evidence and some T2/T3 lines duplicated seeded commitments.
- **Decision:** add context source S-01 (Harbor Planning) and give every seed commitment an origin segment in S-00 or S-01; T3 is unprocessed in the seed (live only); C-08 becomes "brand asset pack", C-10 "data dictionary"; T2's offer becomes a mobile navigation prototype; T3's accepted request becomes a signed change request; T3-004 deliberately duplicates C-06 to exercise duplicate checks; the T1 staging-owner trap is a narrative check only (not scored); T5 update-like candidates are neutral in scoring without FR-18.
- **Consequences:** answer key has 15 key candidates; recorded runs are `rec-wf1-t1`, `rec-wf1-t2`, `rec-wf2-c02`, `rec-wf2-c03` (+ `rec-wf4` if built).

## D-051 — Reconciliation while cross-checking the implementation specs
- **Date:** 2026-11-25 · **Status:** Accepted (owner asked for the specs to be cross-checked and made conflict-free); **owner may revisit any item** · **By:** Claude
- **Context:** an independent cross-check of specs 01–18 found contradictions that needed a single answer.
- **Decision:**
  1. **Call caps (amends D-037):** hard ceilings extraction 45, verification 10, clarification 5, risk review 35 (typical extraction ≈ 15–25); 2 calls reserved per remaining step so parallel steps can't overrun; reset to 1.3 × the Friday measurement. Budget allocation unchanged.
  2. **Step failure policy:** steps are blocking (Discovery, Classification, Assemble) or degradable (all others) with defined fallbacks and a new step status `degraded` (`specs/12` §1a).
  3. **"Done without proof"** has one definition everywhere: done reported more than 1 day ago and not verified, or disputed.
  4. **"Awaiting review"** counts only `pending_review`; needs-clarification is counted separately.
  5. **Daypart `evening`** (ends 21:00) added to D-033's list.
  6. **`Project.managerPersonId`** added (Atlas P-02, Harbor P-07); draft recipient rule: internal owner → internal counterparty → project manager; escalation → team manager.
  7. **Re-verification of disputed commitments** is allowed with explicit transitions (`specs/04`).
  8. **Recorded runs** keep the originating live run ID in their header; candidate IDs derive from it.
  9. **Accuracy panel** shows the latest eval report over T1–T5 (single source of truth).
  10. **Seed** split into `seed-base.json` (authored) and generated `data/seed/seed.json`, excluded from the recording gate.
- **Consequences:** ARCHITECTURE, specs 04–18, DATASET, DESIGN, PLAN, GLOSSARY updated accordingly.

## D-052 — Visual production concept adopted for the frontend
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner
- **Context:** the owner supplied `VISUAL_PRODUCTION_CONCEPT.md`.
- **Decision:** it is the primary visual and UI/UX reference (`AGENTS.md` §0); `SPECS.md`, `ARCHITECTURE.md`, the detailed specs, `DECISIONS.md` and the competition rules stay authoritative for behaviour. Content that conflicted with the specs (uploads, Reports, Settings/search/notifications/profile, departments, priority, extra verification states, "SSI Operations" label, agent system status) was left out of the concept. Its visual direction was kept and `DESIGN.md` and `specs/15` were updated: left sidebar, indigo/violet palette with contrast-safe text shades, Inter type, 8 px spacing, 8–12 px radius, detail drawer, two-column review queue.
- **Consequences:** supersedes the earlier top-navigation layout and tokens in `specs/15`.

## D-053 — Project hooks and permission rules enforce the guardrails
- **Date:** 2026-11-25 · **Status:** Accepted · **By:** owner
- **Decision:** `.claude/settings.json` adds Claude Code hooks (implementation gate via `.claude/implementation-authorized`, release freeze via `.claude/freeze`, secret guards, dependency allow-list `.claude/hooks/allowed-deps.txt`, budget confirmation and spend log, commit gate, post-edit prompt/data checks, definition-of-done check on stop, session-start reminders), permission deny rules (push, deploy, env/secret changes, destructive commands, real env files) and Accept Edits as the default mode. Documented in `AGENTS.md` §0b.
- **Alternatives:** instructions only; a git pre-commit hook (still useful for the owner's own commits; added when the repo exists).
- **Consequences:** `server-only` and `lucide-react` are on the allow-list as the packages specs/18 already relies on (server-only import; "one icon set"); the owner can remove either. Check-based hooks are inactive until `npm run check*` scripts exist.

## D-054 — Scaffold versions and Next 16 adjustments (CP-1)
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner go-ahead ("Scaffold the app and start implementation"); details by the agent
- **Context:** `create-next-app` installed Next 16, whose guides (`node_modules/next/dist/docs`) differ from the specs written against earlier versions.
- **Decision:** Next.js 16.4.6 (App Router, Turbopack default, `cacheComponents: true`), React 19.3.0, TypeScript 5 strict with `noUncheckedIndexedAccess`, zod 4.6.7, Luxon 3.7, openai 7.65, Vitest 5.1, Playwright 1.65, tsx 4.23, Tailwind 4.3 via `@tailwindcss/postcss` (the allow-listed PostCSS plugin, not `@tailwindcss/turbopack`), Node 24.x. Route handlers do not export `dynamic` (removed under Cache Components); GET handlers that read env or cookies call `connection()`. `typecheck` runs `next typegen` first (route `LayoutProps` types). `KeyCandidate` gains `counterparty` so the counterparty accuracy in `docs/DATASET.md` §8 has a key value; agent `notes` fields accept an empty string.
- **Alternatives:** pin Next 15 (older guides, more drift from what Vercel builds by default).
- **Consequences:** `specs/12` §4, `specs/18` §1–2 and `specs/11` §5/§10 updated.

## D-055 — Budget guard split; injection flag matched by span ID in notes
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner (asked while finishing `specs/13`)
- **Context:** (1) `specs/13` §12 made `budget.ts` server-only, but the browser runner computes `allowedCalls` from the same caps (`specs/12` §4–5). (2) `specs/13` §7 marked observations as injections "matched by span", but `injectionSuspected` is one boolean per source and `notes` is free text that the prompts never asked to name spans.
- **Decision:** (1) `lib/engines/budget.ts` is isomorphic (caps and the `allowedCalls` formula); `lib/server/budget.ts` is server-only (env lowering, server checks). (2) Discovery and Classification name suspicious span IDs in `notes` (e.g. "SP-007: suspected injection"); an observation gets `injection: true` when `injectionSuspected` is true and its span ID appears in either agent's notes.
- **Alternatives:** (1) duplicate the caps in the runner. (2) a structured `injectionSpanIds` field; mark every `unclear` observation when injection is suspected.
- **Consequences:** `specs/13` §7 and §12, `specs/14` §2.2–2.3 and `specs/12` §3 updated.

## D-056 — Answer key records expected duplicates
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner
- **Context:** `specs/16` §2 reports `duplicateDetected`, but the answer key had no field saying which key candidate duplicates which commitment.
- **Decision:** `AnswerKey.duplicates: { keyId, commitmentId }[]`; T3 lists T3-K02 → C-06. The matcher reports detection as defined in `specs/16` §2.
- **Alternatives:** always report null.
- **Consequences:** `specs/11` §10, `specs/16` §2, `docs/DATASET.md` §7 and the T3 key updated; detection is reported, not scored.

## D-057 — Candidate location in step results; candidate pairs for the Challenger
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner (asked while implementing `specs/10`)
- **Context:** the context/owner/deadline inputs carried `ClassifiedSpanResult` with only a span ID, so those agents could not see which line a candidate came from; and the Challenger was to receive candidate-to-candidate duplicate pairs that no input field carried.
- **Decision:** `ClassifiedSpanResult` carries `statement: Evidence` and `speakerLabel` from the verified span. The challenge input adds `candidatePairs: [CandidateId, CandidateId][]` from `assemble`.
- **Alternatives:** send the discovery spans alongside the candidates; drop candidate-to-candidate pairs.
- **Consequences:** `specs/12` §2–3 and `specs/13` §8 updated.

## D-058 — Recorded runs served by a route
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner (asked while implementing `specs/16`)
- **Context:** `specs/16` §6 said recordings are imported at build time; Turbopack cannot import `.ndjson` directly, and the UI was built with `GET /api/recorded/<id>`.
- **Decision:** keep the route; recordings load only when played. `next.config.ts` traces `data/recorded/**` into the deployment.
- **Alternatives:** a generated JSON module imported by the client.
- **Consequences:** `specs/16` §6 updated.

## D-059 — No automated end-to-end tests
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner ("e2e is not needed for the competition")
- **Context:** `specs/17` §3 planned a Playwright suite on recorded runs; the competition does not require it and the weekend is short.
- **Decision:** drop the automated e2e suite and the Playwright dependency. The same scenarios (E1–E13) become a manual browser checklist, used for every changed journey and on the production domain before release.
- **Alternatives:** keep a small Playwright smoke test.
- **Consequences:** `AGENTS.md` §9/§12, `PLAN.md` P3-4, `docs/COMPLIANCE.md` (J-1, release gate), `specs/15` §6, `specs/17` and `specs/18` updated. The `docs/TECH_RECOMMENDATION.md` entry stays as history. Unit, integration and check-script gates are unchanged.

## D-060 — Agent identities: one-word names and avatars
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner ("Use avatars along with one word names. Update DESIGN.md rule"; "Real provenance only")
- **Context:** agents were shown only by their role label, so a manager could not easily see which agent did what; DESIGN.md ruled out agent avatars.
- **Decision:** every agent gets a unique one-word name, a one-line role and a simple avatar (line icon on a violet-tinted circle) — table in `specs/10` §1a. Records show the agents that worked on them, derived only from what the record shows (context facts, resolution fallbacks, challenge result, agent-run verifications and drafts). The bundled commitments C-01…C-10 carry no agent tags because no agent produced them. Names are display-only; `AgentId`s and prompts are unchanged.
- **Alternatives:** code + role chip without avatars; tagging bundled commitments too (rejected: invented provenance).
- **Consequences:** `DESIGN.md` §5 rule changed; `specs/10` §1a and `specs/15` §3.1, §3.2, §3.4, §3.6 updated; README agent table shows names.

## D-061 — Verify the agents locally with an open model before the organizer key
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner (chose "Local real model (Ollama)")
- **Context:** the agents had only run against a scripted model in unit tests; the owner wants to see them work with a real model before Friday.
- **Decision:** point the existing gateway settings at a local Ollama server (OpenAI-compatible endpoint) in the local env file only, and run the real workflows in the local app and `npm run eval`. No code path changes: Ollama is just another OpenAI-compatible endpoint. Local runs cost nothing and are logged in `eval/SPEND.md` as $0.
- **Limits:** results come from a small local model, not the organizer's model. They are never bundled as recordings, eval numbers or accuracy figures, and are not quoted in the README or summary. Production keeps using only the organizer gateway.
- **Alternatives:** a scripted-model mode in the app (proves plumbing only); waiting for the key.
- **Consequences:** `.env.example` documents the local setup; findings feed prompt or post-check fixes through `specs/14` / `specs/10` first.

## D-062 — Sonnet for judgement, Haiku for tool work; $25 one-off budget
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner (organizer feedback: the gateway offers Claude Sonnet 5.5 and Haiku; "$25 is the overall product budget"; chose "Split by judgement" and "Probe, one eval, recordings")
- **Context:** the budget is now known: $25 in total, a one-off cap, so the agents cannot be tuned on the key. Sonnet 5.5 costs $2/$10 per million input/output tokens, Haiku 5.5 $0.10/$0.50. Both think by default and thinking counts toward `max_tokens`.
- **Decision:** a model tier per agent (`specs/10` §4): Sonnet 5.5 for Classifier, Skeptic and Auditor; Haiku 5.5 for the other agents, via `LITELLM_MODEL` and `LITELLM_MODEL_FAST`. `max_tokens` raised so thinking cannot truncate answers (`specs/12` §8). Temperature is not re-sent to a model that rejected it. The key is used only for a probe, one eval and the four recordings, each after the owner's yes; prompt iteration happens on a local model (D-061). The eval and recordings use the same mix judges get.
- **Alternatives:** all Sonnet (~$0.45 per extraction run, ~40 judge runs of headroom); all Haiku (cheapest, weaker judgement on the hard cases).
- **Consequences:** amends D-037 (allocation now in `specs/10` §4) and resolves O-009; O-010 narrows to probing tool calling and the cost header on Friday. `AGENTS.md`, `PLAN.md`, `ARCHITECTURE.md`, `docs/RULES_SNAPSHOT.md` (Q-2, Q-5 updates), `specs/12` §8, `specs/18` §5 and `.env.example` updated.

## D-063 — Send each agent its exact output schema
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner (chose "Send generated schema")
- **Context:** the first real-model run (local qwen2.5:7b, D-061) on T1 found 0/5: Planner and Scout called their tools correctly but returned guessed key names (`speaker` for `speakerLabel`), invented `cue` values and wrong segment-ID formats, failed the repair retry and stopped the run. The prompts describe fields in words and `specs/14` said output must match "the stated schema", but no schema was ever sent. With a one-off budget (D-062) we cannot discover this kind of failure on the key.
- **Decision:** the runtime appends `specs/14` §1.6 with the agent's output schema as compact JSON Schema generated from its zod schema (key names, enums, ID formats, required fields) to every system prompt. Prompt version `p3`. The ID-pattern rule of `specs/14` §0 applies to authored prompt text; generated schemas describe structure, not dataset values.
- **Alternatives:** provider structured output (`response_format`), support through LiteLLM for Claude 5.5 and in Ollama unconfirmed; naming every field in each prompt (enums and formats easy to miss).
- **Consequences:** a few hundred extra input tokens per call (≈ $0.002 per Sonnet call); `specs/12` §8 and `specs/14` §0, §1.6 updated.

## D-064 — A malformed item is dropped, not the whole step
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner (chose "Drop the item, keep going")
- **Context:** with the schema sent (D-063), the second local T1 run passed Planner and Scout, then the Classifier returned one span with an empty title (not a commitment) and one with an omitted nullable date. Any schema error failed the whole step after one repair, so a single bad item ended the run.
- **Decision:** after a schema failure the runtime validates each element of the output's top-level arrays on its own; invalid elements are item errors (repair once, then dropped with a visible `dropped` event, the existing item fallback). Only a wrong overall shape fails the step. Omitted nullable fields default to `null`; `ClassifiedSpan.title`/`action` may be empty when the span is not a candidate.
- **Alternatives:** only relaxing those fields; keeping strict whole-step failure and testing with a larger local model.
- **Consequences:** a weak answer costs an item, not a run. Dropped items are visible in the run view and count against recall in the eval. `specs/10` §1.4, `specs/11` §5 and `specs/12` §8 updated.
- **Amendment (2026-11-26, owner: "fix the classifier"):** the longer T1 run on the local model lost two commitments the Scout had found because the Classifier wrote `"acceptance": null` for statements with no acceptance; the repair did not fix it and the items fell back to unclassified. `ClassifiedSpan.acceptance` may now be null or omitted and is read as `not_applicable` (`specs/11` §5).

## D-065 — Identical repeat tool calls are not re-run; one last chance after the tool budget
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner (chose "Dedupe + one last chance")
- **Context:** the third local T1 run (after D-064) reached the Classifier, which called the same tool with identical arguments four times, hit its tool cap, asked for another tool after the budget message and failed with `TOOL_CAP` on both attempts.
- **Decision:** an identical repeat call in the same step is answered with the repeat-call reply naming the earlier call ID, without running it or counting it. After the budget message, the first further tool request gets the last-chance reply; only a second one fails with `TOOL_CAP`. Prompt text in `specs/14` §1.7–§1.8 (still `p3`). Everything stays within the step's call cap, so cost cannot grow.
- **Alternatives:** dedupe only; keeping the strict behaviour.
- **Consequences:** `specs/10` §1.3, `specs/12` §8, `specs/14` §1.7–§1.8 updated.

## D-066 — Spend hook logs only real runs; local runs logged as $0
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner ("fix spend hook first")
- **Context:** the budget hooks matched any command that mentioned `npm run eval`, `scripts/eval.ts` or `scripts/record-run.ts` (reading or grepping a file, text in a heredoc), and the post-run hook logged the newest old report even when nothing ran — fake rows appeared in `eval/SPEND.md` several times. Local Ollama runs (D-061) were logged with an unknown cost.
- **Decision:** one shared detector (`.claude/hooks/common.py`) matches only commands that execute the eval or recorder (after removing quoted text and heredocs; leading `cd`, env assignments and `time` allowed). The pre-run guard still asks when such a command is hidden in `sh -c`, `bash -c`, `xargs` or `eval`. The post-run hook logs only a report or recording not already in the log. Eval reports record `gateway: organizer | local` (no URL); local runs go to `eval/reports/local/` (git-ignored) and are logged as $0.00, labelled local.
- **Consequences:** `specs/16` §2–§3 updated; the guard message now cites the $25 budget (D-062).

## D-067 — Single-agent test command
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner ("Is it possible to test each agent individually? … The plan right now is to make sure our plumbing works"; chose "Yes, build it")
- **Context:** the eval runs the whole chain, so one failing agent hides all later ones; locally the Classifier stalls, so Attributor, Timekeeper, Skeptic, Auditor and Scribe had never run on a real model.
- **Decision:** `npm run agent -- <agentId>` runs one agent on the configured model inside its real workflow, with every other agent answered by the scripted T1 scenario (`specs/16` §3a). It is a plumbing test, never accuracy evidence; local runs cost $0 and organizer-key runs are logged by the spend hook.
- **Alternatives:** whole-run eval only; calling the step handler directly with hand-built inputs (skips the runner and its input building).
- **Consequences:** the budget hooks' detector also matches `npm run agent` and `scripts/agent-probe.ts` (also inside a shell loop), and a Stop-hook catch-up logs background runs, which finish after the post-run hook fired; `specs/16` §3a added.
- **First results (local qwen2.5:7b, 2026-11-26):** 8 of 9 testable agents completed through the real step handler. The Classifier loops on tools it does not need and hits its call cap; the Timekeeper skipped the date tool, so its post-check dropped the items and left deadlines unresolved (safety rule held). Plumbing confirmed; the misses are judgement of the 7B model.

## D-068 — Evidence tab on Sources: the mock document store and tracker
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner ("deliveries should be tracked via tracking tools like Linear, no?"; chose "Add Evidence to Sources")
- **Context:** completion is verified against the bundled mock artifact store (D-028: six documents with versions and shares, two tracker tickets with state history), but the UI only showed it inside a verification result, so the source of completion evidence was invisible. Real integrations (Linear, a drive) stay out of the competition build (R-12, O-007).
- **Decision:** Sources gets a Meetings / Evidence tab pair. Evidence lists documents and tickets read-only, as of the demo clock (the tools' rule), labelled as fictional stand-ins for a drive and tracker, with "Cited by" links only from verification records (`specs/15` §3.5).
- **Alternatives:** a separate Evidence page in the navigation; leaving it inside verification results.
- **Consequences:** no new data or tools; `specs/15` §3.5 updated.

## D-069 — The Classifier has no tools
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner (chose "Remove its tools")
- **Context:** the Classifier's input already contains the full transcript and the spans, yet it was offered `get_segments` and `search_source`. On the local model (D-061) it wrote its whole answer plus a tool call in one response; the gateway (Ollama) kept only the tool call, so the answer was lost and the agent then looped on repeat calls until its call cap (single-agent test, D-067).
- **Decision:** the Classifier gets no tools: T 0, C 2 (the answer and one repair). Quotes are still verified by its post-check against the transcript.
- **Alternatives:** forcing the JSON action protocol for it (the model could still loop on tool requests).
- **Consequences:** no tool loop is possible; on the organizer key each extraction run saves one or two Sonnet calls. `specs/10` §3.3 updated; the WF-1 call cap (45) is unchanged.
- **Result (local qwen2.5:7b):** the Classifier completes in one call; the first full T1 run on the local model completed end to end (25 calls; 1/5 found — the Scout's recall and the Timekeeper skipping the date tool are the 7B model's limits). The fix also exposed that `ClassifiedSpanResult` still required a title for non-candidates (now aligned with D-064) and the runner's validation error now names the failing field.

## D-070 — Say what the numbers are based on; Sources grouped by role
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner ("first look on the app is kind of confusing, the numbers do not reflect what data they were based on"; after challenge, chose "Keep tracked baseline", "Watch to apply" and "presentation only")
- **Context:** the owner proposed rebuilding the baseline from recorded runs of two meetings. Challenged: the baseline already is two earlier meetings (Atlas Kickoff, Harbor Planning) plus documents and tickets; the Overview's interesting numbers come from history after extraction (done reports, blocks, verifications) that no agent produces, so re-deriving it from runs would either invent history or empty the Overview; it would also need the key and a dataset rework the day before kickoff. Live runs already persist in browser storage (D-013/D-014).
- **Decision:** presentation only. Overview gets a data-driven "Based on" strip and a "your changes" line (what this browser added, with Reset). Sources groups meetings as Baseline (already tracked), Demo runs (recorded, watch to apply) and Run live, each meeting with its processed status and time. A live-run explainer says what happens, how long, where results are kept and the budget limit. The bundled baseline stays labelled as tracked before the demo; recorded runs stay watch-to-apply.
- **Alternatives:** re-deriving the baseline from recorded runs; pre-applying T2's recorded suggestions (DATASET §6.2 option, only once the recording exists).
- **Consequences:** no dataset, answer-key or seed changes; `specs/15` §3.1 and §3.5 updated.

## D-071 — A meeting already run live offers a free replay first
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner ("re-runs of the same transcript should not consume budget"; after discussion chose "Replay first, re-run deliberate" and "Reset clears everything")
- **Context:** demo data is fixed, so a second live run of the same meeting in the same browser mostly re-buys the same result. The first run's events are already saved in the browser, but only bundled recordings could be replayed. Sharing runs between judges is not possible without server storage (D-013), which is what the committed recordings are for; and models are not deterministic, so a deliberate second run has some value.
- **Decision:** a finished live run can be replayed for free, view-only, with the recording controls (nothing re-applied, saved or sent to the model). A meeting already run live in this browser offers "Watch your run" as its primary action; "Run live again" stays available behind a confirm naming the cost. Reset keeps clearing everything, including saved runs.
- **Alternatives:** replay only (no re-runs until Reset); keeping saved runs across Reset.
- **Consequences:** `specs/15` §3.5 and §3.6 updated; budget per browser is unchanged (3 live runs a day).

## D-072 — Bold badge avatars in each agent's colour
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner ("the Agent avatars are looking very vague and easy to miss"; asked for character-style bot avatars, then chose "A: bold badges" from three original mock-ups)
- **Context:** D-060's line icons on a pale violet circle were hard to spot, especially in the 20 px stacks on Overview rows. Copying another product's avatar art was ruled out; three original styles were mocked up (bold badges, bot characters, monograms).
- **Decision:** each agent gets a solid badge in its own colour (table in `specs/10` §1a) with its role icon in white. Colours avoid the red/amber/green status hues and meet 3:1 non-text contrast against the white icon; the Engine stays a neutral outlined gear.
- **Alternatives:** original bot characters (most memorable, unreadable at stack size, needs faces); two-letter monograms (legible, says less about the role).
- **Consequences:** `specs/10` §1a, `specs/15` §3.1 and `DESIGN.md` §5 updated. Supersedes D-060's avatar look; names, roles and provenance rules unchanged.

## D-073 — Agent tags say what each agent did on this record
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner ("shouldn't it display which agent verified which on this commitment?")
- **Context:** the agent tags' tooltips (D-060) showed each agent's general role, identical on every row, so they said nothing about the commitment in front of the manager.
- **Decision:** tooltips and the drawer's "Worked on by" list show each agent's contribution to that record, built only from stored fields (statement, speech act, context facts, owner proposal, deadline proposal, challenge, agent verification, draft) — `specs/10` §1a. The general role stays in the run view and the agent table.
- **Consequences:** no data changes; `specs/10` §1a and `specs/15` §3.1, §3.4 updated.

## D-074 — Longer evaluation transcripts
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner ("our meeting notes data is too short, lets generate longer transcripts"; after challenge chose "T1–T5 only", "~25–35 lines" and "Filler + hard negatives")
- **Context:** T1–T5 had 6–9 turns, nearly every one a commitment or a trap, which read like toy data. No recordings or organizer-key eval exist yet, so nothing has to be re-recorded.
- **Decision:** T1–T5 grow to 19–28 turns each (`docs/DATASET.md` §5): greetings, status talk and discussion around every original line, which is kept verbatim and in order (request/acceptance pairs stay adjacent). Nine new labelled traps (things done during the meeting, parked wishes, "we may"/"maybe" intentions, an offer not accepted) with observations in the answer key; the 15 key candidates are unchanged. Filler avoids commitment-like statements and any hint that would resolve the ambiguous "Ali" in T3. Segment IDs were renumbered with an explicit old→new map applied to the answer keys, tests and specs. Seed version `1.1.0` (visitor overlays from 1.0.0 are discarded). Baseline meetings S-00/S-01 unchanged.
- **Alternatives:** lengthening all seven meetings; ~50–70 turns; adding new commitments.
- **Consequences:** extraction reads ~3× more text: estimated ≈ $0.30–0.35 per extraction run (≈ 60 judge runs of headroom in the $25) and runs take longer. `specs/10` §4 estimate updated.

## D-075 — Artifacts for transcript commitments
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner ("Yes, add targeted set"; after challenge: full coverage is unrealistic, most T1–T5 commitments are not yet due on the demo date)
- **Context:** the mock artifact store (A-01…A-08) was built to verify the seeded commitments. Only 3 of the 15 T1–T5 commitments had a matching artifact, and two already-due ones (T3-K03, T4-K02) had none, so verifying commitments confirmed from a live run almost always said "No completion evidence found".
- **Decision:** add four artifacts (`docs/DATASET.md` §6.3): A-09 unsigned change request sent to Elena (T3-K03 → conflicting), A-10 escalation summary shared with the team (T4-K02 → verified), A-11 ticket QA-31 for the regression run, in progress (T1-K02 → not verified), A-12 mobile navigation prototype shared with Elena (T2-K03 → verified).
- **Alternatives:** an artifact for every commitment (unrealistic; hides the honest "no evidence" state); leaving the store as it was.
- **Consequences:** no change to the scored extraction eval, prompts or budget; verification costs only when someone runs it. The tracker is a mock store, not Linear (D-028).

## D-076 — Tracker-first evidence, Linear/Jira style
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner ("in SSI we usually use Linear/Jira tools for tracking everything, so our mock data should follow the same format"; options chosen after challenge)
- **Context:** the mock store (D-028, D-075) was nine documents and three bare tickets (key, assignee, four ad-hoc states). Teams at SSI track work in Linear or Jira, so the evidence looked unlike a real workspace. Challenge raised: a ticket moved to Done is the same kind of claim as a done report, so tickets alone cannot prove completion.
- **Decision:** tickets become the primary record: Linear-style states (backlog, todo, in_progress, in_review, done, canceled), "blocked" as a label plus `blockedBy`, due date, description, comments and links to documents (`specs/11` §5, `docs/DATASET.md` §6.3). Every seeded commitment and the seven transcript commitments a team would really track get a ticket; small in-meeting promises do not. Documents stay as the linked deliverables. The Auditor starts from the ticket and treats Done or a "sent" comment as a claim to check against the linked document (`specs/14` §2.8). The UI says "issue tracker" and names Linear/Jira only in the Evidence intro; no third-party logos.
- **Alternatives:** tickets only, dropping documents (verification would rest on self-reported status); Jira-style states with a Blocked status; a ticket for every commitment.
- **Consequences:** `get_ticket` returns the richer ticket; the verification prompt changes (the WF-2 recordings, not yet made, use the new prompt; extraction prompts and the scored eval are unchanged). A-09's times move to after the T3 meeting (17:00/17:30). Seed commitment C-07's reason keeps citing A-04 (STG-114).

## D-077 — Baseline commitments link their tracker tickets
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner ("Yes, link them")
- **Context:** D-076 gave every seeded commitment a ticket, but the commitment records did not point to it: the drawer could not show it, the Auditor had to search, C-07's reason cited the internal ID "A-04", and nothing checked that commitment and ticket states agree. D-075/D-076 also changed bundled data without the seed-version bump `docs/DATASET.md` §1 requires.
- **Decision:** `Commitment.trackerRef: ArtifactId | null` (`specs/11` §5): set for C-01…C-10, null for commitments confirmed from a run (nobody has linked a ticket to a promise just made in a meeting, so the Auditor searches). The list shows the ticket key; the drawer has a Tracker panel (`specs/15` §3.3–3.4); the Auditor is given the ticket and opens it first (`specs/14` §2.8). C-07's reason and C-06/C-07's criteria name ticket keys; C-01's seed verification cites ATL-101. The data build checks project, state and assignee agreement. Seed version 1.2.0.
- **Alternatives:** a mapping kept only in the dataset doc; letting the manager link tickets in the app (not needed for the demo).
- **Consequences:** stored browser state from seed 1.1.0 is discarded once (including the owner's local test runs). Extraction prompts and the scored eval are unchanged.

## D-078 — Agent roster on Agent activity
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner ("I can't find the agents page anywhere"; "Yes, add a roster")
- **Context:** Agent activity lists runs only; with no runs in a browser (first visit, after a reset, before recordings exist) nothing on it says who the agents are. Agents otherwise appear only inside a run or as badges on records.
- **Decision:** a roster at the top of Agent activity, grouped by the workflows a visitor can start, agents in graph order with name, avatar and role, and where each workflow starts (`specs/15` §3.6). Built from the workflow graphs, so it cannot drift from what runs. Risk review (Sentinel) is not listed because the build has no way to start it.
- **Alternatives:** a separate "Agents" page in the sidebar (one more nav item); a section in the judge guide only.
- **Consequences:** presentation only; no data, prompt or budget change.

## D-079 — Agent graph with prompts and tools
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner ("create it as connected graph instead with each node mentioning the agent, clicking on a node would open up details of the agent, prompts, tool description etc.")
- **Context:** the D-078 roster was a grid of cards; it did not show how agents hand work on, and nothing in the app showed what an agent is actually told or which tools it can call.
- **Decision:** the roster becomes a graph per startable workflow (start node, steps in graph order, end node), with a details panel per agent: role, model tier, tool budget, tools with descriptions and arguments, the verbatim prompt plus the shared rules, and output fields (`specs/15` §3.6). The details are read on the server from the agent definitions, tool registry and generated prompts, so they cannot drift from what runs. The Auditor's role now reads "Checks the tracker ticket and its linked documents…" (`specs/10` §1a), matching D-076.
- **Alternatives:** a horizontal graph (does not fit beside the details panel at 1280 px); a graph library (not in the allowed dependencies, D-049); showing model names (they come from environment variables and stay private).
- **Consequences:** prompts and tool descriptions are visible to visitors; they hold no secrets and the prompt-leak scan already keeps dataset names and answers out of them. No data, prompt or budget change.

## D-080 — "Agents" page and readable prompts
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner ("'Agent Activity' now does not make sense… 'The agents' should say something cheerful like 'Meet the Agents'. The prompt and rules sections are not properly formatted")
- **Context:** since D-078/D-079 the page introduces the agents as well as listing their runs; its prompts showed as one block of raw text.
- **Decision:** the page and nav item are "Agents" (route `/activity` unchanged); the graph section is "Meet the agents"; prompts and shared rules render as formatted text (paragraphs, numbered lists, bold leading labels, mono code spans) without changing a word (`specs/15` §3.6). Other copy that pointed to "Agent activity" now says "Agents".
- **Alternatives:** "Agents & runs" (longer nav label); keeping the raw text in a code box.
- **Consequences:** presentation only.

## D-081 — Live runs as an on/off switch
- **Date:** 2026-11-26 · **Status:** Superseded by D-085 · **By:** owner ("This button is not descriptive enough, requires user to click on it to trigger the live run modal, switch it to a toggle instead")
- **Context:** the header showed a button reading "Recorded only" / "Live on (n left today)"; it did not say it was a control, opened a dialog to do anything, and once the code was entered there was no way to turn live runs off.
- **Decision:** a "Live runs" switch with its state beside it (`specs/15` §2). The access code is still required once per browser (D-016): switching on without it opens the code dialog. Switching off is a per-browser pause kept in `localStorage`; every live entry point goes through the same check and says live runs are switched off. The server's access check is unchanged.
- **Alternatives:** keeping the button with a clearer label; asking for the code inline in the header (cramped at 768 px).
- **Consequences:** presentation and client gating only; budget caps and server access checks unchanged.

## D-082 — Sidebar edge toggle; Demo Mode and judge guide at the sidebar's foot
- **Date:** 2026-11-26 · **Status:** Accepted · **By:** owner ("Move the collapse button on the edge instead of here. And bring the Demo Mode label in bottom of the sidebar, along with How to Judge button")
- **Context:** the collapse control took a full-width row at the bottom of the sidebar, and the header carried the page title, Demo Mode label, clock, live switch, reset and judge guide, wrapping to three rows at 1280 px.
- **Decision:** the collapse control is a small round button on the sidebar's right edge; the judge guide button and the Demo Mode label sit at the bottom of the sidebar (icons with tooltips when collapsed). The header keeps the title, clock, live switch and reset (`specs/15` §2).
- **Alternatives:** keeping the judge guide in the header for visibility (it is the judges' entry point; the sidebar is always on screen, so it stays one click away).
- **Consequences:** presentation only.

## D-083 — A wrong model name is its own terminal error
- **Date:** 2026-11-27 · **Status:** Accepted · **By:** owner ("fix the model error message first, then record")
- **Context:** the first live run failed at the Planner with "Live runs are unavailable". The deep health check said `LLM_AUTH`, but the key was fine: the gateway names the fast model `claude-haiku`, not `claude-haiku-5-5`, and LiteLLM answers a model the key cannot use with 401. Model-not-found errors were also mapped to the retryable `LLM_UNAVAILABLE`, so retrying would never help.
- **Decision:** new terminal code `LLM_MODEL` (`specs/12` §6): 404, a 400 naming the model, or a 401/403 whose message says the key cannot use the model or the model is unknown. It shows "The model gateway doesn't offer the model this server is set to use" (`specs/15` §8). A plain 401/403 stays `LLM_AUTH`.
- **Alternatives:** keeping one "unavailable" message; listing the gateway's models at startup (an extra call per cold start).
- **Consequences:** `lib/agents/llm.ts` changes, so it lands before the recordings (`specs/16` §4 re-record rule).

## D-084 — Back links on subpages; a Run live dialog in the header
- **Date:** 2026-11-27 · **Status:** Accepted · **By:** owner ("Pages that have subpages, have no back button"; "running a live run is hard to find… add a direct CTA that opens up the modal with the sample meetings… Make sure if Live Runs are not enabled user enables that before")
- **Context:** a meeting page and a run page had no way back except the sidebar. Running live meant finding Sources, opening a meeting and pressing Run live, so judges could miss the main way to check the agents are real.
- **Decision:** a back link above the title on `/sources/[id]` and `/activity/[runId]`; a primary "Run live" button in the header opening a dialog that first resolves live access (code, switch, or the reason it can't run), then lists T1–T5 with Run live (to the run page), Watch your run and Watch recorded (`specs/15` §2).
- **Alternatives:** a CTA on the Overview only (not reachable from other pages); starting a run straight from the header without choosing a meeting.
- **Consequences:** presentation only; live runs still go through the same access, budget and daily-limit checks.

## D-085 — Drop the Live runs switch
- **Date:** 2026-11-27 · **Status:** Accepted · **By:** owner ("lets drop the live runs button in header now, seems redundant")
- **Context:** since D-084 the Run live dialog resolves live access itself (access code, or the reason live runs can't start), so the header switch repeated it.
- **Decision:** remove the switch and its per-browser pause (`specs/15` §2). The access code is entered in the Run live dialog; the header keeps the title, Run live, the demo date and Reset.
- **Alternatives:** keeping the switch only as a status indicator.
- **Consequences:** there is no way to pause live runs in a browser any more; a stored pause from D-081 is ignored. Server access checks and budget caps are unchanged.

## D-086 — Operations visual direction
- **Date:** 2026-11-27 · **Status:** Accepted · **By:** owner ("the design is looking pale and AI Slop"; picked "B · Operations" from three mocked directions: Ledger, Operations, Petrol)
- **Context:** the concept palette (indigo and violet on cool off-white, Inter, soft 12 px cards) read as generic AI-generated styling and made the screens look pale.
- **Decision:** a crisp, high-contrast look: near-black sidebar, neutral zinc greys, white surfaces, Geist and Geist Mono, 6–8 px corners, 1 px borders, no card shadows, and one burnt-orange signal colour (`#C2410C`; the brighter `#F25C05` from the mock fails 4.5:1 with white text) for the primary action, links, selection and the review count. Violet stays only for agent-made content. Status colours move to the matching Tailwind-style red/amber/green/blue with `-text` shades at ≥ 4.5:1. `VISUAL_PRODUCTION_CONCEPT.md` (palette, type), `DESIGN.md` §5 and `specs/15` §5 updated.
- **Alternatives:** Ledger (editorial serif, warm paper, deep green); Petrol (petrol sidebar, sand background, colour-edged cards).
- **Consequences:** presentation only; layouts, behaviour and agent colours unchanged.

## D-087 — Accuracy may reuse the demo recordings
- **Date:** 2026-11-27 · **Status:** Accepted · **By:** owner ("Accuracy page is still empty, lets fill that first. Use recorded runs first before running more Transcripts")
- **Context:** the T1 and T2 demo recordings (D-071, `specs/16` §4) are real runs of the agents on the organizer gateway at `fde1dae`. Running the eval over T1–T5 would repeat those two runs and spend budget twice (≈ $0.35).
- **Decision:** the accuracy bundle scores T1 and T2 from their recordings and T3–T5 from a fresh eval report, but only when the agent code, model and prompt version are identical between the recording and the report (`specs/16` §5). Each transcript card on the Accuracy page says where its numbers came from.
- **Alternatives:** the full T1–T5 eval (simplest provenance, ≈ $0.35 more); showing recordings and eval as separate tables.
- **Consequences:** recordings are run against production through HTTP and the eval runs in process; both use the same runner, agents and gateway. A change to agent code after the recordings means re-recording or a full eval.

## D-088 — Skeleton loader instead of loading text
- **Date:** 2026-11-27 · **Status:** Accepted · **By:** owner ("during reloads I am seeing a 'Loading the demo workspace' lets replace it with an actual loader instead")
- **Context:** until the browser's saved state is read, the app showed a centred line of text, which flashed on every reload.
- **Decision:** a skeleton of the app shell and the page layout in the D-086 style, with the text kept for screen readers only (`specs/15` §7).
- **Alternatives:** a spinner (still a blank page); reading storage during server render (not possible: the state lives in the browser).
- **Consequences:** presentation only.

---

## D-089 — Budget in the sidebar, agent details behind the access code, custom dropdowns, readable review card
- **Date:** 2026-11-28 · **Status:** Accepted · **By:** owner ("Spend tracker in the nav bar bottom…", "hide the details behind a grayed-out lock that enables when live runs are enabled", "use custom ones", "content is not easily readable"; chose a visual-only lock and a tracker everyone sees)
- **Context:** judges couldn't see how much of the one-off $25 budget is left; the agent prompts were open to every visitor; the Commitments filters were native browser selects that clashed with D-086; the review card mixed answers and reasoning in one small paragraph.
- **Decision:** `GET /api/budget` returns spent and cap from the gateway (cached 60 s), shown at the bottom of the sidebar to everyone (`specs/12` §4, `specs/15` §2). The agent details panel shows tools, prompt and output greyed out behind a lock until the browser has a valid access code; presentation only, because the repo is public. One custom `Select` (Radix dropdown menu, already a dependency) replaces every native select. The review card puts each answer first with the reasoning below it, in panels (`specs/15` §3.2, §3.3, §3.6).
- **Alternatives:** a server-side lock on the prompts (pointless while the repository is public; rejected by the owner); budget only with the access code (rejected by the owner); a new select library (not needed: Radix dropdown menu is allowed under D-049).
- **Consequences:** one more server route that reads the gateway key (server-only, never echoed); visitors without the code see less of the agent design on the page; no agent, tool, engine or prompt change, so recordings and the accuracy bundle stay valid.

---

## D-090 — One row style for the sidebar foot; review card keeps its side-by-side fields
- **Date:** 2026-11-28 · **Status:** Accepted · **By:** owner ("these elements are not following a single design rule", "the side by side layout was fine… drop the left colored border")
- **Context:** after D-089 the sidebar foot mixed a bold white button, a two-line budget block and an amber pill; the review card's owner and deadline panels stacked below 1024 px and the Challenger panel had a coloured left edge.
- **Decision:** the judge guide, budget and Demo Mode are one row component styled like the nav items (`specs/15` §2); the budget's spent figure moves to the tooltip and its bar sits under the label. Owner and deadline stay side by side from 640 px as before; the Challenger panel loses its coloured edge (`specs/15` §3.2).
- **Alternatives:** keeping Demo Mode as a pill (the odd one out the owner pointed at).
- **Consequences:** presentation only.

---

## D-091 — Agent chip in review panel headers; no "side by side" label in the graph
- **Date:** 2026-11-28 · **Status:** Accepted · **By:** owner ("redesign this by Agent title", "there is a \"side by side\" text, remove that")
- **Context:** the review panels read "OWNER · by (avatar) Attributor" run together in the uppercase label; graph nodes on a shared row carried a small "side by side" label.
- **Decision:** the panel header puts the field label on the left and the agent as a chip (avatar + name, tooltip with its role) on the right; the graph shows parallel steps by layout alone (`specs/15` §3.2, §3.6).
- **Alternatives:** keeping "by" text in sentence case under the label (still crowded).
- **Consequences:** presentation only.

---

## Open decisions

| ID | Question | Status (2026-11-25) |
|---|---|---|
| O-001 | Which repository/framework hosts the MVP? | Resolved: Next.js + TypeScript (D-045); new repo |
| O-002 | Which model provider(s) and agent orchestration library? | Provider LiteLLM; library: `openai` SDK + own runtime (D-046); model chosen after the Friday probe (O-010) |
| O-003 | Competition deadline and runtime environment | Resolved: Sun 29 Nov 23:59 PKT; Vercel Hobby (D-009) |
| O-004 | Source formats for the MVP | Resolved: bundled transcripts only (D-017) |
| O-005 | Roles that confirm, assign and view | Resolved for MVP: single manager persona (D-015); later roles need SSI stakeholders |
| O-006 | Retention/privacy rules for transcripts | Not applicable to the competition build (fictional data, no server storage, D-044); needed before any real data |
| O-007 | Integrations approved for a demo | Resolved: none; mock artifact store (D-028) |
| O-008 | Acceptable completion evidence | Resolved for MVP: agent-proposed, reviewer-confirmed criteria (D-029) checked against artifacts or attestation (D-028, D-035) |
| O-009 | Exact model budget | Resolved: $25 in total, one-off (D-062) |
| O-010 | Model list and tool-calling support | Models: Claude Sonnet 5.5 and Haiku (D-062); tool calling and cost header confirmed by the Friday probe |
| O-011 | Owner confirmation of Proposed decisions D-032…D-044 | Resolved: confirmed 2026-11-25 |
| O-012 | Approval of D-049 (remaining technical recommendations and dependency list) | Resolved: approved 2026-11-25 |
