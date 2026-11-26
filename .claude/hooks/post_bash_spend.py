#!/usr/bin/env python3
"""PostToolUse (Bash): append model spend to eval/SPEND.md after live evals and recordings
(specs/16 §3, D-037)."""
import datetime
import json
import re

from common import PROJECT, emit, read_payload

payload = read_payload()
cmd = ((payload.get("tool_input") or {}).get("command") or "")
m = re.search(r"npm\s+run\s+(eval|record)\b|scripts/(eval|record-run)\.ts", cmd)
if not m:
    emit({})
kind = "eval" if "eval" in m.group(0) else "record"

calls, cost, source = None, None, None
if kind == "eval":
    reports = sorted((PROJECT / "eval" / "reports").glob("*.json"), key=lambda p: p.stat().st_mtime)
    if reports:
        source = reports[-1]
        try:
            rep = json.loads(source.read_text())
            calls, cost = rep.get("totalLlmCalls"), rep.get("totalEstimatedCostUsd")
        except Exception:
            pass
else:
    logs = sorted((PROJECT / "data" / "recorded").glob("*.ndjson"), key=lambda p: p.stat().st_mtime)
    if logs:
        source = logs[-1]
        try:
            for line in reversed(source.read_text().splitlines()):
                ev = json.loads(line)
                if ev.get("type") == "run_completed":
                    calls, cost = ev.get("llmCalls"), ev.get("estimatedCostUsd")
                    break
        except Exception:
            pass

spend = PROJECT / "eval" / "SPEND.md"
spend.parent.mkdir(parents=True, exist_ok=True)
if not spend.exists():
    spend.write_text("# Model spend log\n\nAppended automatically after `npm run eval` and `npm run record` (specs/16 §3, D-037).\n\n| When | Kind | Source | LLM calls | Est. cost (USD) |\n|---|---|---|---|---|\n")
when = datetime.datetime.now().isoformat(timespec="minutes")
rel = source.relative_to(PROJECT).as_posix() if source else "—"
with spend.open("a") as f:
    f.write(f"| {when} | {kind} | {rel} | {calls if calls is not None else '?'} | {cost if cost is not None else '?'} |\n")
emit({"hookSpecificOutput": {"hookEventName": "PostToolUse",
      "additionalContext": f"Spend logged in eval/SPEND.md: {kind}, calls {calls}, est. ${cost}. Report it to the owner."}})
