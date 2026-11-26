# SPEC-04 — Human review and lifecycle

Status: Baseline v2 (2026-11-25). Decisions: D-002, D-015, D-020, D-021, D-022, D-025.

## Goal
Let the manager turn agent-detected candidates into accountable commitments and move them through to verified completion.

## Actor
The single demo persona (Delivery Manager) performs all human actions (D-015). Every action records actor, demo-clock time and real time in the browser-local audit timeline.

## Review actions (candidate)
- **Confirm** as proposed (completion criteria must be present; the reviewer may accept the proposed ones).
- **Edit then confirm:** title, action, owner, counterparty, owed-by, deadline, condition, completion criteria. Edits record before/after values.
- **Reject** with a reason (required).
- **Needs clarification:** the reviewer writes a question; WF-3 drafts an unsent note (recipient rule in `specs/06`: internal owner, else internal counterparty, else project manager); the candidate is parked (D-022).
- **Mark duplicate** of an existing commitment (SHOULD with FR-19; available manually in MUST).
- **Restore** a Challenger-cleared candidate to the queue.

Confirmation requires seeing the quote and the owner/deadline evidence on the same card (no extra clicks).

## Candidate states
`pending_review`, `needs_clarification`, `confirmed`, `rejected`, `duplicate`, `cleared` (Challenger rejections; shown in their own list and restorable). Transitions in `ARCHITECTURE.md` §8.1. No automatic confirmation.

## Commitment states
`open`, `in_progress`, `blocked`, `done_reported`, `verified`, `disputed`, `cancelled` (D-021).

| From | To | Who / trigger | Requirement |
|---|---|---|---|
| (candidate confirmed) | open | manager | completion criteria present |
| open | in_progress | manager | — |
| open, in_progress | blocked | manager | blocker reason |
| blocked | in_progress | manager | — |
| open, in_progress, blocked | done_reported | manager (recording the owner's report) | who reported, note |
| done_reported | verified | manager accepts a `verified` verdict, or records an attestation | verification record |
| done_reported | disputed | manager accepts a `conflicting` verdict | verification record |
| done_reported | in_progress | manager accepts a `not_verified` verdict | verification record |
| disputed | in_progress | manager resolves as not done, or accepts a `not_verified` re-verification verdict | reason (for a verdict: "Verification found no completion evidence", `specs/13` §9) |
| disputed | verified | manager accepts a `verified` re-verification verdict, or records an attestation | verification record |
| disputed | disputed (no change) | manager accepts another `conflicting` verdict | verification record added |
| verified | in_progress | manager reopens | reason |
| open, in_progress, blocked, disputed | cancelled | manager | reason |

- Overdue, due soon, no owner, conditional, acceptance not evidenced and done without proof are **derived flags**, not states.
- Owner and deadline changes on a commitment require a reason and are audited; each deadline change increments the reschedule count used by risk.
- Invalid transitions are rejected by the lifecycle engine with a message.

## Follow-up updates (SHOULD, FR-18, D-025)
When a follow-up source is processed, Classification proposes updates to existing commitments: `progress`, `completion_claim` (→ done_reported, then verification), `reschedule` (→ deadline change with the new evidence), `blocker`, `cancellation`. Each is reviewed like a candidate (accept / reject); nothing changes automatically. Demo: T5.

## Acceptance criteria
- The manager can confirm, edit, reject, request clarification, mark duplicate and restore.
- All transitions are validated by the lifecycle engine (unit-tested for every allowed and a sample of disallowed transitions).
- The audit timeline records actor, time, action, changed fields and reason.
- Overview and lists update immediately after a change; reset restores the seed.
