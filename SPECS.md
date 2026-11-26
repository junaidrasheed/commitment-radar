# SPECS.md — Product requirements index

Status: **Baseline v2 (2026-11-25)** — consolidated after the owner's decisions recorded in `DECISIONS.md` D-009…D-044 and the review in `docs/SPEC_REVIEW_2026-11-25.md`. Competition rules (`docs/RULES_SNAPSHOT.md`) override anything here.

## 1. Product summary

Commitment Radar is **promise assurance for client delivery** at a professional-services firm. It reads client and delivery meeting transcripts, finds the commitments people made, establishes who owns each one and when it is due, has a skeptic agent challenge every candidate, asks a manager to confirm, then tracks each commitment through to **verified** completion by checking evidence in the firm's (mock) document and task systems. Management sees which client promises are at risk this week and which were claimed done without proof.

It is not a meeting summariser or a task manager: the differentiator is evidence, a challenge step, and verification of fulfilment.

**Competition build:** a live, public, login-free demo on Vercel. All data is fictional and bundled with the app; each visitor's actions stay in their own browser (D-013, D-014). The demo runs on a labelled demo date that the visitor can advance (D-024).

## 2. Users

### 2.1 Competition build
- **Delivery manager (single persona, D-015):** reviews candidates, manages commitments, triggers verification, reads the overview. Every visitor acts as this persona; there is no login.
- **Judge / evaluator:** opens the URL unguided; needs a 60-second path to understand the product and see agents work (FR-15).

### 2.2 Later (post-competition, retained requirements)
- Employee / contributor: reviews commitments assigned to them and updates progress.
- Project or department manager: reviews team commitments, resolves ownership, handles risks.
- Operations / executive viewer: monitors cross-team health and escalations (aggregates; does not automatically see every transcript).
- Workspace administrator: users, access, sources, policies, integrations.

Roles and access must be validated with SSI stakeholders before any production use.

## 3. Core user journeys (competition build)

| ID | Journey | Priority |
|---|---|---|
| UJ-1 | **Understand in 60 seconds.** Land on the overview → headline ("client promises at risk this week") → judge guide → "Watch the agents work" plays a labelled recorded run | MUST |
| UJ-2 | **Process a meeting.** Pick a sample transcript → watch the extraction workflow (recorded, or live with the access code) → candidates appear in the review queue | MUST |
| UJ-3 | **Review a candidate.** See the exact quote, classification, proposed owner and deadline with their evidence, proposed completion criteria and the Challenger's verdict → confirm / edit and confirm / reject / needs clarification | MUST |
| UJ-4 | **Track a commitment.** Commitment list and detail: owner, due date, state, risk reasons, evidence, timeline; update state (in progress, blocked, done) | MUST |
| UJ-5 | **Verify completion.** Mark a commitment done → run verification → see the Verification agent's verdict with cited artifacts → accept or override | MUST |
| UJ-6 | **Watch risk change over time.** Advance the demo clock → due-soon and overdue flags and risk reasons update deterministically | MUST |
| UJ-7 | **Check accuracy.** Accuracy panel: extraction results vs the labelled answer key, misses and false candidates listed honestly | MUST |
| UJ-8 | **Reset.** Reset the demo to the seeded state | MUST |
| UJ-9 | **Draft follow-ups.** Reminder drafts for at-risk commitments (never sent); risk impact notes | SHOULD |
| UJ-10 | **Process a follow-up meeting.** A later meeting proposes updates (progress, completion claim, reschedule, cancellation) to existing commitments for review | SHOULD |

## 4. Functional requirements

Priority tags: **M** = MUST, **S** = SHOULD, **C** = COULD, **L** = later (post-competition, retained). Criterion tags refer to `docs/RULES_SNAPSHOT.md`.

