"""Serve only OpenCode's boot module, with the local status bar attached."""
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


class Boot(BaseHTTPRequestHandler):
    def do_GET(self):
        if urlsplit(self.path).path not in ("/", "/boot.js"):
            return self.send_error(404)
        upstream = HTTPConnection("127.0.0.1", 4096, timeout=8)
        try:
            upstream.request("GET", "/boot.js")
            res = upstream.getresponse()
            body = res.read()
            if res.status != 200 or "javascript" not in res.getheader("Content-Type", ""):
                return self.send_error(502)
        except OSError:
            return self.send_error(502)
        finally:
            upstream.close()
        try:
            web = Path(__file__).parent
            model = (web.parent / "gui" / "model.js").read_bytes()
            body += (b"\n;(()=>{const module={exports:{}};\n" + model +
                     b"\nconst quotaUI=module.exports;\n" + (web / "bar.js").read_bytes() + b"\n})();")
        except OSError:
            pass
        self.send_response(200)
        self.send_header("Content-Type", "text/javascript; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command == "GET":
            self.wfile.write(body)

    do_HEAD = do_GET

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 4197), Boot).serve_forever()
