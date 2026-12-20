"""Q02: first controlled Home → report, before the bulk fill reaches it.
Synthetic loopback only, no external hosts. CHROME may point to Chromium.
"""
import os, shutil
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ROUTE = '/sor-analysis'
QUERY = 'demo=1'
visited = []


class Origin(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def copyfile(self, src, dst):
        try:
            super().copyfile(src, dst)
        except (BrokenPipeError, ConnectionResetError):
            pass  # the fresh context was already closed

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def do_GET(self):
        u = urlsplit(self.path)
        if u.path == '/must-not-follow':
            visited.append(self.path)
            self.send_error(404)
            return
        if u.path.rstrip('/') == ROUTE:
            visited.append(self.path)
            if not u.query:  # deterministic first install: this page isn't saved yet
                self.send_error(503)
                return
            mode = self.server.mode
            if mode == 'reverse' and u.path.endswith('/'):
                self.send_response(308)
                self.send_header('Location', ROUTE + '?' + u.query)
                self.end_headers()
                return
            if mode in ('direct', 'reverse') and u.path == ROUTE:
                self.path = ROUTE + '/index.html?' + u.query
            if u.path.endswith('/') and mode == 'redirect-chain':
                self.send_response(302)
                self.send_header('Location', '/must-not-follow')
                self.end_headers()
                return
            if u.path.endswith('/') and mode == 'wrong-bytes':
                self.send_response(200)
                self.send_header('Content-Type', 'text/html')
                self.end_headers()
                self.wfile.write(b'<html><title>unverified payload</title></html>')
                return
        super().do_GET()


def main():
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Origin, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}'
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.getenv('CHROME') or shutil.which('chromium'),
                args=['--no-sandbox', '--no-proxy-server', '--disable-background-networking',
                      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
            for mode in ('directory', 'direct', 'reverse', 'wrong-bytes', 'redirect-chain'):
                server.mode = mode
                ctx = browser.new_context()
                try:
                    p = ctx.new_page()
                    p.goto(origin + '/', wait_until='domcontentloaded')
                    p.wait_for_function('!!navigator.serviceWorker.controller')
                    cache = "(async()=>{const c=await caches.open('ul-pages');return (await c.match('/sor-analysis'))?.headers.get('x-ul-content')||null})()"
                    assert not p.evaluate(cache), 'report should not be saved yet'
                    target = ROUTE + ('/' if mode == 'reverse' else '') + '?' + QUERY
                    visited.clear()
                    if mode == 'directory':
                        p.locator('button[aria-controls="tdChoose"]').click()
                        link = p.locator('a[href="/sor-analysis?demo=1"]').first
                        with p.expect_navigation(wait_until='domcontentloaded') as nav:
                            link.click()
                        response = nav.value
                    else:
                        response = p.goto(origin + target, wait_until='domcontentloaded')
                    assert response.from_service_worker
                    probe = [s for s in visited if '?' in s]
                    valid = mode in ('directory', 'direct', 'reverse')
                    detail = (p.title(), probe, response.headers.get('server-timing'), p.url)
                    assert (p.locator('#anGo').count() == 1) == valid, detail
                    assert p.url == origin + target, detail
                    if valid:
                        assert response.headers.get('x-ul-content') and not response.headers.get('server-timing'), detail
                        p.wait_for_function(cache)
                        assert probe == [target] + ([] if mode == 'direct' else
                            [ROUTE + ('/' if mode == 'directory' else '') + '?' + QUERY]), detail
                    else:
                        assert p.title() != 'unverified payload' and not p.evaluate(cache), detail
                        assert ROUTE + '/?' + QUERY in probe and '/must-not-follow' not in visited, detail
                    print('PASS', mode, detail, flush=True)
                finally:
                    ctx.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == '__main__':
    main()
