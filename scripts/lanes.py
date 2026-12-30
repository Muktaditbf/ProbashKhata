"""Portable worktree setup and branch ownership check. Never merges or pushes."""

from pathlib import Path
from datetime import datetime, timezone, timedelta
import sys, subprocess, os

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
LANES = {
    "work/codex": ("backend/", "notes/codex.md"),
    "work/claude": ("frontend/", "notes/claude.md"),
}


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def guard():
    now = datetime.now(timezone(timedelta(hours=6)))
    if (
        not datetime.fromisoformat("2026-12-30T18:00:00+06:00")
        <= now
        < datetime.fromisoformat("2026-12-31T18:00:00+06:00")
    ):
        raise SystemExit(
            "Contest window closed or not yet open. Do not modify the entry. Check portal time."
        )


def check(branch):
    if branch not in LANES:
        raise SystemExit(
            "Worker writes require work/codex or work/claude. Main is integrator-only."
        )
    paths = set()
    for cmd in [
        ("diff", "--no-renames", "--name-only", "HEAD", "-z"),
        ("diff", "--no-renames", "--name-only", "main...HEAD", "-z"),
        ("ls-files", "--others", "--exclude-standard", "-z"),
    ]:
        paths.update(git(*cmd).split("\0"))
    prefix, note = LANES[branch]
    bad = [p for p in paths if p and p != note and not p.startswith(prefix)]
    if bad:
        raise SystemExit(f"Out-of-lane changes: {bad}")
    print(branch, "ownership check passed")


def init(branch):
    if branch != "main" or git("status", "--porcelain"):
        raise SystemExit("Run from a clean main only.")
    for lane in LANES:
        name = lane.split("/")[1]
        path = ROOT / ".worktrees" / name
        if path.exists():
            if (
                not (path / ".git").is_file()
                or git("-C", str(path), "branch", "--show-current") != lane
            ):
                raise SystemExit(f"Unexpected folder: {path}")
            print("Keeping", path)
            continue
        if git("branch", "--list", lane):
            if git("rev-parse", lane) != git("rev-parse", "HEAD"):
                raise SystemExit(
                    f"{lane} exists with a different HEAD. Inspect git worktree list first."
                )
            git("worktree", "add", str(path), lane)
        else:
            git("worktree", "add", "-b", lane, str(path), "HEAD")
        print("Ready:", path)
    print(git("worktree", "list"))


if __name__ == "__main__":
    branch = git("branch", "--show-current")
    op = sys.argv[1] if len(sys.argv) > 1 else "check"
    guard()
    if op == "init":
        init(branch)
    elif op == "check":
        check(branch)
    else:
        raise SystemExit("Expected init or check")
