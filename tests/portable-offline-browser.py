"""R04: a verified synthetic owner exports one authorized document through the .ulab UI.
A separate, guest-only recipient prepares the app (NOT the document), closes Chromium,
then opens the original archive and downloads its exact bytes without a running server.
No live account, backend, account password, hand-written archive, or crypto test double.
CHROME=/path/to/chromium python tests/portable-offline-browser.py
"""
import base64
import hashlib
import json
import os
import re
import socket
import tempfile
import time
from functools import partial
from pathlib import Path
from runpy import run_path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import Error, expect, sync_playwright

H = run_path(str(Path(__file__).with_name('file-cold-start-browser.py')))
UID, TOKEN = 'R04-fixture-owner-A', 'fixture-R04-owner-session'
PASSPHRASE, WRONG = 'Portable lesson for 7A', 'Incorrect test input'
LABEL, OMITTED = 'R04-Сабақ.txt', 'Not-selected.txt'
SOURCE = 'R04 · Atyrau\r\nСабақ үшін: ә, ғ, қ, ң, ө, ұ, ү, һ, і.\n'.encode() + b'last line\r\n'
DIGEST = hashlib.sha256(SOURCE).hexdigest()
FILES = {('0' * 35 + str(i) + '_' + base64.urlsafe_b64encode(n.encode()).decode().rstrip('=')):
         (n, data) for i, (n, data) in enumerate([(LABEL, SOURCE), (OMITTED, b'not selected')])}
HOST = urlsplit(re.search(r"export const endpoint = '([^']+)'", (H['ROOT'] / 'assets/js/files-config.js').read_text())[1]).hostname


def activate(el, width):
    el.tap() if width < 700 else el.press('Enter')


def create_archive(w, tmp, origin, lang, width):
    """Mock only the provider's documented read operations. Use production UI for export."""
    c = H['open_ctx'](w, tmp/'author', lang, width, False)
    calls = []
    try:
        def provider(route):
            req = route.request
            u = urlsplit(req.url)
            if u.hostname != HOST:
                return route.abort()
            headers = {'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
                       'Access-Control-Allow-Headers': req.headers.get('access-control-request-headers', 'authorization,apikey,content-type,x-client-info')}
            if req.method == 'OPTIONS':
                return route.fulfill(status=204, headers=headers)
            if req.headers.get('authorization') != 'Bearer ' + TOKEN:
                return route.fulfill(status=401, json={}, headers=headers)
            if req.method == 'GET' and u.path == '/auth/v1/user':
                calls.append('owner')
                return route.fulfill(json={'id': UID}, headers=headers)
            if req.method == 'POST' and u.path == '/storage/v1/object/list/teacher-files' and req.post_data_json['prefix'] == UID:
                calls.append('list')
                return route.fulfill(json=[{'id': 'R04-doc-'+str(i), 'name': k, 'created_at': '2026-01-01T00:00:00Z',
                                            'metadata': {'size': len(v[1])}} for i,(k,v) in enumerate(FILES.items())], headers=headers)
            if req.method == 'GET' and u.path.startswith('/rest/v1/lesson_labels'):
                return route.fulfill(json=[], headers=headers)
            for k, (name, data) in FILES.items():
                if req.method == 'GET' and u.path in ('/storage/v1/object/teacher-files/'+UID+'/'+k,
                                                       '/storage/v1/object/authenticated/teacher-files/'+UID+'/'+k):
                    calls.append(name)
                    return route.fulfill(body=data, content_type='text/plain', headers=headers)
            return route.abort()

        c.route('https://'+HOST+'/**', provider)
        p = c.pages[0]
        p.set_default_timeout(15000)
        p.goto(origin+'/robots.txt')
        p.evaluate("s=>localStorage.setItem('teacher-session',JSON.stringify(s))",
                   {'user': {'id': UID}, 'access_token': TOKEN, 'expires_at': int(time.time())+3600})
        p.goto(origin+'/my/?lang='+lang+'#files', wait_until='domcontentloaded')
        p.wait_for_function("id=>window.ULPrivate?.mode==='verified' && ULPrivate.verifiedId===id", arg=UID)
        q = p.locator
        expect(q('#tfList .tf-open')).to_have_count(2)
        activate(q('#tfFolder summary'), width)
        expect(q('#tfChoices input[type=checkbox]')).to_have_count(2)
        q('#tfChoices label').filter(has_text=LABEL).locator('input').check()
        expect(q('#tfChoices label').filter(has_text=OMITTED).locator('input')).not_to_be_checked()
        q('#tfKey').fill(PASSPHRASE)
        q('#tfAgain').fill(PASSPHRASE)
        activate(q('#tfFolderForm button[type=submit]'), width)
        out = q('#tfResult a[download]')
        with p.expect_download() as ev:
            activate(out, width)
        assert re.fullmatch(r'Ustaz-\d{4}-\d{2}-\d{2}\.ulab', ev.value.suggested_filename)
        target = tmp / ev.value.suggested_filename
        ev.value.save_as(target)
        assert target.stat().st_size > 10
        assert {'owner', 'list', LABEL} <= set(calls), calls
        return target
    finally:
        c.close()


def assert_guest(p):
    assert p.evaluate("!window.ULPrivate.verifiedId && !localStorage.getItem('teacher-session') && !sessionStorage.getItem('teacher-session')")
    expect(p.locator('#tfList .tf-open')).to_have_count(0)
    expect(p.locator('#tfUser')).to_have_count(0)


