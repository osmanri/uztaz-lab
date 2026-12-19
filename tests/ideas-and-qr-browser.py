"""A11/T11–T12: Playwright + Pillow + system libzbar; set CHROME if needed."""
from ctypes import CDLL, c_int, c_size_t, c_uint, c_ulong, c_void_p, string_at
from ctypes.util import find_library
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread
import json
import os
import re
import sys
import tempfile

from PIL import Image
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = 'https://example.org/ustaz?q=t12-offline'
TITLE = 'Ұсыныстар' * 12
NOTE = 'Оқушылардың ұсынысы: уақыт қалдыру.'
STORAGE = "window.ULPrivate.local.getItem('ustazlab_ideaboard_state')"


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError):
            pass  # Chromium can cancel redundant preload requests.


def decode_png(path):
    """Decode the downloaded image outside the generator using ZBar."""
    library = find_library('zbar')
    if not library:
        raise RuntimeError('Install the system libzbar library for independent QR decoding')
    z = CDLL(library)
    signatures = [
        ('zbar_image_scanner_create', c_void_p, []),
        ('zbar_image_create', c_void_p, []),
        ('zbar_image_set_format', None, [c_void_p, c_ulong]),
        ('zbar_image_set_size', None, [c_void_p, c_uint, c_uint]),
        ('zbar_image_set_data', None, [c_void_p, c_void_p, c_ulong, c_void_p]),
        ('zbar_scan_image', c_int, [c_void_p, c_void_p]),
        ('zbar_image_first_symbol', c_void_p, [c_void_p]),
        ('zbar_symbol_get_type', c_int, [c_void_p]),
        ('zbar_symbol_get_data', c_void_p, [c_void_p]),
        ('zbar_symbol_get_data_length', c_size_t, [c_void_p]),
        ('zbar_image_destroy', None, [c_void_p]),
        ('zbar_image_scanner_destroy', None, [c_void_p]),
    ]
    for name, ret, args in signatures:
        f = getattr(z, name)
        f.restype, f.argtypes = ret, args
    with Image.open(path) as source:
        greyscale = source.convert('L')
    data = greyscale.tobytes()
    scanner, image = z.zbar_image_scanner_create(), z.zbar_image_create()
    try:
        z.zbar_image_set_format(image, int.from_bytes(b'Y800', 'little'))
        z.zbar_image_set_size(image, *greyscale.size)
        z.zbar_image_set_data(image, data, len(data), None)
        if z.zbar_scan_image(scanner, image) != 1:
            return None
        code = z.zbar_image_first_symbol(image)
        assert z.zbar_symbol_get_type(code) == 64  # ZBAR_QRCODE
        return string_at(z.zbar_symbol_get_data(code), z.zbar_symbol_get_data_length(code)).decode()
    finally:
        z.zbar_image_destroy(image)
        z.zbar_image_scanner_destroy(scanner)


def board(page, lang, offline):
    p = page.locator
    columns = p('#columnsWorkspace .board-column')
    create = p('#columnsWorkspace .add-column-card')
    if offline:
        old = columns.filter(has_text=TITLE)
        expect(old).to_have_count(0) # Temporary scope was closed; do not show its notes in a new tab.
    p('#btnModeColumns').click()
    start = columns.count()
    title = TITLE + ('Офлайн' if offline else '')
    choices = [title, None, '   ']
    handled = []
    def answer(dialog):
        handled.append((dialog.type, dialog.message))
        value = choices.pop(0)
        if value is None:
            dialog.dismiss()
        else:
            dialog.accept(value)

    page.on('dialog', answer)
    with page.expect_event('dialog'):
        create.press('Enter')
    expect(columns).to_have_count(start + 1)
    col = columns.filter(has_text=title)
    header = col.locator('.column-title-editable')
    expect(header).to_have_text(title)
    expect(col.locator('.column-add-btn')).to_be_focused()
    assert col.locator('.column-header').evaluate('(el) => el.scrollWidth <= el.clientWidth + 2')
    before = page.evaluate(STORAGE)
    for _ in range(2):
        with page.expect_event('dialog'):
            create.press('Enter')
    assert len(handled) == 3
    assert all(kind == 'prompt' and ('баған' if lang == 'kk' else 'колонки') in message for kind, message in handled)
    expect(create).to_be_focused()
    assert page.evaluate(STORAGE) == before
    expect(columns).to_have_count(start + 1)
    add_note = col.locator('.column-add-btn')
    if page.evaluate('navigator.maxTouchPoints > 0'):
        add_note.tap()
    else:
        add_note.press('Enter')
    note = col.locator('textarea')
    expect(note).to_be_focused()
    note.fill(NOTE)
    expect(col.locator('.column-badge')).to_have_text('1')
    persisted = page.evaluate(STORAGE)
    assert persisted and persisted != before
    response = page.reload()
    if offline:
        assert response.from_service_worker
    expect(col.locator('textarea')).to_have_value(NOTE)
    assert page.evaluate(STORAGE) == persisted
    return 'long title wraps; Cancel and blank preserve original bytes; keyboard focus and replay'