| ID | Requirement | Priority | Serves | Detail |
|---|---|---|---|---|
| FR-01 | **Source library.** Bundled synthetic transcripts with metadata (title, date/time, timezone, participants, project); segmented with stable IDs and offsets. Visitors select a source; they cannot paste or upload (D-017) | M | J-1, R-12 | `specs/01` |
| FR-02 | **Commitment discovery.** Find every span that may express an obligation, with exact quote and segment reference | M | J-1 | `specs/02` |
| FR-03 | **Classification.** Speech act plus condition, trigger and acceptance attributes; action summary; proposed completion criteria | M | J-1 | `specs/02` |
| FR-04 | **Ownership resolution.** Propose an owner (internal or client contact) only with evidence, via the directory tool; otherwise unresolved | M | J-1 | `specs/03` |
| FR-05 | **Deadline resolution.** Extract and normalise deadlines with deterministic date code; preserve the phrase, precision and timezone; never invent | M | J-1 | `specs/03` |
| FR-06 | **Human review.** Confirm, edit and confirm, reject with reason, needs clarification (with drafted question), mark duplicate | M | J-1, J-5 | `specs/04` |
| FR-07 | **Tracking and lifecycle.** Commitment list, filters, detail, timeline; state transitions validated by code | M | J-1, J-5 | `specs/04` |
| FR-08 | **Verification.** Verification agent checks completion claims against the bundled mock artifact store; verdict with cited evidence; manager accepts or overrides | M | J-1, J-2 | `specs/05` |
| FR-09 | **Risk detection.** Deterministic, explainable risk flags relative to the demo clock | M | J-5 | `specs/05` |
| FR-10 | **Drafts.** Clarification drafts (M, for FR-06); reminder/escalation drafts for at-risk commitments (S). Drafts are never sent (D-030) | M / S | J-5 | `specs/06` |
| FR-11 | **Management overview.** Headline, defined metrics with drill-down, at-risk client promises, done-without-proof list | M | J-5, J-4 | `specs/07` |
| FR-12 | **Agent transparency.** Live and recorded runs show the plan, each agent's steps, tool calls, handoffs, failures and concise rationale; no chain-of-thought or secrets | M | J-1, R-15 | `specs/08` |
| FR-13 | **Audit.** Every material human, agent and system action is recorded in the (browser-local) audit timeline | M | J-3 | `specs/08` |
| FR-14 | **Accuracy and evaluation.** Labelled answer key for 5 transcripts; eval script; in-app accuracy panel using the same matcher | M | J-1, J-3 | `specs/02` §9, `docs/DATASET.md` |
| FR-15 | **Demo controls.** Demo clock (labelled; advance; reset), "Reset demo", access code entry for live runs, judge guide, "Recorded run" labels | M | J-4, R-34 | `DESIGN.md` §9 |
| FR-16 | **Context investigation.** Resolve references ("the checklist", "same as last week") using earlier sources, existing commitments and the directory | M | J-1 | `specs/03` |
| FR-17 | **Challenge.** Challenger agent reviews every candidate once: uphold / reject / flag for human, with evidence | M | J-1 | `specs/02` |
| FR-18 | **Follow-up updates.** Later meetings propose updates to existing commitments | S | J-1, J-5 | `specs/04` ("Follow-up updates") |
| FR-19 | **Duplicate detection.** Deterministic pre-filter plus agent judgement; reviewer decides | S | J-3 | `specs/02` |
| FR-20 | **Risk impact notes.** Risk & Escalation agent writes a labelled one-paragraph impact note and proposed next step for at-risk commitments | S | J-1 | `specs/05` |
| FR-21 | Real sources (email, calendar, Teams/Slack), connectors, real sending with approval, authentication, roles, multi-tenant, server persistence, retention policies | L | — | `ARCHITECTURE.md` §16 |

