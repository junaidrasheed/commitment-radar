#!/usr/bin/env python3
"""PreToolUse (Write|Edit|NotebookEdit): implementation gate, release freeze, secret guard.

1. Implementation gate (AGENTS.md §0a, CP-1): until .claude/implementation-authorized exists,
   only documentation and Claude configuration may be written.
2. Freeze (PLAN.md P4-4, specs/18 §7): while .claude/freeze exists, agent/tool/engine/schema
   code and the source datasets are read-only.
3. Secrets (AGENTS.md §0a, §3): never edit real env files; never write API keys, client-exposed
   key variables or literal apiKey values into code.
"""
from common import (AUTH_MARKER, FREEZE_MARKER, APIKEY_LITERAL_RE, PUBLIC_VAR_RE, SECRET_FILE_RE,
                    SECRET_KEY_RE, pre_decision, read_payload, rel_path, emit)

DOC_PREFIXES = ("docs/", "specs/", ".claude/")
DOC_FILES = (".env.example",)
FROZEN_PREFIXES = ("lib/agents/", "lib/tools/", "lib/engines/", "lib/schemas/", "data/datasets/", "data/answer-keys/")
SECRET_SCAN_EXEMPT = ("scripts/check-secrets.ts", "tests/", "e2e/")
PUBLIC_VAR_SCOPE = ("app/", "lib/", "components/", "next.config")

payload = read_payload()
tool_input = payload.get("tool_input") or {}
path = rel_path(tool_input.get("file_path") or tool_input.get("notebook_path"))
if path is None:  # outside the project (memory, scratchpad): not governed here
    emit({})

# 3a. Real env files
if SECRET_FILE_RE.search(path):
    pre_decision("deny", f"{path} holds real secrets. Edit .env.example (names only, no values) instead; the owner sets real values (AGENTS.md §0a, §3).")

# 1. Implementation gate
is_doc = path.endswith(".md") or path.startswith(DOC_PREFIXES) or path in DOC_FILES
if not AUTH_MARKER.exists() and not is_doc:
    pre_decision("deny", f"Implementation has not been authorized yet (AGENTS.md §0a, checkpoint CP-1). Only documentation may change. The owner authorizes implementation by creating .claude/implementation-authorized. Blocked: {path}")

# 2. Freeze
if FREEZE_MARKER.exists() and path.startswith(FROZEN_PREFIXES):
    pre_decision("deny", f"Release freeze is active (PLAN.md P4-4): {path} is frozen. Only fixes for release-gate failures, with the owner's approval and the freeze marker removed.")

# 3b. Secret content in what is being written
content = "\n".join(str(tool_input.get(k) or "") for k in ("content", "new_string", "new_source"))
if not path.endswith(".md") and not path.startswith(SECRET_SCAN_EXEMPT):
    if SECRET_KEY_RE.search(content):
        pre_decision("deny", f"The text written to {path} looks like an API key (sk-…). Keys live only in env vars (R-20, AGENTS.md §0a).")
    if APIKEY_LITERAL_RE.search(content):
        pre_decision("deny", f"{path} sets apiKey to a string literal. Read it from the server env in the server-only LLM module (R-20, R-21).")
    if path.startswith(PUBLIC_VAR_SCOPE) and PUBLIC_VAR_RE.search(content):
        pre_decision("deny", f"{path} uses a client-exposed NEXT_PUBLIC_ variable. Only NEXT_PUBLIC_COMMIT_SHA is allowed (R-21, specs/18 §5).")

emit({})
