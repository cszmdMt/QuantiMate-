"""Push előtti ellenőrzés: a feltöltendő commitok megfelelnek-e a repó szabályainak.

Szabályok:
* minden commit szerzője a beállított git-felhasználó (`git config user.name`);
* a commit-üzenetekben nincs eszköz-attribúció (Co-Authored-By, Claude, Anthropic);
* a hozzáadott sorokban nincs helyi felhasználói útvonal és valódi e-mail-cím;
* titkos vagy helyi állapotfájl (.env, adatbázis, napló) nem kerül fel.

Használat (a repó gyökeréből):
    python backend/tools/pre_push_check.py            # origin/main..HEAD
    python backend/tools/pre_push_check.py <tartomány>
Kilépési kód: 0 = rendben, 1 = szabálysértés.
"""

from __future__ import annotations

import re
import subprocess
import sys
from dataclasses import dataclass

ATTRIBUTION = re.compile(r"co-authored-by|\bclaude\b|anthropic", re.IGNORECASE)
LOCAL_PATH = re.compile(r"[A-Za-z]:[\\/]+Users[\\/]+\w", re.IGNORECASE)
EMAIL = re.compile(r"(?<![\w.+-])\w[\w.+-]*@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}\b")
SAFE_EMAIL_DOMAINS = ("example.org", "example.com", "example.net")
FORBIDDEN_FILES = re.compile(r"(^|/)\.env(\.(?!example$)[^/]*)?$|\.sqlite3?$|(^|/)storage/(ledger|db|models|job_logs)/(?!\.gitkeep$)")


@dataclass(frozen=True, slots=True)
class Commit:
    sha: str
    author: str
    message: str


def check_commits(commits: list[Commit], allowed_author: str) -> list[str]:
    problems = []
    for commit in commits:
        if commit.author != allowed_author:
            problems.append(f"{commit.sha[:7]}: idegen szerző ({commit.author!r})")
        if ATTRIBUTION.search(commit.message):
            problems.append(f"{commit.sha[:7]}: eszköz-attribúció a commit-üzenetben")
    return problems


def check_diff(diff: str) -> list[str]:
    problems = []
    current = "?"
    for line in diff.splitlines():
        if line.startswith("+++ "):
            current = line[6:] if line.startswith("+++ b/") else line[4:]
            continue
        if not line.startswith("+"):
            continue
        line = line[1:]  # a diff „+” jele nem része a tartalomnak
        if LOCAL_PATH.search(line):
            problems.append(f"{current}: helyi felhasználói útvonal")
        for match in EMAIL.finditer(line):
            if not match.group(0).lower().endswith(SAFE_EMAIL_DOMAINS):
                problems.append(f"{current}: e-mail-cím")
    return sorted(set(problems))


def check_files(names: list[str]) -> list[str]:
    return [f"{name}: titkos vagy helyi állapotfájl" for name in names if FORBIDDEN_FILES.search(name)]


def _git(*args: str) -> str:
    return subprocess.run(["git", *args], check=True, capture_output=True, text=True, encoding="utf-8").stdout


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    span = args[0] if args else "origin/main..HEAD"
    author = _git("config", "user.name").strip()
    raw = _git("log", "--format=%H%x1f%an%x1f%B%x1e", span)
    commits = [Commit(*entry.strip().split("\x1f", 2)) for entry in raw.split("\x1e") if entry.strip()]
    added = [n for n in _git("diff", "--name-only", "--diff-filter=AM", span).splitlines() if n]
    problems = check_commits(commits, author) + check_diff(_git("diff", span)) + check_files(added)
    print(f"{len(commits)} commit ellenőrizve ({span}).")
    for problem in problems:
        print(f"  HIBA: {problem}")
    print("Rendben, mehet a push." if not problems else f"{len(problems)} szabálysértés — a push előtt javítsd.")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
