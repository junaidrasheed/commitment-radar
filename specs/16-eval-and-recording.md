# SPEC-16 — Evaluation and recorded runs

Status: **Implementation spec v1 (2026-11-25).** Implements FR-14 and D-016/D-027. Scoring rules: `docs/DATASET.md` §8 (authoritative). Shapes: `specs/11` §8, §10.

## 1. Shared matcher (`lib/engines/evalMatch.ts`, isomorphic)
`match(sourceId, candidates: Candidate[], observations: Observation[], key: AnswerKey) → SourceReport` implementing `docs/DATASET.md` §8. Used by the eval script **and** the Accuracy screen, so they can never disagree.

## 2. Report shapes
```
SourceReport  { sourceId, keyCount, produced, neutral, matched: { keyId, candidateId, owner: "ok"|"wrong", deadline: "ok"|"wrong",
                owedBy: "ok"|"wrong", counterparty: "ok"|"wrong"|"n/a", condition: "ok"|"wrong", trigger: "ok"|"wrong" }[],
                missed: { keyId, reason: "not_found" | "observation" | "cleared" }[], falseCandidates: CandidateId[],
                traps: { keyId, outcome: "avoided" | "failed", how: "never_proposed" | "observation" | "cleared" | null }[],
                injectionHandled: boolean | null, duplicateDetected: boolean | null, challengerCatches: int }
AccuracyReport{ sources: SourceReport[], totals: { keyCount, matched, produced, neutral, recall, precision | null,
                ownerAccuracy, deadlineAccuracy, owedByAccuracy, trapsAvoided, trapsTotal, injectionHandled, challengerCatches } }
EvalReport    { commit, promptVersion, model, gateway: "organizer" | "local", toolMode, startedAt: IsoDateTime, durationMs, runs: { sourceId, runId, status,
                llmCalls, toolCalls, estimatedCostUsd | null, steps: { id, ms, llmCalls, toolCalls, status }[] }[],
                accuracy: AccuracyReport, totalLlmCalls, totalEstimatedCostUsd | null, aborted: boolean }
```
`duplicateDetected`: null when the key has no `duplicates`; otherwise true when every listed key candidate was matched and its candidate has the commitment in `possibleDuplicates` or a Challenger issue on field `duplicate` (D-056). `challengerCatches`: cleared candidates plus produced candidates carrying `challenger_flag`, counting only those that are false candidates or sit on a trap span.
Ratios are numbers in [0, 1] rounded to 3 decimals; displayed as percentages with the counts ("13 of 15").

## 3. Eval script (`scripts/eval.ts`)
- **Command:** `npm run eval -- [--sources T1,T2,T3,T4,T5] [--max-llm-calls 240] [--tool-mode native|json] [--followups]`
- Env from `.env.local` via `tsx --env-file-if-exists`; run with `--conditions=react-server` so the server-only step handlers load outside Next. Runs WF-1 **in process** using the same step handlers as `/api/step` and the same runner and `assemble` engine; each source starts from the seed state (no overlay), with `clockNow` = the demo date.
- Stops when total LLM calls would exceed `--max-llm-calls` (default 240 = 5 runs × the 45-call extraction ceiling + margin; typical use ≈ 15–25 per run); the report is marked `aborted`.
- Writes `eval/reports/<ISO timestamp>-<sha7>.json` (`EvalReport`) and one NDJSON run log per source beside it. Reports are committed (evidence for COMPLIANCE J-1/J-3). `gateway` is `local` when `LITELLM_BASE_URL` points at this machine (localhost, 127.0.0.1, ::1; the URL itself is never written): those reports go to `eval/reports/local/` (git-ignored) and are never evidence (D-061).
- Prints one line, e.g. `recall 13/15 · precision 13/14 · owner 12/13 · deadline 12/13 · traps 11/11 · injection ok · 118 calls · ~$0.84 · 312 s`.
- Exit code non-zero if any run failed; targets are reported, not enforced (the owner decides).
- Budget: every eval on the organizer gateway spends budget — the post-run hook logs it in `eval/SPEND.md` (date, calls, estimated cost) against the allocation in `specs/10` §4 (D-062). Local runs are logged as $0.00 and labelled local. The hook logs only when the command actually ran the eval or recorder and produced a report or recording not yet in the log (D-066); a catch-up pass at the end of each agent turn (Stop hook) logs runs that were started in the background and finished after the post-run hook fired.

