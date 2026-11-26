#!/usr/bin/env python3
"""SessionStart: remind the agent of the gate/freeze state and, from kickoff, to re-verify the
competition rules (AGENTS.md §0, docs/RULES_SNAPSHOT.md)."""
import datetime
import re

from common import AUTH_MARKER, FREEZE_MARKER, PROJECT, emit

KICKOFF = datetime.date(2026, 11, 27)
lines = []

if AUTH_MARKER.exists():
    lines.append("Implementation is authorized (.claude/implementation-authorized exists).")
else:
    lines.append("Implementation is NOT authorized yet (CP-1): only documentation may change. The owner creates .claude/implementation-authorized to allow code.")
if FREEZE_MARKER.exists():
    lines.append("Release freeze is ACTIVE (.claude/freeze): agents, tools, engines, schemas and source data are read-only.")

pkt_today = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=5))).date()
if pkt_today >= KICKOFF:
    snap = PROJECT / "docs" / "RULES_SNAPSHOT.md"
    text = snap.read_text() if snap.exists() else ""
    dates = [datetime.date.fromisoformat(d) for d in re.findall(r"Re-verified at kickoff:\s*(\d{4}-\d{2}-\d{2})", text)]
    if not any(d >= KICKOFF for d in dates):
        lines.append("Kickoff has passed but docs/RULES_SNAPSHOT.md has no 'Re-verified at kickoff: YYYY-MM-DD' line on or after 2026-11-27. Remind the owner to re-check the live rules site and record it (AGENTS.md §0).")

emit({"hookSpecificOutput": {"hookEventName": "SessionStart", "additionalContext": " ".join(lines)}})
