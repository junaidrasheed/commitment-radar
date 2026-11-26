#!/usr/bin/env python3
"""PreToolUse (Bash): secrets, dependency allow-list, budget, commit gate.

- Never print secrets (AGENTS.md §0a): blocks reading real env files and echoing secret env vars.
- Approved dependencies only (D-049, specs/18 §1): npm/pnpm/yarn installs are checked against
  .claude/hooks/allowed-deps.txt.
- Budget (AGENTS.md §0a, specs/16 §3–4): live eval and recording ask the owner first.
- Commit gate (AGENTS.md §0a, specs/18 §4): `git commit` runs `npm run check` first (once the
  script exists) and is blocked if it fails.
"""
import re
import shlex

from common import HOOKS, SECRET_ENV_NAMES, emit, maybe_hidden_spend_command, npm_scripts, pre_decision, read_payload, run, spend_command

payload = read_payload()
cmd = ((payload.get("tool_input") or {}).get("command") or "").strip()
if not cmd:
    emit({})

# --- Secrets -------------------------------------------------------------------------------
env_file = r"\.env(\.(local|production|development|test)(\.local)?)?(?![\w.])"
if re.search(r"(^|[\s;&|(])(cat|less|more|head|tail|bat|nl|od|xxd|strings|grep|rg|sed|awk|cp|mv|scp|base64|source|\.)\b[^;&|]*" + env_file, cmd):
    pre_decision("deny", "This command would read or copy a real env file. Secrets must never be printed, logged or copied (AGENTS.md §0a). Use .env.example for variable names.")
secret_vars = "|".join(SECRET_ENV_NAMES)
if re.search(r"\bprintenv\b|\benv\b\s*($|[|;&])|\bset\b\s*($|[|;&])", cmd) or re.search(rf"\$\{{?({secret_vars})\b", cmd):
    pre_decision("deny", "This command could print secret environment values (LiteLLM key, access code, cookie secret). Never print secrets (AGENTS.md §0a, R-20).")

# --- Dependency allow-list ---------------------------------------------------------------
allowed = {l.strip() for l in (HOOKS / "allowed-deps.txt").read_text().splitlines()
           if l.strip() and not l.startswith("#")}

def pkg_name(spec):
    if spec.startswith("@"):
        parts = spec.split("@")
        return "@" + parts[1]
    return spec.split("@")[0]

# Shell redirections are not package names: `2>&1`, `>log`, `&>out`, `2>/dev/null`, or an
# operator followed by its target as the next word (`> log.txt`, `2> err`).
REDIR_WITH_TARGET = re.compile(r"^(\d*|&)(>>?|<)(&?\d+|&-|.+)$")
REDIR_ALONE = re.compile(r"^(\d*|&)(>>?|<)&?$")

def strip_redirections(words):
    out, skip = [], False
    for w in words:
        if skip:
            skip = False
            continue
        if w == "&":            # backgrounding ends this command
            break
        if REDIR_ALONE.match(w):
            skip = True          # the next word is the redirect target
            continue
        if REDIR_WITH_TARGET.match(w):
            continue
        out.append(w)
    return out

# Split into simple commands on && || ; | and a lone background `&` (but not the `&` in `2>&1` or `&>`).
for segment in re.split(r"&&|\|\||;|\||(?<![>&])&(?![>&])", cmd):
    try:
        words = shlex.split(segment)
    except ValueError:
        words = segment.split()
    if len(words) < 2:
        continue
    manager, verb = words[0], words[1]
    installing = (manager == "npm" and verb in ("install", "i", "add", "in", "isntall")) or \
                 (manager in ("pnpm", "yarn", "bun") and verb in ("add", "install", "i"))
    if not installing:
        continue
    specs = [w for w in strip_redirections(words[2:]) if not w.startswith("-")]
    blocked = sorted({pkg_name(s) for s in specs} - allowed)
    if blocked:
        pre_decision("deny", f"Not an approved dependency: {', '.join(blocked)}. Adding packages needs the owner's approval and a DECISIONS.md entry, then a line in .claude/hooks/allowed-deps.txt (AGENTS.md §3, D-049).")

# --- Budget --------------------------------------------------------------------------------
if spend_command(cmd) or maybe_hidden_spend_command(cmd):
    pre_decision("ask", "This may spend the one-off $25 model budget (Q-5, D-062; free on a local model, D-061). Confirm the run is needed and that call caps are set; the post-run hook logs it in eval/SPEND.md (D-066).")

# --- Commit gate ---------------------------------------------------------------------------
if re.search(r"(^|[\s;&|(])git\s+commit\b", cmd) and "check" in npm_scripts():
    code, out = run("npm run check", timeout=900)
    if code != 0:
        pre_decision("deny", "`npm run check` failed, so the commit is blocked (AGENTS.md §0a, specs/18 §4). Fix the failures first. Output tail:\n" + out)

emit({})
