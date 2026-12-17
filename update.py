"""Opt-in updater for a clean, dedicated clone. Requires Python 3.10+ and Git 2.34+."""
import json
import re
import subprocess
from pathlib import Path
from urllib.request import urlopen

repo = Path(__file__).resolve().parent
signers = Path.home() / ".config/opencode-quota-v2/allowed_signers"
url = "https://github.com/nicolabs91/opencode-quota.git"


def git(*args):
    return subprocess.check_output(["git", "-c", f"gpg.ssh.allowedSignersFile={signers}", *args],
                                   cwd=repo, text=True, timeout=60).strip()


def version(tag):
    if not re.fullmatch(r"v0\.\d+\.\d+", tag):
        raise ValueError("Only stable 0.x tags are supported")
    return tuple(map(int, tag[1:].split(".")))


def update():
    if not signers.is_file():
        raise RuntimeError("Missing trusted release signing key")
    with urlopen("https://api.github.com/repos/nicolabs91/opencode-quota/releases/latest", timeout=15) as response:
        release = json.load(response)
    if release["draft"] or release["prerelease"]:
        raise RuntimeError("Not a stable release")
    tag = release["tag_name"]
    latest = version(tag)
    current = version("v" + json.loads((repo / "package.json").read_text())["version"])
    if latest < current:
        return
    git("fetch", "--no-tags", url, f"+refs/tags/{tag}:refs/quota/candidate")
    obj = git("rev-parse", "refs/quota/candidate")
    if git("cat-file", "-t", obj) != "tag" or not git("cat-file", "-p", obj).startswith("object "):
        raise RuntimeError("Expected an annotated tag")
    fields = git("cat-file", "-p", obj).split("\n\n", 1)[0].splitlines()
    if f"tag {tag}" not in fields or "type commit" not in fields:
        raise RuntimeError("Tag does not match release")
    if "-----BEGIN SSH SIGNATURE-----" not in git("cat-file", "-p", obj):
        raise RuntimeError("SSH signature required")
    git("verify-tag", obj)
    target = git("rev-parse", obj+"^{commit}")
    if json.loads(git("show",target+":package.json"))["version"] != tag[1:]:
        raise RuntimeError("Version mismatch")
    if latest == current:
        if target != git("rev-parse","HEAD"):
            raise RuntimeError("Same version but different commit; skipping")
        print("Already installed:",tag)
        return target
    if git("status", "--porcelain"):
        raise RuntimeError("Local changes: skipping update")
    git("merge-base","--is-ancestor","HEAD",target)
    git("update-ref","refs/quota/previous",git("rev-parse","HEAD"))
    git("merge","--ff-only",target)
    print("Installed:",tag)
    return target


if __name__ == "__main__":
    update()
