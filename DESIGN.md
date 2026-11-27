# DESIGN.md — Product and UX direction

Status: **Baseline v2 (2026-11-25).** Visual direction is new for Commitment Radar (nothing reused from Unbilled, D-010); tokens, routes and components are specified in `specs/15`.

## 1. Design intent

Commitment Radar should feel like a calm, trustworthy operations product — not an AI toy.

The judges are SSI upper management opening the app unguided. The UI explains business outcomes first and exposes agent detail on demand.

Core message:

> Know what you promised your clients, who owns it, when it's due — and whether it actually happened.

## 2. UX principles
1. **Business language first:** "Client promises at risk", not "failed agent tasks".
2. **Evidence over confidence theatre:** the exact source passage or artifact is always one glance away.
3. **Clear certainty levels:** suggested, confirmed, unresolved, done (reported), verified, disputed.
4. **Progressive disclosure:** overview first; agent activity and technical detail on demand.
5. **Human control:** agents propose; the manager decides; nothing is ever sent.
6. **Low-friction review:** confirm, edit, reject, clarify from one card.
7. **No false precision:** categorical certainty (High/Medium/Low) with its basis; no percentages; no ROI claims.
8. **Honest demo:** recorded runs, the demo date and fictional data are always labelled.
9. **Accessible by default:** keyboard support, readable contrast, visible focus, semantic labels, reduced motion respected.

## 3. Information architecture

Application shell (D-052, `VISUAL_PRODUCTION_CONCEPT.md` §3): persistent **left sidebar** (240 px expanded, ~68 px collapsed), compact top header, flexible main area.

