#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""감사용 정적 서버 — 스레드를 만들지 않는다(샌드박스의 스레드 한도에서 죽지 않게).

요청을 하나씩 처리한다. 감사는 파일 몇 개만 받으므로 속도는 충분하다.
사용법: python3 scripts/static_server.py <폴더> [포트]
"""
from __future__ import annotations

import functools
import http.server
import socketserver
import sys


class Quiet(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.0"

    def log_message(self, *args):
        pass


def main() -> int:
    root = sys.argv[1] if len(sys.argv) > 1 else "."
    port = int(sys.argv[2]) if len(sys.argv) > 2 else 8191
    handler = functools.partial(Quiet, directory=root)
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", port), handler) as httpd:
        print(f"serving {root} on 127.0.0.1:{port}", flush=True)
        httpd.serve_forever()
    return 0


if __name__ == "__main__":
    sys.exit(main())
