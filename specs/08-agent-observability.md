# SPEC-08 — Agent observability, recorded runs and audit

Status: Baseline v2 (2026-11-25). Decisions: D-014, D-016.

## Goal
Make agent collaboration inspectable for judges and every action auditable for the manager.

## Run and step fields
Run: ID, correlation ID, workflow, mode (`live`/`recorded`), subject (source or commitment), plan summary, status, start/end, model, tool mode, LLM/tool call counts, estimated cost where available.
Step: agent, status, attempt, inputs summary, output, error code and category (retryable / terminal / needs human), prompt and schema version, duration, call counts.

## Events
Full list and fields in `specs/11` §8: `run_header`, `step_started`, `plan`, `llm_call`, `tool_called` (name, argument summary), `tool_result` (result summary), `validation_failed`, `dropped` (item and reason), `note` (e.g. injection ignored, default plan, degraded step), `handoff`, `output`, `step_failed`, `step_completed`, `run_completed`, `run_failed`. Summaries ≤ 200 characters; no secrets; source text only as short quotes already shown as evidence.

## UI
- Agent activity: one lane or row per agent with live state (waiting, working, done, failed), the Supervisor's plan at the top, a readable feed ("Discovery found 9 possible statements", "Classification marked 2 as intentions", "Ownership: 'Ali' matches 2 people — left unresolved", "Challenger rejected 1: withdrawn later in the meeting"), expandable tool calls and handoffs.
- Failed steps show the error, a Retry action and keep everything completed.
- Business screens link to the run that produced each item ("Found by run … · Challenger: upheld").

## Recorded runs (D-016)
- Produced from real runs of the deployed code; stored as event logs with a header (recorded at, commit, model, tool mode, durations, call counts); bundled with the app.
- Replayed through the same UI and state code as live runs, with play/pause/skip and speed controls; reduced-motion users get the final state with a "Play" option.
- Always labelled "Recorded run · <date> · <model>" wherever recorded output is shown.
- Re-recorded whenever prompts, tools, engines or data change; the release gate checks the recording's commit against the deployed one.
- A finished live run offers "Download run log".

## Audit timeline
Browser-local, append-only from the app's perspective: run started/completed, candidate created/cleared/restored, confirmation, rejection, edits (before/after), clarification, state transitions, verification decisions and overrides, drafts created/edited/discarded, demo clock changes, reset. Each entry: actor (manager, agent, system), demo-clock time, real time, subject, reason.

## Do not expose
Chain-of-thought; keys, tokens, access codes; server internals or stack traces.

## Acceptance criteria
- Every workflow run has an ID and visible steps; failed steps are visible and retryable.
- Recorded runs are labelled everywhere and match a real run (header checked).
- Human actions appear in the audit timeline.
- Server logs contain only error codes and IDs (test/inspection).

## Later (post-competition, retained)
Server-side trace store with permission-protected, redacted technical traces; cross-tenant protection; audit of sensitive reads.
