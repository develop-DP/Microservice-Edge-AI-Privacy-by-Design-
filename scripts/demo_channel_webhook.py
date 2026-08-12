#!/usr/bin/env python3
"""Minimal Zero-PII channel webhook receiver for Edge-AI demos.

Usage:
  python scripts/demo_channel_webhook.py
  # or: scripts\\demo-channel-webhook.cmd

Then set CHANNEL_WEBHOOK_URL=http://127.0.0.1:9099/webhook and restart backend.
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer

HOST = "127.0.0.1"
PORT = 9099
PATH = "/webhook"

PII_HINTS = ("phone", "telephone", "email", "msisdn", "nom", "name", "mobile")


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt: str, *args) -> None:  # quieter
        sys.stderr.write("[%s] %s\n" % (self.log_date_time_string(), fmt % args))

    def do_POST(self) -> None:
        if self.path.rstrip("/") != PATH.rstrip("/"):
            self.send_response(404)
            self.end_headers()
            self.wfile.write(b'{"error":"not found"}')
            return
        length = int(self.headers.get("Content-Length", "0") or 0)
        raw = self.rfile.read(length) if length else b""
        ts = datetime.now(timezone.utc).isoformat()
        print("\n=== webhook %s ===" % ts)
        print("Content-Type:", self.headers.get("Content-Type", ""))
        try:
            payload = json.loads(raw.decode("utf-8") or "{}")
            print(json.dumps(payload, ensure_ascii=False, indent=2))
            flat = json.dumps(payload).lower()
            hits = [k for k in PII_HINTS if k in flat and k not in ("name",)]
            # destinationToken is expected; flag only obvious PII keys at top level
            top_keys = {str(k).lower() for k in payload.keys()} if isinstance(payload, dict) else set()
            bad = top_keys & {"phone", "telephone", "email", "msisdn", "mobile"}
            if bad:
                print("!! ALERTE Zero-PII : clés suspectes", sorted(bad))
            else:
                print("OK Zero-PII (pas de téléphone/e-mail en clair dans les clés)")
        except Exception as exc:  # noqa: BLE001
            print("raw:", raw[:500])
            print("parse error:", exc)
        body = b'{"status":"accepted","provider":"demo-webhook"}'
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        body = (
            b'{"service":"edgeia-demo-channel-webhook","path":"/webhook","hint":"POST JSON Zero-PII"}'
        )
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def main() -> int:
    httpd = HTTPServer((HOST, PORT), Handler)
    print("Demo channel webhook listening on http://%s:%s%s" % (HOST, PORT, PATH))
    print("Set CHANNEL_WEBHOOK_URL=http://%s:%s%s then restart backend." % (HOST, PORT, PATH))
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nstopped")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
