#!/usr/bin/env python3
"""Self-test for the budget hooks (D-066): `python3 .claude/hooks/test_spend_hooks.py`.

Checks the shared detector on real and look-alike commands, then runs the post-run logger
end to end against a temporary project folder (never the real eval/SPEND.md).
"""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

HOOKS = Path(__file__).resolve().parent
sys.path.insert(0, str(HOOKS))
from common import maybe_hidden_spend_command, spend_command  # noqa: E402

CASES = [
    ("npm run eval -- --sources T1", "eval"),
    ("cd /repo && npm run eval -- --sources T1 2>&1 | tail -5", "eval"),
    ("time npm run record -- --run rec-wf1-t1", "record"),
    ("AGENT_TOOL_MODE=json npx tsx --conditions=react-server scripts/eval.ts --sources T2", "eval"),
    ("tsx scripts/record-run.ts", "record"),
    ("grep -n model scripts/eval.ts", None),
    ("cat scripts/record-run.ts | head", None),
    ("sed -n 1,30p scripts/eval.ts scripts/eval-core.ts", None),
    ("python3 - <<'EOF'\nprint('npm run eval')\nEOF", None),
    ("cat > notes.md <<EOF\nthen run npm run record\nEOF", None),
    ('git commit -m "docs: explain npm run eval"', None),
    ("npm run agent -- classification", "agent"),
    ("npx tsx --conditions=react-server scripts/agent-probe.ts discovery", "agent"),
    ("sed -n 1,20p scripts/agent-probe.ts", None),
    ("for a in discovery deadline; do npm run agent -- $a 2>&1 | tail -3; done", "agent"),
    ("npm run evaluate", None),
    ("npm run check", None),
]


def main():
    bad = [(c, want, spend_command(c)) for c, want in CASES if spend_command(c) != want]
    for c, want, got in bad:
        print(f"FAIL detector: {c!r}: expected {want}, got {got}")
    if not maybe_hidden_spend_command('bash -c "npm run eval"') or maybe_hidden_spend_command("grep eval scripts/eval.ts"):
        bad.append(("hidden", None, None))
        print("FAIL hidden-command check")

    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root / "eval" / "reports" / "local").mkdir(parents=True)
        report = root / "eval" / "reports" / "local" / "2026-01-01T00-00-00-000Z-abc1234.json"
        report.write_text(json.dumps({"gateway": "local", "totalLlmCalls": 12, "totalEstimatedCostUsd": None}))

        def post(command):
            payload = json.dumps({"tool_name": "Bash", "tool_input": {"command": command}})
            env = {**os.environ, "CLAUDE_PROJECT_DIR": str(root)}
            subprocess.run([sys.executable, str(HOOKS / "post_bash_spend.py")], input=payload, text=True, capture_output=True, env=env, check=True)
            spend = root / "eval" / "SPEND.md"
            return [l for l in spend.read_text().splitlines() if l.startswith("| 20")] if spend.exists() else []

        steps = [
            ("grep -n x scripts/eval.ts", 0),           # a mention is not a run
            ("npm run eval -- --sources T1", 1),        # a real run logs one row
            ("npm run eval -- --sources T1", 1),        # nothing new produced: no second row
        ]
        for command, rows in steps:
            got = post(command)
            if len(got) != rows:
                bad.append((command, rows, len(got)))
                print(f"FAIL logger: after {command!r}: expected {rows} rows, got {len(got)}")
        rows = post("true")
        if rows and ("local model" not in rows[0] or "| 12 | 0.0000 |" not in rows[0]):
            bad.append(("label", None, rows[0]))
            print(f"FAIL logger label: {rows[0]}")

    print("spend hooks: ok" if not bad else f"spend hooks: {len(bad)} failure(s)")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
