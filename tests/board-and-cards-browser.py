"""A11/T09–T10: synthetic classroom flows without external network requests."""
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

from playwright.sync_api import expect, sync_playwright

ROOT = Path(os.environ.get('T09_T10_REPO', Path(__file__).resolve().parents[1])).resolve()
OPEN = re.compile(r'\bopen\b')
FLIPPED = re.compile(r'\bis-flipped\b')


class BrowserTestServer(ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        # A browser can cancel a loopback resource request during navigation or context close.
        # This is not a page or scenario failure; preserve all other actual server exceptions.
        if isinstance(sys.exc_info()[1], (BrokenPipeError, ConnectionResetError)):
            return
        super().handle_error(request, client_address)


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def board(page, origin, lang, width, offline):
    p = page.locator
    response = page.goto(f'{origin}/app/board-game.html?lang={lang}')
    if offline:
        assert response.from_service_worker and not page.evaluate('navigator.onLine')
    if lang == 'kk':
        p('button[data-lang=kz]').click()
    p('#view-menu .hero-quick-actions button').nth(1).click()
    p('#constructor-sidebar-content input[type=range]').press('Home')
    expect(p('#c-cell-count-lbl')).to_have_text('15')
    p('#view-constructor button[onclick="app.testRunConstructorGame()"]').first.click()
    expect(p('#view-setup')).to_be_visible()
    p('#player-count-btns button').first.click()
    p('#setup-pname-0').fill('T09-A')
    p('#setup-pname-1').fill('T09-B')
    p('button[onclick="app.startGameFromSetup()"]').click()
    expect(p('#view-game')).to_be_visible()
    expect(p('#board-cells-layer .board-cell')).to_have_count(15)
    opener = p('#btn-print-cards')
    modal = p('#modal-print-cards')
    close = modal.locator('.modal-close-btn')
    def state():
        return page.evaluate('JSON.stringify([app.turnCount,app.currentPlayerIdx,app.players.map(x=>[x.position,x.score,x.stats.rolls]),app.moveHistory.length])')
    page.wait_for_function('window.scrollY === 0')
    before = state()
    page.evaluate('window.print=()=>{window.__t09Printed=(window.__t09Printed||0)+1}')
    if width == 320:
        page.wait_for_function('''() => {
            const el=document.getElementById('btn-print-cards'), r=el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }''')
        opener.tap()
    else:
        opener.press('Enter')
    expect(modal).to_have_class(OPEN)
    page.wait_for_function('window.__t09Printed===1')
    expect(close).to_be_focused()
    expect(close).to_have_attribute('aria-label', 'Жабу' if lang == 'kk' else 'Закрыть')
    page.wait_for_function('''() => {
        const r=document.getElementById('btn-close-print-cards').getBoundingClientRect();
        return r.width >= 43.99 && r.height >= 43.99;
    }''')
    box = close.bounding_box()
    if width == 320:
        assert box['width'] >= 43.99 and box['height'] >= 43.99
        assert box['x'] >= 0 and box['x'] + box['width'] <= width, box
    page.keyboard.press('Escape')
    expect(modal).not_to_have_class(OPEN)
    expect(opener).to_be_focused()
    assert state() == before, (before, state())
    opener.press('Enter')
    expect(close).to_be_focused()
    page.keyboard.press('Tab')
    expect(close).to_be_focused()
    page.keyboard.press('Enter')
    expect(modal).not_to_have_class(OPEN)
    expect(opener).to_be_focused()
    assert state() == before, (before, state())
    opener.press('Enter')
    if width == 320:
        close.tap()
    else:
        close.click()
    expect(modal).not_to_have_class(OPEN)
    expect(opener).to_be_focused()
    assert state() == before, (before, state())
    expect(p('#btn-roll-dice')).to_be_enabled()
    return f"15 cells; close {box['width']:.0f}×{box['height']:.0f}; Escape, Enter, pointer, focus and unchanged turn"


def cards(page, origin, lang, width, offline):
    p = page.locator
    response = page.goto(f'{origin}/app/card-constructor.html?lang={lang}')
    expected = [('T10 Ә','Жауап A'), ('T10 Қ','Жауап B')]
    if offline:
        assert response.from_service_worker and not page.evaluate('navigator.onLine')
    p('button[onclick="confirmResetDeck()"]').click()
    p('dialog[open] [data-v="1"]').click()
    p('#deckTitleInput').fill('T10')
    p('#deckSubjectInput').fill('T10 subject')
    for front, back in expected:
        p('#cardFrontTitle').fill(front)
        p('#cardBackContent').fill(back)
        p('button[onclick="saveCurrentCard()"]').click()
    expect(p('#deckTitleInput')).to_have_value('T10')
    expect(p('#deckCounter')).to_have_text('2')
    def stored():
        return page.evaluate("window.ULPrivate.local.getItem('ustazlab_card_set_v1')")
    before = stored()
    assert before
    seen = []
    def dismiss(dialog):
        seen.append(dialog.type)
        dialog.dismiss()
    page.on('dialog', dismiss)
    inputs = [
        ('confirm', json.dumps({'title':'Replacement','cards':[{'id':'x','frontTitle':'New','backContent':'Other'}]}).encode()),
        ('alert', b'{"cards":['),
        ('alert', b'{"cards":[{"id":"bad","frontTitle":"","backContent":"Other"}]}'),
        ('alert', b'{"title":{},"cards":[{"id":"bad","frontTitle":"New","backContent":"Other"}]}'),
        ('alert', b'{"cards":[{"id":"bad","frontTitle":"New","backContent":"Other","frontSub":25}]}'),
    ]
    for kind, content in inputs:
        with page.expect_event('dialog'):
            p('#jsonFileInput').set_input_files({'name':'t10.json','mimeType':'application/json','buffer':content})
        assert seen[-1] == kind and stored() == before, seen
        expect(p('#deckTitleInput')).to_have_value('T10')
        expect(p('#deckCounter')).to_have_text('2')
    p('#btnTabStudy').click()
    expect(p('#studyFrontTitle')).to_have_text(expected[0][0])
    expect(p('#studyBackContent')).to_have_text(expected[0][1])
    if width == 320:
        p('#studyCardInner').tap()
    else:
        p('#studyDeckTitle').click()
        page.keyboard.press('Space')
    expect(p('#studyCardInner')).to_have_class(FLIPPED)
    page.keyboard.press('ArrowRight')
    expect(p('#studyFrontTitle')).to_have_text(expected[1][0])
    expect(p('#studyCardInner')).not_to_have_class(FLIPPED)
    p('button[onclick="prevStudyCard()"]').click()
    expect(p('#studyFrontTitle')).to_have_text(expected[0][0])
    p('#btnTabEditor').click()
    with page.expect_download() as download:
        p('button[onclick="exportDeckJson()"]').click()
    exported = json.loads(Path(download.value.path()).read_text())
    assert [(c['frontTitle'], c['backContent']) for c in exported['cards']] == expected
    assert stored() == before
    page.reload()
    expect(p('#deckTitleInput')).to_have_value('T10')
    expect(p('#deckCounter')).to_have_text('2')
    if offline:
        page.remove_listener('dialog', dismiss)
        page.on('dialog', lambda dialog: dialog.accept() if dialog.type == 'confirm' else dialog.dismiss())
        legacy = {'title':'T10 legacy','cards':[{'id':'legacy','frontTitle':'Legacy term','backContent':'Legacy answer','frontImage':None}]}
        with page.expect_event('dialog') as decision:
            p('#jsonFileInput').set_input_files({'name':'legacy.json','mimeType':'application/json','buffer':json.dumps(legacy).encode()})
        assert decision.value.type == 'confirm'
        expect(p('#deckTitleInput')).to_have_value('T10 legacy')
        p('#btnTabGrid').click()
        expect(p('.grid-card-preview')).to_have_count(1)
        expect(p('.grid-card-preview')).to_contain_text('Legacy term')
    return 'cancel and malformed files keep original bytes; flip, next/back, JSON export, reload and legacy import offline'


def main():
    server = BrowserTestServer(('127.0.0.1', 0), partial(Quiet, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}'
    args = ['--no-sandbox', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost']
    chrome = os.environ.get('CHROME') or os.environ.get('T08_CHROMIUM') or which('chromium')
    failures = []
    try:
        with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
            for lang in ('ru', 'kk'):
                for width in (320, 1280):
                    for name, check in [('T09', board), ('T10', cards)]:
                        profile = Path(temp) / f'{lang}-{width}-{name}'
                        route = '/app/board-game.html' if name == 'T09' else '/app/card-constructor.html'
                        for offline in (False, True):
                            ctx = pw.chromium.launch_persistent_context(profile, executable_path=chrome, headless=True, args=args, viewport={'width': width, 'height': 844}, has_touch=(width == 320), reduced_motion='reduce')
                            ctx.set_offline(offline)
                            page = ctx.pages[0]
                            page.set_default_timeout(4500)
                            errors = []
                            page.on('pageerror', lambda exc: errors.append(str(exc)))
                            mode = 'offline' if offline else 'online'
                            try:
                                result = check(page, origin, lang, width, offline)
                                assert not errors, errors
                                if not offline:
                                    page.wait_for_function("async path => !!(navigator.serviceWorker.controller && await (await caches.open('ul-pages')).match(path))", arg=route, timeout=18000)
                                print('PASS', name, lang, width, mode, result, flush=True)
                            except Exception as exc:
                                failures.append((name, lang, width, mode, str(exc)))
                                print('FAIL', name, lang, width, mode, str(exc), flush=True)
                            finally:
                                ctx.close()
    finally:
        server.shutdown()
        server.server_close()
    print('Failures:', json.dumps(failures, ensure_ascii=False))
    return bool(failures)


if __name__ == '__main__':
    sys.exit(main())
