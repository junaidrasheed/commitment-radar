# SPEC-03 — Owner, deadline and context resolution

Status: Baseline v2 (2026-11-25). Decisions: D-026 (external owners), D-033 (deadline representation). Agent contracts: `specs/10` §3.4–3.6.

## Goal
Resolve who is accountable, who it is owed to, and when it is due — without inventing anything.

## Ownership resolution
Inputs: candidate, speaker, explicit assignees, context facts, project team and directory (via tools).

Outputs:
- Owner: person or team ID, or unresolved.
- Basis: `speaker`, `explicit_assignment`, `accepted_assignment`, `context`.
- Counterparty (who it is owed to), if stated.
- Owed by: `firm` or `client` (client contacts may own commitments; such commitments are labelled "owed by client", D-026).
- Evidence quote and segment; certainty; ambiguity notes listing all matches.

Rules:
- Names resolve to people only through `lookup_person` / `get_project_team`.
- Several matches → unresolved with the matches listed (e.g. two people called Ali).
- Never assign a person from a job title or department ("QA will handle it") → unresolved, or the team if the directory has that team on the project.
- Do not assume the speaker is the owner when the source says otherwise.

## Deadline resolution
Representation (D-033): `{ phrase, date?, time?, precision: datetime | daypart | date | week | none, daypart?, timezone, basis: explicit | relative | inferred, evidenceId, certainty }`.

Rules:
- Preserve the original phrase.
- Only the deterministic `resolve_date` tool produces dates; relative phrases resolve against the source's start time and timezone.
- Ambiguous phrases ("next Friday" said on a Friday) → unresolved with the alternatives shown.
- No invented time of day; dayparts map to period ends only for risk calculation (`ARCHITECTURE.md` §11).
- Distinguish deadlines from meeting dates and from condition dates (conditions keep their own date).
- Display in the source timezone.

## Context investigation (FR-16)
- Runs only when the Supervisor's plan lists context questions.
- Uses earlier sources of the same project, existing commitments and the directory; every fact cites a source span or commitment.
- Example: T1 "the updated deployment checklist" → S-00 kickoff where the checklist format was agreed.

## Acceptance criteria
- Missing owner stays unresolved; ambiguous names stay unresolved with matches listed.
- Missing or ambiguous deadline stays unresolved with the reason.
- Every proposed field has evidence or an explicit unresolved reason.
- Every date shown equals a `resolve_date` output (post-check).
- Timezone preserved; reviewer can edit owner, counterparty, owed-by and deadline.
- Date normaliser unit tests: weekday names, "tomorrow morning", "end of day", "by the 27th", "next Friday" ambiguity, week precision, month boundaries, timezone.