def prepare_guest(w, profile, origin, lang, width):
    c = H['open_ctx'](w, profile, lang, width, False)
    try:
        p = c.pages[0]
        p.goto(origin+'/my/?lang='+lang+'#files', wait_until='domcontentloaded')
        readiness = H['wait_prepared'](p)
        expect(p.locator('#tfFolder summary')).to_be_visible()
        assert_guest(p)
        return readiness['version']
    finally:
        c.close()


def cold_guest(w, profile, url, good, truncated, lang, width):
    c = H['open_ctx'](w, profile, lang, width, True)
    try:
        p = c.pages[0]
        p.set_default_timeout(15000)
        r = p.goto(url, wait_until='domcontentloaded')
        assert r and r.from_service_worker and r.headers.get('server-timing') == 'ul-saved'
        assert p.evaluate("!navigator.onLine && new URL(navigator.serviceWorker.controller.scriptURL).pathname==='/sw.js'")
        q = p.locator
        expect(q('#tfReady')).to_have_class(re.compile(r'\btf-ready\b'))
        assert_guest(p)
        activate(q('#tfFolder summary'), width)
        reject = 'Не удалось открыть архив' if lang == 'ru' else 'Мұрағат ашылмады'

        def open_file(path, key):
            q('#tfArchive').set_input_files(path)
            q('#tfKey').fill(key)
            activate(q('#tfFolderForm button[type=submit]'), width)

        for path, key in [(good, WRONG), (truncated, PASSPHRASE)]:
            # Reset between attempts, so the second assertion cannot reuse the first status.
            expect(q('#tfProgress')).to_be_empty()
            open_file(path, key)
            expect(q('#tfProgress')).to_contain_text(reject)
            expect(q('#tfProgress')).to_contain_text('.ulab')
            expect(q('#tfResult .tf-open')).to_have_count(0)
            expect(q('#tfDownload')).not_to_have_attribute('href', re.compile('.+'))
            activate(q('#tfFolder summary'), width)
            expect(q('#tfProgress')).to_be_empty()
            activate(q('#tfFolder summary'), width)

        open_file(good, PASSPHRASE)
        rows = q('#tfResult .tf-open')
        expect(rows).to_have_count(1)
        expect(rows).to_have_text(LABEL)
        activate(rows, width)
        expect(q('#tfBody pre')).to_contain_text('Сабақ үшін')
        with p.expect_download() as ev:
            activate(q('#tfDownload'), width)
        assert ev.value.suggested_filename == LABEL
        data = ev.value.path().read_bytes()
        assert data == SOURCE and hashlib.sha256(data).hexdigest() == DIGEST
        activate(q('#tfClose'), width)
        activate(q('#tfResult button:not(.tf-open)'), width)
        expect(q('#tfResult')).to_be_empty()
        expect(q('#tfDownload')).not_to_have_attribute('href', re.compile('.+'))
        assert_guest(p)
        return c.browser.version
    finally:
        c.close()


def virgin_offline(w, profile, url, lang, width):
    c = H['open_ctx'](w, profile, lang, width, True)
    try:
        p = c.pages[0]
        try:
            r = p.goto(url, wait_until='domcontentloaded', timeout=8000)
            assert not r or not r.ok, 'never-prepared profile unexpectedly received the app'
        except Error as e:
            assert any(s in str(e) for s in ('ERR_INTERNET_DISCONNECTED','ERR_CONNECTION_REFUSED','net::ERR_FAILED')), str(e)
        # Chromium commits its native error page asynchronously after goto reports the network error.
        p.wait_for_function("document.readyState === 'complete' && location.href !== 'about:blank'", timeout=8000)
        assert not p.evaluate('navigator.serviceWorker?.controller')
        assert p.locator('#tfFolder,#tfReady,#tfDownload').count() == 0
    finally:
        c.close()


def run(w, lang, width):
    with tempfile.TemporaryDirectory(prefix='r04-portable-') as folder:
        tmp = Path(folder)
        server = H['Server'](('127.0.0.1', 0), partial(H['Quiet'], directory=str(H['ROOT'])))
        port = server.server_port
        origin = f'http://127.0.0.1:{port}'
        th = Thread(target=server.serve_forever, daemon=True)
        th.start()
        recipient = tmp/'recipient-guest'
        try:
            archive = create_archive(w, tmp, origin, lang, width)
            version = prepare_guest(w, recipient, origin, lang, width)
        finally:
            server.shutdown()
            server.server_close()
            th.join()
        with socket.socket() as s:
            assert s.connect_ex(('127.0.0.1',port)) != 0, 'origin listener still running'
        broken = tmp/'interrupted-copy.ulab'
        broken.write_bytes(archive.read_bytes()[:8])  # disposable incomplete file copy, not a crypto test
        url = origin+'/my/?lang='+lang+'&test=r04-cold#files'
        browser = cold_guest(w, recipient, url, archive, broken, lang, width)
        virgin_offline(w, tmp/'never-prepared', url, lang, width)
        print('PASS R04 portable', json.dumps({'lang':lang, 'width':width, 'browser':browser, 'sw':version,
              'selected':1, 'omitted':1, 'bytes':len(SOURCE), 'sha256':DIGEST, 'origin':'stopped',
              'source':'ul-saved', 'wrongPassword':'rejected', 'truncatedCopy':'rejected',
              'newGuestPrepared':'round-trip; closed', 'newGuestUnprepared':'no app or controller'}), flush=True)


if __name__ == '__main__':
    with sync_playwright() as w:
        for lang in os.environ.get('TEST_LANGS', 'ru,kk').split(','):
            for width in map(int, os.environ.get('TEST_WIDTHS','390,1280').split(',')):
                run(w, lang, width)
