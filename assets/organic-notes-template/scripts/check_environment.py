#!/usr/bin/env python3
import argparse
import json
import os
import shutil
import subprocess
from pathlib import Path


def run(cmd, cwd=None, timeout=20):
    try:
        completed = subprocess.run(
            cmd,
            cwd=cwd,
            text=True,
            capture_output=True,
            timeout=timeout,
            check=False,
        )
        return {
            "ok": completed.returncode == 0,
            "code": completed.returncode,
            "stdout": completed.stdout.strip(),
            "stderr": completed.stderr.strip(),
        }
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def mask(value):
    if not value:
        return ""
    text = str(value)
    if len(text) <= 10:
        return text[:3] + "..."
    return text[:6] + "..." + text[-4:]


def read_config(project):
    path = project / "lark.config.json"
    if not path.exists():
        return {"exists": False, "configured": False}
    try:
        config = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        return {"exists": True, "configured": False, "error": str(exc)}

    crawler_key = (config.get("crawler") or {}).get("apiKey") or os.environ.get("THIRTY_TWO_AI_API_KEY") or os.environ.get("ORGANIC_NOTES_302_API_KEY")
    ai_key = (config.get("aiExtraction") or {}).get("apiKey") or os.environ.get("THIRTY_TWO_AI_API_KEY") or os.environ.get("ORGANIC_NOTES_302_API_KEY")
    return {
        "exists": True,
        "configured": bool(config.get("baseToken") and config.get("tableId")),
        "setupOptionsConfirmed": bool(config.get("setupOptionsConfirmed")),
        "needsSetupReview": bool(config.get("baseToken") and config.get("tableId")) and not bool(config.get("setupOptionsConfirmed")),
        "baseToken": mask(config.get("baseToken")),
        "tableId": config.get("tableId", ""),
        "articleCategoryOptions": config.get("articleCategoryOptions") or [],
        "sourcePlatformOptions": config.get("sourcePlatformOptions") or [],
        "crawlerConfigured": bool(crawler_key),
        "aiExtractionConfigured": bool(ai_key),
        "crawlerKey": mask(crawler_key),
        "aiExtractionKey": mask(ai_key),
    }


def keychain_blocked(auth_result):
    text = f"{auth_result.get('stdout', '')}\n{auth_result.get('stderr', '')}\n{auth_result.get('error', '')}"
    return "keychain" in text.lower() and "not initialized" in text.lower()


def main():
    parser = argparse.ArgumentParser(description="Check Organic Notes local environment.")
    parser.add_argument("--project", default=".", help="Organic Notes project directory")
    args = parser.parse_args()

    project = Path(args.project).expanduser().resolve()
    node = run(["node", "--version"])
    npm = run(["npm", "--version"])
    lark_path = shutil.which("lark-cli")
    lark_version = run(["lark-cli", "--version"]) if lark_path else {"ok": False, "error": "lark-cli not found"}
    lark_auth = run(["lark-cli", "auth", "status"], cwd=project) if lark_path else {"ok": False, "error": "lark-cli not found"}

    result = {
        "ok": True,
        "projectDir": str(project),
        "projectExists": project.exists(),
        "packageJson": (project / "package.json").exists(),
        "node": node,
        "npm": npm,
        "larkCli": {
            "found": bool(lark_path),
            "path": lark_path or "",
            "version": lark_version,
            "authenticated": bool(lark_auth.get("ok")),
            "keychainBlocked": keychain_blocked(lark_auth),
            "auth": lark_auth,
        },
        "config": read_config(project),
        "indexes": {
            "indexMd": (project / "index.md").exists(),
            "searchJson": (project / ".organic-notes-index.json").exists(),
        },
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
