#!/usr/bin/env python3
import argparse
import json
import os
import socket
import subprocess
import sys
from pathlib import Path


def port_open(host, port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(0.5)
        return sock.connect_ex((host, port)) == 0


def main():
    parser = argparse.ArgumentParser(description="Start the Organic Notes local service.")
    parser.add_argument("--project", default=".", help="Organic Notes project directory")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=4173)
    args = parser.parse_args()

    project = Path(args.project).expanduser().resolve()
    if not (project / "package.json").exists():
        print(json.dumps({"ok": False, "error": "package_json_missing", "projectDir": str(project)}, ensure_ascii=False), file=sys.stderr)
        return 2

    if port_open(args.host, args.port):
        print(json.dumps({
            "ok": False,
            "error": "port_in_use",
            "message": f"{args.host}:{args.port} is already in use. Do not kill it without user approval.",
            "url": f"http://{args.host}:{args.port}/",
        }, ensure_ascii=False, indent=2))
        return 3

    log_path = project / ".organic-notes-service.log"
    log_file = log_path.open("a", encoding="utf-8")
    env = os.environ.copy()
    env["HOST"] = args.host
    env["PORT"] = str(args.port)
    process = subprocess.Popen(
        ["npm", "start"],
        cwd=project,
        env=env,
        stdout=log_file,
        stderr=subprocess.STDOUT,
        start_new_session=True,
    )

    print(json.dumps({
        "ok": True,
        "pid": process.pid,
        "url": f"http://{args.host}:{args.port}/",
        "log": str(log_path),
    }, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
