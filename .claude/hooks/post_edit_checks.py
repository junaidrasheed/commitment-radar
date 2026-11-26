#!/usr/bin/env python3
"""PostToolUse (Write|Edit): fast checks that feed problems straight back to the agent.

- lib/agents/**, lib/tools/**: no imports of answer keys, recorded runs or the eval matcher;
  then `npm run check:prompts` (specs/14 §0, specs/17 §2).
- data/**: `npm run check:data` (specs/17 §2) and a reminder that docs/DATASET.md changes first.
- Spec-first reminders (AGENTS.md §11).
"""
import re

from common import PROJECT, emit, is_git_repo, npm_scripts, read_payload, rel_path, run

payload = read_payload()
ti = payload.get("tool_input") or {}
path = rel_path(ti.get("file_path"))
if not path:
    emit({})

problems, notes = [], []
scripts = npm_scripts()

if path.startswith(("lib/agents/", "lib/tools/")):
    try:
        text = (PROJECT / path).read_text()
    except Exception:
        text = ""
    if re.search(r"""(from|import|require)\s*\(?\s*['"][^'"]*(answer-keys|data/recorded|evalMatch)""", text):
        problems.append(f"{path} imports the answer keys, recorded runs or the eval matcher. Agents and tools must never see them (specs/17 tools/isolation).")
    if "check:prompts" in scripts:
        code, out = run("npm run check:prompts", timeout=120)
        if code != 0:
            problems.append("check:prompts failed (dataset content in prompts?):\n" + out)
    if path.startswith("lib/agents/prompts/"):
        notes.append("Prompt text is governed by specs/14-prompts.md: change it there first (AGENTS.md §11).")

if path.startswith("data/") and not path.startswith(("data/recorded/", "data/seed/")):
    if "check:data" in scripts:
        code, out = run("npm run check:data", timeout=180)
        if code != 0:
            problems.append("check:data failed:\n" + out)
    if is_git_repo():
        code, out = run("git status --porcelain -- docs/DATASET.md", timeout=10)
        if code == 0 and not out.strip():
            notes.append("Data changed but docs/DATASET.md did not: data specifics are defined there first (AGENTS.md §11).")

if path.startswith("lib/schemas/"):
    notes.append("Schema shapes are governed by specs/11-schemas.md: keep it in sync (AGENTS.md §11).")

if problems:
    emit({"decision": "block", "reason": "\n\n".join(problems + notes)})
if notes:
    emit({"hookSpecificOutput": {"hookEventName": "PostToolUse", "additionalContext": " ".join(notes)}})
emit({})