## 5. Non-functional requirements
- Evidence provenance for every candidate; quotes verified against the stored source by code.
- Agents never invent owners, dates, quotes or completion evidence; unknown stays unknown.
- Deterministic code for dates, state transitions, risk, metrics, deduplication enforcement, caps.
- Structured, schema-validated agent outputs; invalid output is retried once, then fails visibly.
- Agent runtime works with and without native tool calling (L-5).
- Hard model-call caps per step and per run; budget tracked (L-4).
- No server-side writes; bundled data is never trusted from the client (D-013).
- Workspace (tenant) ID on every record, even with one workspace.
- Accessible (keyboard, contrast, labels, reduced motion); works at 1280 px and 768 px.
- Redacted observability: no secrets or prompts in server logs.
- The app is fully demonstrable without a model key (recorded runs).

## 6. Explicit non-goals for the competition build
- Task/project management replacement.
- Employee performance scoring, HR decisions, attrition prediction.
- Sending any message (email, chat, client communication).
- Access to company email/chat systems or any real data.
- Automatic confirmation of candidates.
- General-purpose chatbot.
- Unvalidated analytics or ROI claims.
- Free-text paste or file upload by visitors.
- Login, multiple roles in the UI, multi-tenant administration.

## 7. Detailed specifications
| Spec | Scope | Status |
|---|---|---|
| `specs/01-source-ingestion.md` | Bundled sources, segmentation, provenance | Baseline v2 |
| `specs/02-commitment-extraction.md` | Discovery, classification, challenge, duplicates, eval matching | Baseline v2 |
| `specs/03-owner-deadline-resolution.md` | Ownership, deadlines, context investigation | Baseline v2 |
| `specs/04-review-and-lifecycle.md` | Review actions, candidate and commitment states, follow-up updates | Baseline v2 |
| `specs/05-verification-and-risk.md` | Verification, risk rules, impact notes | Baseline v2 |
| `specs/06-reminders-and-approvals.md` | Clarification and reminder drafts | Baseline v2 |
| `specs/07-dashboard-and-reporting.md` | Overview and metrics | Baseline v2 |
| `specs/08-agent-observability.md` | Run events, timeline, recorded runs, audit | Baseline v2 |
| `specs/09-security-and-permissions.md` | Secrets, access code, untrusted content, later-stage permissions | Baseline v2 |
| `specs/10-agent-contracts.md` | Every agent's scope, tools, schemas, caps, failures | Baseline v2 |
| `specs/11-schemas.md` | Field names, types, enums, events (wins on shape) | Implementation v1 |
| `specs/12-api-and-runtime.md` | Workflow graphs, step inputs/outputs, HTTP API, run driver, runtime, error codes | Implementation v1 |
| `specs/13-engines.md` | Quote verifier, date normaliser, directory, candidate rule, plan, assemble, dedupe, lifecycle, risk, metrics | Implementation v1 |
| `specs/14-prompts.md` | Prompt text for every agent | Implementation v1 |
| `specs/15-ui.md` | Routes, screens, components, copy, tokens, accessibility | Implementation v1 |
| `specs/16-eval-and-recording.md` | Matcher, eval script, recordings, replay, accuracy bundle | Implementation v1 |
| `specs/17-testing.md` | Unit, check scripts, browser checklist, live eval, manual checks | Implementation v1 |
| `specs/18-repo-and-ops.md` | Bootstrap, layout, scripts, conventions, env, Vercel, release, operations | Implementation v1 |
| `docs/DATASET.md` | Workspace, full transcripts, seed, artifacts, answer key, scoring | Implementation v1 |

## 8. Acceptance principles
- No candidate without a source and a verified evidence span.
- No invented owner or deadline.
- No automatic confirmation.
- No "verified" without a verification record citing an artifact or a labelled manager attestation.
- Nothing is ever sent.
- No metric without a definition and drill-down.
- Every material state change is in the audit timeline.
- Every agent output shown to the user came from a real run (live or recorded), never hard-coded.

## 9. Submission requirements (from `docs/RULES_SNAPSHOT.md`)
- Public GitHub repo with README: what it is, agent diagram, how to run, "all data is fictional", how to judge in 60 seconds.
- Short production `.vercel.app` URL with no login wall.
- Summary ≤ 600 characters, including the live-run access code (Q-4).
- App stays live and within budget until results (mid-December); recorded runs keep the demo working without the key.