def qr(page, lang, offline):
    p = page.locator
    refresh = p('button[onclick="renderQrCode()"]')
    field = p('#inputUrl')
    status = p('#qrStatusBadge')
    png = p('button[onclick="downloadPng()"]')
    outputs = []
    page.on('download', lambda file: outputs.append(file.suggested_filename))
    requests = []
    page.on('request', lambda r: requests.append((r.url, r.post_data or '')))
    field.fill(URL)
    refresh.press('Enter')
    expect(status).not_to_have_class(re.compile(r'\berror\b'))
    with page.expect_download() as result:
        png.press('Enter')
    downloaded = result.value
    assert downloaded.suggested_filename.endswith('.png')
    assert decode_png(downloaded.path()) == URL
    field.fill('')
    refresh.press('Enter')
    expect(status).to_have_class(re.compile(r'\berror\b'))
    expect(status).to_have_text('QR-код жасау үшін өрісті толтырыңыз' if lang == 'kk' else 'Заполните поле для QR-кода')
    assert not p('#printQrImage').get_attribute('src')
    field.fill('https://example.org/t12-offline/' + 'q' * 3200)
    refresh.press('Enter')
    expect(status).to_have_class(re.compile(r'\berror\b'))
    assert not p('#printQrImage').get_attribute('src')
    field.fill(URL)
    refresh.press('Enter')
    with page.expect_download() as result:
        png.press('Enter')
    assert decode_png(result.value.path()) == URL
    assert len(outputs) == 2, outputs
    assert not any('t12-offline' in u or 't12-offline' in data for u, data in requests), requests
    return 'actual PNG decoded by ZBar; blank/overflow cleared; regenerate; no input requests'


def main():
    chrome = os.environ.get('CHROME') or which('chromium')
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}'
    args = ['--no-sandbox', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost']
    failures = []
    try:
        with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
            for lang in ('ru', 'kk'):
                for width in (320, 390, 768, 1280):
                    for name, slug, check in [('T11', 'idea-board', board), ('T12', 'qr-generator', qr)]:
                        profile = Path(temp) / f'{lang}-{width}-{name}'
                        route = f'/app/{slug}.html'
                        for offline in (False, True):
                            ctx = pw.chromium.launch_persistent_context(profile, executable_path=chrome, headless=True, args=args, viewport={'width': width, 'height': 844}, has_touch=(width <= 390), reduced_motion='reduce', accept_downloads=True)
                            ctx.set_offline(offline)
                            page = ctx.pages[0]
                            page.set_default_timeout(4000)
                            errors = []
                            page.on('pageerror', lambda exc: errors.append(str(exc)))
                            mode = 'offline' if offline else 'online'
                            try:
                                response = page.goto(origin + route + f'?lang={lang}')
                                if offline:
                                    assert response.from_service_worker and not page.evaluate('navigator.onLine')
                                    selector = '#btnModeColumns' if name == 'T11' else '#inputUrl'
                                    if not page.locator(selector).count():
                                        detail = page.evaluate('''async path => {
                                            const r = await (await caches.open('ul-pages')).match(path);
                                            return { title: document.title, url:location.href, cache:r ? (await r.text()).slice(0,300) : null };
                                        }''', route)
                                        raise AssertionError(detail)
                                expect(page.locator('html')).to_have_attribute('lang', re.compile(rf'^{lang}(?:-[A-Z]{{2}})?$'))
                                result = check(page, lang, offline)
                                assert not errors, errors
                                if not offline:
                                    page.wait_for_function("""async path => {
                                        if (!navigator.serviceWorker.controller) return false;
                                        const meta = await (await caches.open('ul-meta')).match('/__ul-offline-status');
                                        if (!meta) return false;
                                        const status = await meta.json();
                                        return status.extra && !status.busy && !!(await (await caches.open('ul-pages')).match(path));
                                    }""", arg=route, timeout=25000)
                                print('PASS', name, lang, width, mode, result, flush=True)
                            except Exception as exc:
                                failures.append((name, lang, width, mode, str(exc)))
                                print('FAIL', *failures[-1], flush=True)
                            finally:
                                ctx.close()
    finally:
        server.shutdown()
        server.server_close()
    print('Failures:', json.dumps(failures, ensure_ascii=False))
    return bool(failures)


if __name__ == '__main__':
    sys.exit(main())