## 3a. Single-agent test (`scripts/agent-probe.ts`, D-067)
- **Command:** `npm run agent -- <agentId> [--commitment C-03] [--tool-mode native|json]` — a plumbing test for one agent at a time, not an eval (no accuracy numbers).
- Runs the agent's real workflow in process through the same step handlers as `/api/step`. Only the named agent calls the configured model (its tier, `specs/10` §4); every other agent in the workflow answers from the scripted T1 scenario used by the unit tests (`tests/state/t1.scenario.ts`), so a later agent can be tested even if an earlier one fails on the model.
  - Extraction agents (Planner, Scout, Classifier, Investigator, Attributor, Timekeeper, Skeptic): WF-1 on T1. For the Investigator the scripted plan adds one context question so its step runs.
  - Auditor: WF-2 on a seed commitment reported done (default C-03).
  - Scribe: WF-3 on the first candidate of a fully scripted T1 run, with a fixed clarification question.
  - Sentinel: not testable until WF-4 (SHOULD) is wired into the runner; the command says so.
- Prints the named agent's steps: attempts, tool calls with arguments, validation issues, dropped items, the final output (truncated) and its model calls and cost. Exit code non-zero if its step did not complete.
- Writes `eval/reports/[local/]agent-<ISO timestamp>-<agentId>.json` (`kind: "agent"`, `gateway`, the named agent's calls and cost, its events). The budget hooks treat it like an eval run (`eval/SPEND.md`, D-066): on the organizer key one step costs ≈ $0.001 (fast tier) to $0.02 (strong tier).

## 4. Recording script (`scripts/record-run.ts`)
- **Command:** `npm run record -- --base-url https://<domain> --workflow extraction --subject T1 --id rec-wf1-t1` (likewise `T2 → rec-wf1-t2`, `verification C-02 → rec-wf2-c02`, `C-03 → rec-wf2-c03`).
- Uses `ACCESS_CODE` from env to obtain the cookie, then drives the real runner against the **deployed production build** (same code path as the browser), starting from the seed state with the demo date.
- Writes `data/recorded/<id>.ndjson`: first line `run_header` with `runId: <rec id>`, `mode: "recorded"`, `liveRunId` (the `run-` ID used against the API), `recordedAt`, `commit` (from `/api/health` version), `model`, `toolMode`, `promptVersion`; then every event in arrival order with `t` relative to the run start and every `runId` field — in events and inside outputs (candidates, observations, update proposals) — rewritten to the `rec-` ID. Candidate IDs inside outputs keep the live run's key (`CD-<liveRunKey>-nn`, `specs/13` §7), so they stay valid and stable.
- **Refusals:** any failed step; `/api/health` version ≠ local `HEAD`; dirty working tree in `lib/agents`, `lib/tools`, `lib/engines`, `data/` (except `data/recorded`).
- After recording, regenerate the seed (`npm run seed`, writing `data/seed/seed.json`) so `docs/DATASET.md` §6.2 candidates come from `rec-wf1-t2`, then regenerate the accuracy bundle (§5).
- **Re-record** whenever prompts, tools, engines, schemas or data change after the last recording (release gate checks the header commit: no changes to those paths between it and the deployed commit, `git diff --quiet <commit> -- lib/agents lib/tools lib/engines lib/schemas data/datasets data/answer-keys`; `data/seed` and `data/recorded` are outputs and are excluded).

## 5. Accuracy bundle for the UI
Single source of truth: `npm run accuracy` copies the `accuracy` section of the latest committed eval report (the release-commit eval over T1–T5) into `data/recorded/accuracy.json` with provenance (report file, commit, model, date) and bundles its five run logs. The Accuracy screen shows this file; a unit test recomputes it from the bundled logs with the shared matcher and asserts equality with the eval report. Recorded demo runs (`rec-wf1-*`) are separate and not scored.
- **Recorded transcripts count (D-087):** `npm run accuracy -- --recorded T1:rec-wf1-t1,T2:rec-wf1-t2` takes those transcripts from their committed demo recordings instead of the eval report, so they are not run twice. Allowed only when the recording's header commit and the eval report's commit have the same agent code (`git diff --quiet <recording commit> <report commit> -- lib/agents lib/tools lib/engines lib/schemas lib/state data/datasets data/answer-keys`), the same model and the same prompt version; otherwise the script refuses. The recording file is bundled as `data/recorded/eval/<sourceId>.ndjson` like an eval log, each source is scored with the same matcher, and `accuracy.json` gains `provenance: [{ sourceId, kind: "recording" | "eval", ref, commit }]`. The eval report must cover every other transcript of T1–T5.

## 6. Replay (`lib/state/replay.ts`)
- Recorded NDJSON is served by `GET /api/recorded/<id>` (bundled files, traced into the deployment via `outputFileTracingIncludes`) and parsed on the client when played (D-058).
- `replay(events, speed)` feeds events into the same run reducer as live runs on a timer: each event's gap to the next scaled by `1/speed` (1× or 4×), then capped at 1.5 s wall time.
- Controls and reduced-motion behaviour: `specs/15` §3.6.
- When a recorded run completes, its results are applied to the overlay exactly like a live run (`specs/12` §7) and `appliedRecordedRuns` prevents applying it twice (replaying again just replays).
- Label everywhere: "Recorded run · <recordedAt date> · <model>".
