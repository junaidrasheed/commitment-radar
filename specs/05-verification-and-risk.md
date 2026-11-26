# SPEC-05 — Completion verification and risk

Status: Baseline v2 (2026-11-25). Decisions: D-024 (demo clock), D-028 (mock artifact store), D-029 (criteria), D-035 (attestation), D-042 (risk notes as SHOULD). Agent contracts: `specs/10` §3.8, §3.10.

## Goal
Separate "someone said it's done" from "the evidence shows it's done", and surface risk with explicit reasons.

## Completion criteria
Proposed by Classification at extraction (1–3 observable deliverables, e.g. "Revised API integration plan document shared with Daniel"); confirmed or edited by the manager when confirming the candidate. A commitment cannot be confirmed without at least one criterion.

## Verification (WF-2, MUST)
Trigger: "Verify" on a commitment in `done_reported`, or in `disputed` to re-verify (transitions in `specs/04`).

- **Method `artifact_check`:** the Verification agent searches the bundled mock artifact store (documents with versions and share history, tracker tickets) and evaluates each criterion: `met`, `not_met`, `conflicting`, `unknown`, with cited artifact IDs, versions, share events or ticket states.
- **Verdict:** `verified` (all criteria met with evidence) / `not_verified` / `conflicting` (evidence contradicts the claim, e.g. only a draft exists, or it was shared with the wrong people) / `needs_human_review`.
- **Human decision:** the manager accepts the verdict or overrides it with a reason; only then does the commitment change state (`specs/04`).
- **Method `manager_attestation`** (fallback, D-035): the manager records an attestation note; the commitment shows "Verified by attestation", visibly different from artifact-verified.
- Artifact events after the current demo clock are invisible to tools.
- Demo cases: C-02 (clean → verified) and C-03 (latest version is a v0.9 draft shared internally → conflicting).

## Verification record
commitment ID, method, verdict, per-criterion results, evidence references, rationale, run ID, decided by, decision (accepted/overridden), override reason, times.

## Risk rules (deterministic, MUST)
Evaluated against the demo clock (`ARCHITECTURE.md` §11):
| Rule | Condition | Severity |
|---|---|---|
| Overdue | deadline end passed; state not done_reported/verified/cancelled | High |
| Done without proof | done_reported and not verified for > 1 day, or disputed | High |
| No owner | owner unresolved on an open commitment | Medium |
| Blocked | state blocked | Medium |
| Due soon | deadline end within 2 days and not passed; state not done_reported/verified/cancelled | Medium |
| Condition at risk | a condition's date passed with no recorded resolution | Medium |
| Repeatedly rescheduled | ≥ 2 deadline changes | Low |

Displayed risk = highest severity triggered, with every triggered reason listed. Each reason links to the underlying field and evidence.

## Risk impact notes (SHOULD, WF-4)
Risk & Escalation writes, for up to 5 at-risk commitments, a ≤ 50-word impact note and a proposed next step, labelled "AI-written note". It never sets or changes the risk level.

## Acceptance criteria
- "Done reported" and "Verified" are distinct everywhere (states, labels, metrics).
- No `verified` state without a verification record (artifact evidence or labelled attestation).
- A conflicting verdict, once accepted, puts the commitment in `disputed` with the evidence visible.
- Advancing the demo clock changes due-soon/overdue flags exactly as the rules say (unit tests per rule and boundary).
- Risk reasons are explicit and drillable.

## Later (post-competition, retained)
Adapters that check authorized task systems, document repositories and sent-message records; configurable horizons and rules per commitment type/team.
