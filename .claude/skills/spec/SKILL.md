---
name: spec
description: Implement one spec file from specs/ (by number like "5" or "05", or a partial name like "ui", "owner deadline", "agent contracts"), following this repo's spec-first rules, guardrails and definition of done. Use when the user types /spec <number or name>.
argument-hint: <spec number or partial name>
---

# /spec — implement a spec from `specs/`

Argument: `$ARGUMENTS`

## 1. Resolve the spec
Run:
```bash
python3 .claude/skills/spec/resolve.py "$ARGUMENTS"
```
- Exit 0, one line: that is the spec. Say which one you picked (`specs/NN-…md` and its title) in one line.
- Exit 2, several lines (or no argument): ask the user which one with AskUserQuestion, listing the matches by number and title. Never guess.
- Exit 1, no match: show the list it printed and ask.

## 2. Read before touching code
- The whole spec, then the rules it depends on: `AGENTS.md` (order of authority, guardrails §0a, definition of done §12), and `DECISIONS.md` entries the spec cites.
- The specs that own what this one touches — the more specific document wins in its own area: shapes `specs/11`, algorithms `specs/13`, prompt text `specs/14`, agent contracts and tools `specs/10`, data `docs/DATASET.md`, UI `specs/15` with `VISUAL_PRODUCTION_CONCEPT.md` for visuals.
- `PLAN.md` §8 for whether each item is MUST, SHOULD or COULD.

## 3. Gap analysis (report it before implementing)
Compare the spec with the code: search for its test IDs (`[...]` / `data-testid`), routes, functions, schema names and acceptance criteria. Produce a short table for the user:

| Spec item | Status | Where |
|---|---|---|
| … | done / partly / missing / conflicts | file:line |

- Implement **MUST** items first, then SHOULD in order. **COULD** items need the owner's approval.
- Anything where the spec contradicts the code, another spec, a decision or the competition rules: **stop and ask** — do not resolve it silently. If the owner agrees to change behaviour, change the governing spec first, then the code, and add a `DECISIONS.md` entry (date, status, by, context, decision, alternatives, consequences).
- If everything is already done, say so with the evidence and stop.

## 4. Implement
- Smallest complete change per item; reuse existing patterns; no new dependencies unless listed in `.claude/hooks/allowed-deps.txt` (adding one needs the owner's approval and a decision first).
- Respect the hooks; never bypass them. While `.claude/freeze` exists, `lib/agents`, `lib/tools`, `lib/engines`, `lib/schemas`, `data/datasets` and `data/answer-keys` are read-only — stop and tell the owner if the spec needs them.
- Guardrails: fictional data only; secrets never read, printed or put in client code; model calls only through the server-only module; never hard-code agent output, findings or metrics.
- Changing prompts (`specs/14` → `npm run prompts`), tools, engines or schemas invalidates the demo recordings and the accuracy bundle (`specs/16` §4) — say so before doing it.
- Budget: `npm run eval`, `npm run record` and `npm run agent` on the organizer key spend money; ask first and report the spend logged in `eval/SPEND.md`.

## 5. Verify (definition of done, `AGENTS.md` §12)
- Unit tests for business rules and validation; integration tests for workflow and authorization where relevant.
- `npm run check` (type check, lint, tests, secrets, prompt-leak, data) must pass; `npm run build` when routes, server/client boundaries or config change.
- UI changes: check the changed journeys in the browser (`specs/17` §3) at 1280 px and 768 px; never inject test data into the owner's live browser storage.
- Keep `SPECS.md`, `PLAN.md` status, `ARCHITECTURE.md` and `docs/COMPLIANCE.md` in step if the change affects them.

## 6. Finish
- Commit each finished piece with a clear message (the commit hook runs `npm run check`).
- Report: the spec, what was implemented per item, commands run with results, anything skipped and why, open questions. Do not push or deploy — give the owner the command.
