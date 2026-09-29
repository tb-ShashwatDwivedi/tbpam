#!/usr/bin/env python3
"""
HTTP -> ICAP bridge for c-icap virus_scan service.

Framing matches c-icap-client (which is verified to work):
  - ICAP headers include `Allow: 204`
  - body is sent chunked: <hexlen>\r\n<body>\r\n0\r\n\r\n
  - no preview negotiation (send everything up-front)
  - read response until ICAP framing is complete (204 headers, or
    200 chunked body's 0\r\n\r\n terminator)
"""
import socket, json, logging, sys, re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ICAP_HOST    = "127.0.0.1"
ICAP_PORT    = 1344
ICAP_SERVICE = "virus_scan"
LISTEN_ADDR  = "0.0.0.0"
LISTEN_PORT  = 8088
MAX_BODY     = 200 * 1024 * 1024
SOCK_TIMEOUT = 20

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("icap-http")


def recv_icap_response(sock: socket.socket) -> bytes:
    """Read one complete ICAP response (200 with chunked body, or 204)."""
    sock.settimeout(SOCK_TIMEOUT)
    buf = b""

    while True:
        try:
            chunk = sock.recv(65536)
        except socket.timeout:
            break
        if not chunk:
            break
        buf += chunk

        # Interim 100 Continue — keep reading
        if buf.startswith(b"ICAP/1.0 100"):
            continue

        # Do we have headers yet?
        if b"\r\n\r\n" not in buf:
            continue

        first = buf.split(b"\r\n", 1)[0]
        # 204 Unmodified — no body
        if b" 204 " in first:
            return buf
        # 200 with chunked body — wait for terminator
        if b"0\r\n\r\n" in buf:
            return buf
        # Otherwise keep reading
    return buf


def icap_scan(body: bytes) -> dict:
    # Encapsulated HTTP request headers
    http_hdr = (
        b"POST /upload HTTP/1.1\r\n"
        b"Host: icap-http-wrapper\r\n"
        b"Content-Type: application/octet-stream\r\n"
        b"Content-Length: " + str(len(body)).encode() + b"\r\n"
        b"\r\n"
    )

    # Body chunked as ICAP requires
    body_chunked = f"{len(body):x}\r\n".encode() + body + b"\r\n0\r\n\r\n"

    # ICAP request — Allow: 204 lets c-icap return a short response for clean files
    icap_hdr = (
        f"REQMOD icap://{ICAP_HOST}:{ICAP_PORT}/{ICAP_SERVICE} ICAP/1.0\r\n"
        f"Host: {ICAP_HOST}:{ICAP_PORT}\r\n"
        f"Allow: 204\r\n"
        f"Encapsulated: req-hdr=0, req-body={len(http_hdr)}\r\n"
        f"\r\n"
    ).encode()

    s = socket.create_connection((ICAP_HOST, ICAP_PORT), timeout=SOCK_TIMEOUT)
    s.sendall(icap_hdr + http_hdr + body_chunked)

    try:
        resp = recv_icap_response(s)
    finally:
        try:
            s.close()
        except Exception:
            pass

    text = resp.decode(errors="replace")

    # ICAP can return:
    #   200 + X-Infection-Found  -> infected
    #   200 without X-Infection  -> clean (c-icap may still return 200 for modified body)
    #   204 Unmodified           -> clean
    infected = "X-Infection-Found" in text
    threat = None
    m = re.search(r"X-Infection-Found:[^\r\n]*?Threat=([^;\r\n]+)", text, re.IGNORECASE)
    if m:
        threat = m.group(1).strip()

    return {
        "clean":    not infected,
        "infected": infected,
        "threat":   threat,
        "action":   "block" if infected else "allow",
        "_status":  text.split(b"\r\n".decode(), 1)[0] if isinstance(text, str) else "",
    }


class Handler(BaseHTTPRequestHandler):
    server_version = "ICAPHTTPWrapper/1.0"

    def _send_json(self, code, obj):
        payload = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        if self.path == "/health":
            self._send_json(200, {"status": "ok"})
        else:
            self._send_json(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/scan":
            return self._send_json(404, {"error": "not found"})
        try:
            length = int(self.headers.get("Content-Length", "0") or "0")
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_BODY:
            return self._send_json(400, {"error": f"bad size ({length})"})
        body = self.rfile.read(length)

        try:
            verdict = icap_scan(body)
        except Exception as e:
            log.exception("icap_scan failed")
            return self._send_json(502, {"error": f"icap error: {e}"})

        log.info("scan peer=%s size=%d infected=%s threat=%s",
                 self.client_address[0], len(body),
                 verdict["infected"], verdict["threat"])

        verdict.pop("_status", None)   # don't leak debug field
        self._send_json(200, verdict)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    srv = ThreadingHTTPServer((LISTEN_ADDR, LISTEN_PORT), Handler)
    log.info(f"listening on {LISTEN_ADDR}:{LISTEN_PORT}")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
