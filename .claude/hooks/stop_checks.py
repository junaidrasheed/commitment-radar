#!/usr/bin/env python3
"""Stop: definition of done (AGENTS.md §12). If app code changed and `npm run check` exists,
run it before the agent finishes; on failure, keep the agent working with the output.
Build, e2e and the live eval stay manual (slow, or they spend budget)."""
from common import emit, is_git_repo, npm_scripts, read_payload, run

payload = read_payload()
if payload.get("stop_hook_active"):  # already continuing because of this hook: don't loop
    emit({})
if "check" not in npm_scripts():
    emit({})

code_dirs = "app lib components scripts tests e2e data"
if is_git_repo():
    code, out = run(f"git status --porcelain -- {code_dirs}", timeout=15)
    if code == 0 and not out.strip():
        emit({})

code, out = run("npm run check", timeout=900)
if code != 0:
    emit({"decision": "block",
          "reason": "Definition of done (AGENTS.md §12): `npm run check` fails. Fix it, or tell the owner exactly what fails and why. Output tail:\n" + out})
emit({"systemMessage": "npm run check passed."})