Sidebar:
- Brand: Commitment Radar logo and name; the workspace name "Kestrel Point Consulting" in full (the header's "Demo Mode" pill marks the data as fictional).
- Navigation: **Overview** · **Commitments** · **Review queue** (badge with count) · **Sources** · **Agents** · **Accuracy**. Selected item: subtle indigo background, strong text, small indicator.

Top header (always visible):
- Current page title or breadcrumb.
- **Demo date chip** ("As of Wed 25 Nov 2026, 18:00 PKT") with "Advance 1 day / 3 days" and "Back to demo date".
- **Run live** button: opens a dialog listing the evaluation meetings, each with Run live; it asks for the access code first when needed.
- **Live runs** switch: on/off with its state beside it (n left today / off · recorded only / unavailable); switching on asks for the access code the first time.
- **Reset demo**.
- Sidebar bottom: **How to judge in 60 seconds** (opens the guide) and the **Demo Mode** label; the collapse control sits on the sidebar's edge.

Later sections (post-competition): Teams & ownership, Integrations, Reports, Settings.

## 4. Key screens

### 4.1 Overview
Purpose: answer "Are we keeping our promises to clients?"
- Headline sentence (at the seeded demo date: "6 client promises are at risk; 2 were reported done without proof").
- Metric cards: Open, Due soon, Overdue, Done without proof, Awaiting review, Verified this week, Owed by clients — each with definition tooltip and click-through.
- At-risk client promises (with reasons), Done without proof, Awaiting your review, Recently verified.
- Primary call to action for first-time visitors: "Watch the agents process a meeting" (recorded run of T1).
- No trend chart unless enough seeded history exists.

### 4.2 Review queue
Each candidate card shows, without extra clicks:
- Title and action; "Suggested by agents" label.
- Exact quote with speaker and a link to the highlighted span.
- Classification (speech act) and attributes: condition, trigger, acceptance.
- Proposed owner, counterparty, owed-by, with evidence and certainty; unresolved fields shown as "Unresolved — <reason>" (e.g. "'Ali' matches 2 people").
- Proposed deadline: original phrase, normalised value, precision, timezone, evidence.
- Proposed completion criteria (editable).
- Challenger verdict ("Upheld" / "Flagged: …") with its evidence.
- Possible duplicates (SHOULD).
Actions: Confirm · Edit & confirm · Reject (reason) · Needs clarification (question → draft) · Mark duplicate.
Below the queue: **Cleared by the Challenger** (struck items with reason; "Restore") and a link to observations per source.

### 4.3 Commitments list
Columns: Commitment · Owner (with "client" tag) · Project/client · Due (phrase on hover) · State · Risk · Source.
Filters: state, owner, project, owed-by, risk, flag (overdue, due soon, no owner, done without proof).
Default sort: risk severity, then deadline.

### 4.4 Commitment detail
- Summary, state, risk with every reason.
- Owner, counterparty and deadline with provenance ("said by Omar in Weekly Client Delivery Review, 24 Nov").
- Completion criteria.
- Evidence excerpts (source spans).
- Actions valid for the current state (lifecycle engine decides which are enabled).
- Verification: "Verify" button, latest verdict with per-criterion results and cited artifacts, Accept / Override.
- Drafts (clarification, reminder).
- Timeline (audit events) and the agent runs that touched it (collapsible).
The UI always distinguishes what was said in the source from what the system inferred.

### 4.5 Sources
Library: title, project, date/time, participants, processing status for this visitor, counts, "Demo data". Detail: full transcript with highlighted evidence spans, observations alongside, "Process meeting" (recorded or live).

### 4.6 Agents
- "Meet the agents": who the agents are, as a connected graph per workflow in the order they run; clicking an agent shows its prompt, tools and limits, so the page explains itself before any run exists.
- Run list (workflow, subject, mode badge "Recorded · date · model" or "Live", status, calls).
- Run view: Supervisor's plan at top; one lane per agent with state; readable feed of events; expandable tool calls with argument/result summaries; handoffs; failures with Retry; replay controls for recorded runs.
- Example feed lines: "Discovery found 9 possible statements", "Ownership: 'Ali' matches 2 people — left unresolved", "Challenger rejected 1: withdrawn later in the meeting", "Ignored an instruction found inside the transcript".

### 4.7 Accuracy
Recall, precision, owner/deadline accuracy, traps avoided, injection handled, Challenger effect — from the latest evaluation run over T1–T5 (`specs/16` §5) — plus the per-transcript answer key with every miss and false candidate listed. Explains what the numbers mean in one paragraph.

### 4.8 Judge guide
A short overlay/panel: what the product does (2 sentences), a 5-step path (watch the recorded run → review a candidate → verify C-02 and C-03 → advance the clock → check accuracy), where the agents are, and that all data is fictional.

## 5. Visual direction
`VISUAL_PRODUCTION_CONCEPT.md` is the primary visual reference (AGENTS.md §0); exact tokens are in `specs/15` §5.
- Professional enterprise SaaS; light-first; deep navy primary with an indigo accent and a soft violet secondary accent used sparingly.
- Inter (or Geist Sans) type; compact hierarchy (page 26–30 px, section 16–19 px, body 13–14 px, tables 13 px, metadata 11–12 px); tabular numerals for dates and counts.
- 8 px spacing system; 8–12 px corner radius; subtle borders and restrained shadows.
- Commitment detail opens in a right-side drawer on desktop; the review queue is a two-column list + detail layout.
- Status chips always text + icon + colour (never colour alone).
- Evidence quotes visually distinct (quote styling with highlighted span).
- Dense but breathable tables.
- Avoid gradients, glow, sparkles, animated dashboards, chat boxes as the main screen.
- Agents have a one-word name and a bold avatar — a solid badge in the agent's own colour with a white role icon, no faces or illustrations — so a manager can see at a glance which agent did what (D-060, D-072, `specs/10` §1a). Agent colours avoid the red/amber/green status hues. Avatars always come with the name or an accessible label; they never stand alone as the only cue.
- Light mode only for the competition build.

## 6. Status language
Candidate states:
- **Suggested** (pending review) — found by agents, awaiting the manager.
- **Needs clarification** — parked with a question.
- **Rejected**, **Duplicate**, **Cleared by Challenger**.

Commitment states:
- **Open** — confirmed, not started.
- **In progress**.
- **Blocked** — blocker recorded.
- **Done (reported)** — someone says it's done; not yet verified (flagged "Done without proof" after 1 day).
- **Verified** — verification record with artifact evidence (or "Verified by attestation").
- **Disputed** — evidence conflicts with the done report.
- **Cancelled** — called off, with reason.

Derived flags (badges, not states): **Overdue**, **Due soon**, **No owner**, **Conditional**, **Acceptance not evidenced**, **Owed by client**, **Done without proof**.

## 7. Empty, loading and error states
- Nothing processed yet: explain and offer the recorded T1 run.
- Processing: stage-by-stage progress; navigation allowed; reload keeps completed steps.
- Partial failure: completed and failed steps shown separately with Retry.
- No candidates: "No commitment-like statements were found", with the observations.
- Live unavailable (no code, budget or key problem): "Live runs are unavailable right now. Recorded runs still work."
- No evidence found: "No completion evidence found" — never "Not completed".
- Browser storage unavailable: "Your changes will last only for this visit."

## 8. Responsive behaviour
Targets: 1280 px (primary) and 768 px (tablet). At tablet width the sidebar collapses, dashboard columns reduce, tables are condensed or become stacked cards (no horizontal page scroll), drawers become full-screen, the review queue shows list then detail; evidence stays readable; actions stay prominent; agent lanes collapse to a single feed. Below 768 px the app stays usable (compact navigation, stacked cards, full-screen detail) but is not a target.

## 9. Demo experience
- Landing → headline → "Watch the agents process a meeting" (recorded T1) → candidates appear in the review queue.
- Seeded workspace (see `docs/DATASET.md`) contains: a clear promise, a conditional promise, a trigger-based promise, an intention trap, an ambiguous owner, a job-title-only owner, a client-owed commitment, an overdue item, a blocked item, a clean verification case (C-02), a conflicting verification case (C-03), an attestation example, a prompt-injection line (T4), and a follow-up meeting (T5).
- Advancing the demo clock shows due-soon items becoming overdue.
- The whole guided path fits in under five minutes; every step works without a model key.
