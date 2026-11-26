#!/usr/bin/env python3
"""PostToolUse (Bash): append model spend to eval/SPEND.md after live evals and recordings
(specs/16 §3, D-062, D-066).

Logs only when the command actually ran the eval or the recorder (common.spend_command) and
produced a report or recording that is not in the log yet. Local-model evals (gateway "local",
D-061) are logged as $0.00 and labelled local.
"""
import datetime
import json

from common import PROJECT, emit, read_payload, spend_command

payload = read_payload()
cmd = ((payload.get("tool_input") or {}).get("command") or "")
kind = spend_command(cmd)
if not kind:
    emit({})

spend = PROJECT / "eval" / "SPEND.md"
logged = spend.read_text() if spend.exists() else ""


def newest(paths):
    paths = [p for p in paths if p.is_file()]
    return max(paths, key=lambda p: p.stat().st_mtime) if paths else None


calls, cost, source_ref, label = None, None, None, kind
if kind == "eval":
    reports = PROJECT / "eval" / "reports"
    source = newest(list(reports.glob("*.json")) + list((reports / "local").glob("*.json")))
    if source is None:
        emit({})
    source_ref = source.relative_to(PROJECT).as_posix()
    try:
        rep = json.loads(source.read_text())
    except Exception:
        rep = {}
    calls, cost = rep.get("totalLlmCalls"), rep.get("totalEstimatedCostUsd")
    if rep.get("gateway") == "local":
        label, cost = "eval (local model, not the organizer key)", 0.0
else:
    source = newest(list((PROJECT / "data" / "recorded").glob("*.ndjson")))
    if source is None:
        emit({})
    recorded_at = None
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
    source_ref = source.relative_to(PROJECT).as_posix() + (f"@{recorded_at}" if recorded_at else "")

# Nothing new was produced (the run failed early, or this artifact is already logged).
if f"| {source_ref} |" in logged:
    emit({})

spend.parent.mkdir(parents=True, exist_ok=True)
if not spend.exists():
    spend.write_text("# Model spend log\n\nAppended automatically after `npm run eval` and `npm run record` (specs/16 §3, D-062, D-066).\n\n| When | Kind | Source | LLM calls | Est. cost (USD) |\n|---|---|---|---|---|\n")
when = datetime.datetime.now().isoformat(timespec="minutes")
shown_cost = f"{cost:.4f}" if isinstance(cost, (int, float)) else "?"
with spend.open("a") as f:
    f.write(f"| {when} | {label} | {source_ref} | {calls if calls is not None else '?'} | {shown_cost} |\n")
emit({"hookSpecificOutput": {"hookEventName": "PostToolUse",
      "additionalContext": f"Spend logged in eval/SPEND.md: {label}, calls {calls}, est. ${shown_cost}. Report it to the owner."}})
