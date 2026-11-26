#!/usr/bin/env python3
"""PostToolUse (Bash) and Stop (--catch-up): append model spend to eval/SPEND.md after live evals, single-agent tests and
recordings (specs/16 §3–§4, D-062, D-066, D-067).

Logs only when the command actually ran the eval, the agent test or the recorder (common.spend_command),
one row per report or recording produced in the last 24 hours that is not in the log yet (so a shell
loop of agent tests logs every run). Local-model runs (gateway "local", D-061) are logged as $0 and
labelled local.
"""
import datetime
import json
import sys
import time

from common import PROJECT, emit, read_payload, spend_command

CATCH_UP = "--catch-up" in sys.argv  # Stop hook: runs started in the background finish after PostToolUse fired
payload = read_payload()
cmd = ((payload.get("tool_input") or {}).get("command") or "")
kinds = ["eval", "agent", "record"] if CATCH_UP else [k for k in [spend_command(cmd)] if k]
if not kinds:
    emit({})

spend = PROJECT / "eval" / "SPEND.md"
logged = spend.read_text() if spend.exists() else ""
recent = time.time() - 24 * 3600


def fresh(paths):
    return sorted((p for p in paths if p.is_file() and p.stat().st_mtime >= recent), key=lambda p: p.stat().st_mtime)


rows = []  # (label, source_ref, calls, cost)
reports = PROJECT / "eval" / "reports"
for kind in kinds:
    if kind == "record":
        continue
    prefix = "agent-" if kind == "agent" else "2"
    for source in fresh(p for p in list(reports.glob("*.json")) + list((reports / "local").glob("*.json")) if p.name.startswith(prefix)):
        try:
            rep = json.loads(source.read_text())
        except Exception:
            rep = {}
        label = f"agent test ({rep.get('agent', '?')})" if kind == "agent" else "eval"
        cost = rep.get("totalEstimatedCostUsd")
        if rep.get("gateway") == "local":
            label, cost = f"{label} (local model, not the organizer key)", 0.0
        rows.append((label, source.relative_to(PROJECT).as_posix(), rep.get("totalLlmCalls"), cost))
if "record" in kinds:
    for source in fresh((PROJECT / "data" / "recorded").glob("*.ndjson")):
        calls = cost = recorded_at = None
        try:
            lines = source.read_text().splitlines()
            recorded_at = (json.loads(lines[0]) if lines else {}).get("recordedAt")
            for line in reversed(lines):
                ev = json.loads(line)
                if ev.get("type") == "run_completed":
                    calls, cost = ev.get("llmCalls"), ev.get("estimatedCostUsd")
                    break
        except Exception:
            pass
        rows.append(("record", source.relative_to(PROJECT).as_posix() + (f"@{recorded_at}" if recorded_at else ""), calls, cost))

# Only artifacts not logged yet (a run that failed early produced nothing new).
rows = [r for r in rows if f"| {r[1]} |" not in logged]
if not rows:
    emit({})

spend.parent.mkdir(parents=True, exist_ok=True)
if not spend.exists():
    spend.write_text("# Model spend log\n\nAppended automatically after `npm run eval`, `npm run agent` and `npm run record` (specs/16 §3–§4, D-062, D-066).\n\n| When | Kind | Source | LLM calls | Est. cost (USD) |\n|---|---|---|---|---|\n")
when = datetime.datetime.now().isoformat(timespec="minutes")
shown = []
with spend.open("a") as f:
    for label, ref, calls, cost in rows:
        c = f"{cost:.4f}" if isinstance(cost, (int, float)) else "?"
        f.write(f"| {when} | {label} | {ref} | {calls if calls is not None else '?'} | {c} |\n")
        shown.append(f"{label}: {calls} calls, ${c}")
message = "Spend logged in eval/SPEND.md — " + "; ".join(shown) + ". Report it to the owner."
if CATCH_UP:
    emit({"systemMessage": message})
emit({"hookSpecificOutput": {"hookEventName": "PostToolUse", "additionalContext": message}})
