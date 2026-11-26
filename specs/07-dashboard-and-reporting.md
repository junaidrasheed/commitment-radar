# SPEC-07 — Management overview and reporting

Status: Baseline v2 (2026-11-25). Decisions: D-012 (client-delivery positioning), D-024 (demo clock).

## Goal
Answer "are we keeping our promises to clients?" in one screen, accurately.

## Headline
A plain-English sentence computed from the metrics, e.g. at the seeded demo date: "6 client promises are at risk; 2 were reported done without proof." (computed, `specs/13` §11) Shown with the demo date.

## MVP metrics (all relative to the demo clock, workspace timezone)
| Metric | Definition |
|---|---|
| Open | commitments in open, in_progress, blocked or disputed |
| Due soon | open (as defined) with deadline end within 2 days and not yet passed |
| Overdue | deadline end passed; state not done_reported, verified or cancelled |
| Done without proof | done_reported for more than 1 day and not verified, plus disputed (same as the risk flag) |
| Awaiting review | candidates in pending_review; the card also shows "+ n need clarification" (needs_clarification count) |
| Verified this week | commitments that entered verified in the 7 days up to the demo clock |
| Owed by clients | open commitments owed by client contacts |

Every metric shows its definition, date range and timezone, included states, a click-through to the filtered commitment list, and "as of" time. Counts must equal the filtered list (test).

## Sections
- At-risk client promises (risk ≥ Medium, sorted by severity then deadline) with reasons.
- Done without proof.
- Awaiting your review.
- Recently verified.
- By project; by owner (simple counts).
- Trend: only if the seed provides enough history; otherwise omitted (no fake trend).

## Acceptance criteria
- Metric counts reconcile with filtered lists.
- No ROI or savings figures.
- Empty states and definitions available.
- Advancing the demo clock updates every metric deterministically.

## Later (post-competition, retained)
Role-scoped views (team, department, executive aggregates), metric access by permission, saved views, reliable historical trends.
