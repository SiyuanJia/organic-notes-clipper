#!/usr/bin/env python3
import argparse
import json
import shutil
import sys
from pathlib import Path


EXCLUDE_NAMES = {
    ".git",
    "node_modules",
    ".DS_Store",
    "lark.config.json",
    "index.md",
    ".organic-notes-index.json",
    ".organic-notes-tmp",
}


def ignore_names(_directory, names):
    return {name for name in names if name in EXCLUDE_NAMES}


def main():
    parser = argparse.ArgumentParser(description="Copy the Organic Notes project template to a new directory.")
    parser.add_argument("target_dir", help="Target project directory to create")
    args = parser.parse_args()

    skill_dir = Path(__file__).resolve().parents[1]
    source = skill_dir / "assets" / "organic-notes-template"
    target = Path(args.target_dir).expanduser().resolve()

    if not source.exists():
        print(json.dumps({"ok": False, "error": f"Template not found: {source}"}, ensure_ascii=False), file=sys.stderr)
        return 1

    if target.exists():
        print(json.dumps({
            "ok": False,
            "error": "target_exists",
            "message": f"Target already exists: {target}. Choose a new directory or move it manually."
        }, ensure_ascii=False), file=sys.stderr)
        return 2

    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(source, target, ignore=ignore_names)

    print(json.dumps({
        "ok": True,
        "projectDir": str(target),
        "next": [
            f"cd {target}",
            "copy lark.config.example.json to lark.config.json or use the setup wizard",
            "npm start"
        ]
    }, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
