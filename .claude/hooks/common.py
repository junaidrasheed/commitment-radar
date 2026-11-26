"""Shared helpers for Commitment Radar's Claude Code hooks.

Every hook reads the hook payload (JSON) from stdin and answers with JSON on stdout.
Rules come from AGENTS.md §0a/§3/§12, PLAN.md P4-4 and specs/16–18. Keep these scripts
small and dependency-free (standard library only).
"""
import json
import os
import re
import shlex
import subprocess
import sys
from pathlib import Path

PROJECT = Path(os.environ.get("CLAUDE_PROJECT_DIR") or Path(__file__).resolve().parents[2]).resolve()
HOOKS = PROJECT / ".claude" / "hooks"
AUTH_MARKER = PROJECT / ".claude" / "implementation-authorized"
FREEZE_MARKER = PROJECT / ".claude" / "freeze"


def read_payload():
    try:
        return json.load(sys.stdin)
    except Exception:
        return {}


def emit(obj):
    print(json.dumps(obj))
    sys.exit(0)


def pre_decision(decision, reason):
    """PreToolUse answer: decision is 'allow', 'deny' or 'ask'."""
    emit({
        "hookSpecificOutput": {
            "hookEventName": "PreToolUse",
            "permissionDecision": decision,
            "permissionDecisionReason": reason,
        }
    })


def rel_path(file_path):
    """Path relative to the project root, or None if outside the project."""
    if not file_path:
        return None
    p = Path(file_path)
    if not p.is_absolute():
        p = PROJECT / p
    try:
        return p.resolve().relative_to(PROJECT).as_posix()
    except ValueError:
        return None


def npm_scripts():
    pkg = PROJECT / "package.json"
    if not pkg.exists():
        return {}
    try:
        return json.loads(pkg.read_text()).get("scripts", {}) or {}
    except Exception:
        return {}


def run(cmd, timeout=600):
    """Run a fixed command (never built from hook input) in the project; return (exit_code, output tail)."""
    try:
        r = subprocess.run(shlex.split(cmd), cwd=PROJECT, capture_output=True, text=True, timeout=timeout)
        out = (r.stdout or "") + (r.stderr or "")
        return r.returncode, out[-3000:]
    except subprocess.TimeoutExpired:
        return 124, f"Timed out after {timeout}s: {cmd}"
    except FileNotFoundError as e:
        return 127, str(e)


def is_git_repo():
    code, _ = run("git rev-parse --is-inside-work-tree", timeout=10)
    return code == 0


SECRET_KEY_RE = re.compile(r"sk-[A-Za-z0-9_\-]{10,}")
PUBLIC_VAR_RE = re.compile(r"NEXT_PUBLIC_(?!COMMIT_SHA\b)[A-Z0-9_]+")
APIKEY_LITERAL_RE = re.compile(r"apiKey\s*:\s*['\"`]")
SECRET_ENV_NAMES = ("LITELLM_API_KEY", "ACCESS_CODE", "ACCESS_COOKIE_SECRET", "LITELLM_BASE_URL")
SECRET_FILE_RE = re.compile(r"(^|/)\.env(\.(local|production|development|test)(\.local)?)?$")


# --- Budget commands (D-066) ---------------------------------------------------------------
_HEREDOC_RE = re.compile(r"<<-?\s*(['\"]?)(\w+)\1[^\n]*\n.*?\n\s*\2\b", re.S)
_QUOTED_RE = re.compile(r"'[^']*'|\"(?:[^\"\\]|\\.)*\"")
_SEGMENT_SPLIT_RE = re.compile(r"&&|\|\||[;|\n()]")
_PREFIX_WORDS = {"time", "command", "nohup", "exec", "caffeinate", "sudo", "noglob", "do", "then", "else", "!"}
_SPEND_MENTION_RE = re.compile(r"npm\s+run\s+(eval|record|agent)\b|scripts/(eval|record-run|agent-probe)\.ts")
_WRAPPER_RE = re.compile(r"\b(sh|bash|zsh)\s+-\w*c\b|\bxargs\b|(^|[;&|(]|\n)\s*eval\s")


def spend_command(cmd):
    """'eval', 'record' or 'agent' when the command actually runs the eval script, the recorder or the
    single-agent test (D-067), else None. Text inside quotes or heredocs, and commands that only read or
    search the scripts, do not count."""
    text = _QUOTED_RE.sub("''", _HEREDOC_RE.sub("", cmd or ""))
    for seg in _SEGMENT_SPLIT_RE.split(text):
        words = seg.split()
        while words and (words[0] in _PREFIX_WORDS or re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*=\S*", words[0])):
            words = words[1:]
        if len(words) >= 3 and words[0] == "npm" and words[1] in ("run", "run-script") and words[2] in ("eval", "record", "agent"):
            return words[2]
        if words and words[0] in ("npx", "tsx", "node"):
            for w in words[1:]:
                if w.endswith("scripts/eval.ts"):
                    return "eval"
                if w.endswith("scripts/record-run.ts"):
                    return "record"
                if w.endswith("scripts/agent-probe.ts"):
                    return "agent"
    return None


def maybe_hidden_spend_command(cmd):
    """True when the command mentions the eval or recorder inside a shell wrapper the detector can't see into."""
    return bool(_SPEND_MENTION_RE.search(cmd or "")) and bool(_WRAPPER_RE.search(cmd or ""))
