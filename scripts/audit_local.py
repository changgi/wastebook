#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""로컬 사본을 띄워 design-17 감사를 실행한다.

사용법: python3 scripts/audit_local.py [--ko-only] [--shots]
"""
from __future__ import annotations

import asyncio
import functools
import subprocess
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = "/workspace/work/wastebook"


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main() -> int:
    handler = functools.partial(Quiet, directory=ROOT)
    srv = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = "http://127.0.0.1:%d" % srv.server_address[1]
    urls = [base + "/index.html"]
    if "--ko-only" not in sys.argv:
        urls.append(base + "/index.html?lang=en")
    out = "/workspace/work/wastebook/reports/d17-local"
    cmd = [sys.executable, "/workspace/scripts/design_17_audit.py"] + urls + [
        "--out-dir", out, "--no-shots", "--settle-ms", "1200",
    ]
    r = subprocess.run(cmd, capture_output=True, text=True)
    print(r.stdout[-4000:])
    print(r.stderr[-800:])
    srv.shutdown()
    return r.returncode


if __name__ == "__main__":
    sys.exit(main())
