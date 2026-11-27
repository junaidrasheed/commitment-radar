#!/usr/bin/env python3
"""Resolve a /spec argument to a file under specs/ (standard library only).

Usage: python3 .claude/skills/spec/resolve.py "<number or partial name>"

  5, 05            -> specs/05-*.md (by number)
  ui, owner deadline, "agent contracts"
                   -> every spec whose file name or "# " title contains all the words (case-insensitive)
  (empty)          -> list every spec

Prints one line per match: "<path>\t<title>". Exit 0 for exactly one match, 2 for several, 1 for none.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SPECS = sorted(ROOT.joinpath("specs").glob("[0-9][0-9]-*.md"))


def title(path: Path) -> str:
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.startswith("# "):
            return line[2:].strip()
    return path.stem


def show(paths):
    for p in paths:
        print(f"{p.relative_to(ROOT)}\t{title(p)}")


def main() -> int:
    query = " ".join(sys.argv[1:]).strip().lower()
    if not query:
        show(SPECS)
        return 2
    number = re.fullmatch(r"(?:specs/)?0*(\d{1,2})(?:\.md)?", query)
    if number:
        n = int(number.group(1))
        hits = [p for p in SPECS if int(p.name[:2]) == n]
    else:
        words = [w for w in re.split(r"[\s_/-]+", query.removesuffix(".md")) if w]
        def haystack(p: Path) -> str:
            return f"{p.stem} {title(p)}".lower().replace("-", " ")
        hits = [p for p in SPECS if all(w in haystack(p) for w in words)]
    if not hits:
        print(f"No spec matches '{query}'. Specs:", file=sys.stderr)
        show(SPECS)
        return 1
    show(hits)
    return 0 if len(hits) == 1 else 2


if __name__ == "__main__":
    sys.exit(main())
