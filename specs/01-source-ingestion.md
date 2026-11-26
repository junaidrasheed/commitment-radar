# SPEC-01 — Sources and ingestion

Status: Baseline v2 (2026-11-25). Decisions: D-013 (bundled data), D-017 (samples only).

## Goal
Provide the meeting transcripts the agents work on, with enough provenance that every extracted item traces to an exact span.

## Competition scope (MUST)
- Sources are bundled synthetic transcripts defined in `docs/DATASET.md`: context-only S-00 and S-01 (searchable and viewable, not processable, not scored) and T1–T5 (processable; the evaluation set). There is no paste, upload or connector.
- Each source has: id, workspace_id, project_id, title, source_type `meeting_transcript`, started_at, timezone, participants (person IDs where known, display labels otherwise), is_follow_up_of, checksum, visibility (`project`).
- Segmentation is done at build time (`npm run data`, `specs/18`), not at runtime: one segment per speaker turn, stable IDs (`<sourceId>-<3-digit ordinal>`), speaker label, speaker person ID where the label resolves unambiguously, start/end offsets into the canonical source text (`specs/11` §3).
- Source library shows: title, project, date/time with timezone, participants, processing status for this visitor (`not processed`, `processed (recorded)`, `processed (live)`, `failed`, `context only`), number of candidates and observations, and a "Demo data" label.
- Source detail shows the full transcript with segment anchors so evidence links can scroll to and highlight the exact span; observations are listed beside the transcript.
- "Process meeting" starts WF-1: recorded run if one is bundled for that source, or live run with the access code.
- Processing the same source twice in one visitor session: the new run's candidates are shown as a new run; the duplicate pre-filter links them to earlier candidates/commitments (FR-19, SHOULD); without FR-19 the UI warns "This source was already processed in your session" before a second live run.

## Requirements
- Source text is untrusted content (it contains a planted prompt injection in T4).
- Checksums computed at build time; a test asserts segment offsets reproduce each segment's text exactly.
- No source content is logged on the server.

## Data
Source and SourceSegment as in `ARCHITECTURE.md` §7.

## Acceptance criteria
- Every segment has a stable ID and offsets that reproduce its text (test).
- A visitor can open any source, see its metadata and full text, and start processing it.
- Evidence links from candidates open the source at the highlighted span.
- There is no path in the UI or API that accepts visitor-supplied source text (test: the step endpoint rejects unknown source IDs and any text field).

## Later (post-competition, retained)
- Paste and upload of transcripts and documents by authorized users; configurable size and allowed types; content-based type detection (not client MIME alone); safe extraction; malware scanning where available.
- Metadata entry (title, date/time, timezone, participants), visibility and retention explained before submission.
- Checksum/identity-based idempotent ingestion per tenant; extraction errors recorded with safe retry.
- Unauthorized users cannot retrieve sources or segments; retention period and maximum size approved by policy.
- Email, calendar transcript, Teams/Slack connectors.
