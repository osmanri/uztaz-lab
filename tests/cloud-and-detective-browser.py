"""A11/T13–T14: content, retry, geometry and persistence in real Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread
from xml.etree.ElementTree import parse

from PIL import Image
import json
import os
import re
import sys
import tempfile

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
LONG = 'электрлендірілмегендіктеріңізден'
WORDS = f'{LONG.upper()} {LONG} {LONG} БІЛІМ білім сабақ пікір ынтымақ'
CASE = 'case_math_formula'
STORAGE = "JSON.parse(localStorage.getItem('ustazlab_detective_game_v1'))"


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError):
            pass


def cloud(page, lang, offline):
    p = page.locator
    input_ = p('#rawTextInput')
    svg = p('#cloudSvg')
    def measure():
        bounds = svg.evaluate('''el => {
            const view = el.getBoundingClientRect();
            return [...el.querySelectorAll('text[data-word]')].map(t => {
                const box = t.getBoundingClientRect();
                return {word:t.dataset.word, count:Number(t.dataset.count), visible:box.width>0 && box.height>0,
                    inside:box.left >= view.left-1 && box.top >= view.top-1 && box.right <= view.right+1 && box.bottom <= view.bottom+1};
            });
        }''')
        assert len(bounds) == 5, bounds
        assert all(x['inside'] and x['visible'] for x in bounds), bounds
        assert {x['word']: x['count'] for x in bounds} == {LONG: 3, 'білім': 2, 'сабақ': 1, 'пікір': 1, 'ынтымақ': 1}
    if offline:
        expect(input_).to_have_value(WORDS)
        measure()
    else:
        input_.fill(WORDS)
    p('#checkShowFreq').check()
    p('#btnBuildCloud').press('Enter')
    expect(svg.locator(f'[data-word="{LONG}"]')).to_have_text(f'{LONG} (3)')
    for _ in range(3):
        measure()
        expect(p('#wordsTableBody tr').filter(has_text=LONG).locator('td').nth(2)).to_have_text('3')
        p('#btnReshuffleCloud').press('Enter')
    with page.expect_download() as exported:
        p('#btnExportSvg').press('Enter')
    exported_svg = parse(exported.value.path()).getroot()
    assert exported_svg.attrib['viewBox'] == '0 0 900 560'
    assert any(el.text == f'{LONG} (3)' for el in exported_svg.findall('{http://www.w3.org/2000/svg}text'))
    with page.expect_download() as exported:
        p('#btnExportPng').press('Enter')
    with Image.open(exported.value.path()) as png:
        assert png.size == (1800, 1120) and png.convert('RGB').getextrema() != ((255,255),)*3
    input_.fill('')
    p('#btnBuildCloud').press('Enter')
    expect(svg).to_be_hidden()
    expect(p('#cloudPlaceholder')).to_be_visible()
    page.reload()
    expect(input_).to_have_value('')
    expect(svg).to_be_hidden()
    input_.fill(WORDS)
    p('#btnBuildCloud').press('Enter')
    measure()
    return '5 full labels, longest ×3 and consistent frequency, redraw, SVG, blank, saved replay'


def detective(page, lang, offline):
    p = page.locator
    card = p('#menu-cases-grid .case-card').first
    selection = '[name=final-hypothesis][value="hyp_m_theft"]'
    correct = '[name=final-hypothesis][value="hyp_m_mistake"]'
    report = p('#final-report-form-container')
    draft = report.locator('#final-student-reasoning')
    choose_report = lambda: p('[data-tab="report"]').press('Enter')
    menu = p('#view-game button[onclick*="view-menu"]').last
    submit = report.locator('button[onclick="app.submitFinalReport()"]')
    results = p('#view-results')
    state = lambda: page.evaluate(STORAGE)
    if lang == 'kk' and not offline:
        p('.lang-btn[data-lang=kz]').click()
    if offline:
        assert state()['activeCaseId'] == CASE
    card.click()
    expect(p('#view-game')).to_be_visible()
    choose_report()
    if not offline:
        expect(results).to_be_hidden()
        expect(p('#report-feedback')).to_be_empty()
        report.locator(selection).check()
        draft.fill('Тестовая версия: проверю улики')
        submit.press('Enter')
        expect(results).to_be_hidden()
        expect(report).to_be_visible()
        expect(p('#report-feedback')).to_contain_text(re.compile(r'\S'))
        expect(draft).to_have_value('Тестовая версия: проверю улики')
        assert not any(x['caseId'] == CASE for x in state()['solvedHistory'])
        p('[data-tab="journal"]').press('Enter')
        p('#journal-tabs-content button[onclick*="puz_m_max_area"]').click()
        modal = p('#modal-puzzle-runner')
        expect(modal).to_be_visible()
        expect(p('#puzzle-hint-slot')).to_be_empty()
        p('#puzzle-text-input').fill('120')
        p('#puzzle-text-input').press('Enter')
        expect(p('#puzzle-feedback')).to_contain_text(re.compile(r'\S'))
        p('#btn-puzzle-hint').press('Enter')
        expect(p('#puzzle-hint-slot')).to_contain_text('S = a * b')
        assert '(2a)' not in p('#puzzle-hint-slot').inner_text()
        p('#puzzle-text-input').fill('900')
        p('#puzzle-text-input').press('Enter')
        expect(p('#puzzle-feedback')).to_contain_text(re.compile(r'\S'))
        p('#btn-close-puzzle').press('Enter')
        expect(modal).to_be_hidden()
        assert 'puz_m_max_area' in state()['solvedPuzzleIds']
        menu.click()
        card.click()
        choose_report()
    expect(report.locator(selection)).to_be_checked()
    expect(draft).to_have_value('Тестовая версия: проверю улики')
    assert 'puz_m_max_area' in state()['solvedPuzzleIds']
    if offline:
        report.locator(correct).check()
        submit.press('Enter')
        expect(results).to_be_visible()
        expect(results.locator('.debrief-score-wheel')).to_contain_text('/ 100')
        history = [x for x in state()['solvedHistory'] if x['caseId']==CASE and x['isSuccess']]
        assert len(history) == 1, history
        results.locator('button[onclick*="view-menu"]').click()
        expect(card.locator('.case-status-pill')).to_have_class(re.compile(r'\bsolved\b'))
        p('#menu-cases-grid .case-card').nth(1).click()
        expect(p('#view-game')).to_be_visible()
        expect(p('#modal-puzzle-runner')).to_be_hidden()
        assert 'Истина восстановлена' not in p('#view-game').inner_text()
        assert state()['activeCaseId'] != CASE
        assert 'puz_m_max_area' not in state()['solvedPuzzleIds']
    return 'wrong version retries; correct puzzle hint; draft/puzzle persist; finish and no carryover'


def wait_for_cache(page, routes):
    page.wait_for_function("""async paths => {
        if (!navigator.serviceWorker.controller) return false;
        const meta = await (await caches.open('ul-meta')).match('/__ul-offline-status');
        if (!meta) return false;
        const status = await meta.json();
        if (!status.extra || status.busy) return false;
        const pages = await caches.open('ul-pages');
        return (await Promise.all(paths.map(path => pages.match(path)))).every(Boolean);
    }""", arg=routes, timeout=25000)


def main():
    chrome = os.environ.get('CHROME') or which('chromium')
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}'
    args = ['--no-sandbox', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost']
    cases = [('T13','/app/word-cloud.html',cloud), ('T14','/app/detective-game.html',detective)]
    failures = []
    widths = tuple(map(int, os.environ.get('TEST_WIDTHS', '320,390,768,1280').split(',')))
    try:
        with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
            for lang in ('ru', 'kk'):
                for width in widths:
                    profile = Path(temp) / f'{lang}-{width}'
                    for offline in (False, True):
                        ctx = pw.chromium.launch_persistent_context(profile, executable_path=chrome, headless=True, args=args, viewport={'width': width, 'height': 844}, has_touch=(width <= 390), reduced_motion='reduce', accept_downloads=True)
                        ctx.set_offline(offline)
                        mode = 'offline' if offline else 'online'
                        try:
                            for name, route, check in cases:
                                page = ctx.new_page()
                                page.set_default_timeout(4000)
                                errors = []
                                page.on('pageerror', lambda exc: errors.append(str(exc)))
                                try:
                                    response = page.goto(origin + route + f'?lang={lang}')
                                    if offline:
                                        assert response.from_service_worker and not page.evaluate('navigator.onLine')
                                    expect(page.locator('html')).to_have_attribute('lang', re.compile(rf'^{lang}(?:-[A-Z]{{2}})?$'))
                                    summary = check(page, lang, offline)
                                    assert not errors, errors
                                    if not offline:
                                        wait_for_cache(page, [case[1] for case in cases])
                                    print('PASS', name, lang, width, mode, summary, flush=True)
                                except Exception as exc:
                                    failures.append((name, lang, width, mode, str(exc)))
                                    print('FAIL', *failures[-1], flush=True)
                                finally:
                                    page.close()
                        finally:
                            ctx.close()
    finally:
        server.shutdown()
        server.server_close()
    print('Failures:', json.dumps(failures, ensure_ascii=False))
    return bool(failures)


if __name__ == '__main__':
    sys.exit(main())
