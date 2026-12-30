"""Create only a new private repository on the signed-in GitHub account."""

import subprocess, shutil
from lanes import git, guard

guard()
if not shutil.which("gh"):
    raise SystemExit("Install GitHub CLI from https://cli.github.com/")
if git("branch", "--show-current") != "main" or git("status", "--porcelain"):
    raise SystemExit("Start in a clean main checkout.")
if git("remote"):
    raise SystemExit(
        "Remote already configured. Inspect git remote -v. No changes made."
    )
subprocess.run(["gh", "auth", "status", "--hostname", "github.com"], check=True)
user = subprocess.check_output(
    ["gh", "api", "--hostname", "github.com", "user", "--jq", ".login"], text=True
).strip()
name = user + "/HACKATHON"
print("Creating", name, flush=True)
guard()
subprocess.run(
    ["gh", "repo", "create", name, "--private", "--source=.", "--remote=origin"],
    check=True,
)
status = subprocess.check_output(
    ["gh", "repo", "view", name, "--json", "visibility", "--jq", ".visibility"],
    text=True,
).strip()
if status != "PRIVATE" or not git("remote", "get-url", "origin").removesuffix(
    ".git"
).endswith(("/" + name, ":" + name)):
    raise SystemExit("Unexpected remote. Push cancelled.")
guard()
subprocess.run(["git", "push", "--set-upstream", "origin", "main"], check=True)
if git("ls-remote", "origin", "refs/heads/main").split()[0] != git("rev-parse", "HEAD"):
    raise SystemExit("Remote commit not confirmed.")
print("Private repo and HEAD verified:", name, git("rev-parse", "HEAD"))
