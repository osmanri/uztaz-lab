"""A11/T15–T16: calendar and Kazakhstan map in real Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread
from time import monotonic
import json
import os
import re
import sys
import tempfile

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError):
            pass



def timeline(page, lang, offline):
    p = page.locator
    if lang == 'kk':
        p('.lang-btn[data-lang=kz]').click()
    p('#view-home button[onclick*="openTimelineSet"][onclick*="kz_history"]').press('Enter')
    horizontal = p('#timelineTrackAxis .timeline-event-node')
    expect(horizontal).to_have_count(12)
    first = horizontal.first
    expect(first).to_contain_text(re.compile(r'530'))
    first.press('Enter')
    modal = p('#eventDetailModal')
    expect(modal).to_be_visible()
    expect(p('#mEventDate')).to_contain_text('530')
    page.keyboard.press('Escape')
    expect(modal).to_be_hidden()
    expect(first).to_be_focused()
    zoom = p('button[onclick="App.zoomTimeline(1.2)"]')
    track = p('#timelineTrackAxis')
    before = track.evaluate('el=>el.scrollWidth')
    zoom.press('Enter')
    assert track.evaluate('el=>el.scrollWidth') > before
    p('#btnToggleTimelineOrientation').press('Enter')
    rows = p('#verticalTimelineWrapper .vert-item')
    expect(rows).to_have_count(12)
    assert rows.locator('button').evaluate_all('nodes=>nodes.map(n=>Number(n.dataset.year))') == [-530,552,751,960,1465,1511,1680,1729,1771,1837,1917,1991]
    expect(rows.last).to_contain_text(re.compile(r'1991'))
    p('#view-timeline button[onclick*="showView"]').first.press('Enter')
    p('#view-home button[onclick*="openTimelineSet"][onclick*="world_history"]').press('Enter')
    expect(rows).to_have_count(10)
    expect(rows.first).to_contain_text('2560')
    expect(rows.last).not_to_contain_text('1991')
    p('#categoryFilterSelect').select_option('war')
    assert 0 < rows.count() < 10
    assert p('html').evaluate('e=>e.scrollWidth<=innerWidth+1')
    return 'chronological first/last, visible period refresh, zoom, filter, keyboard focus'


def map_region(page, lang, offline):
    p = page.locator
    if lang == 'kk':
        p('.lang-btn[data-lang=kz]').click()
    svg = p('#kzSvgMap')
    region = p('#reg_atyrau')
    name = 'Атырау облысы' if lang == 'kk' else 'Атырауская область'
    expect(region).to_have_attribute('aria-label', re.compile(re.escape(name), re.I))
    if page.evaluate('navigator.maxTouchPoints > 0'):
        region.scroll_into_view_if_needed()
        point = region.evaluate('''e=>{let p=new DOMPoint(171,344).matrixTransform(e.getScreenCTM()); return [p.x,p.y,document.elementFromPoint(p.x,p.y)?.id];}''')
        assert point[2] == 'reg_atyrau', point
        page.touchscreen.tap(*point[:2])
    else:
        region.press('Enter')
    dossier = p('#mapSidebarCard')
    expect(dossier).to_be_visible()
    expect(p('#infoRegionTitle')).to_have_text(re.compile('^'+re.escape(name)+'$', re.I))
    close = p('#btnCloseRegionCard')
    expect(close).to_be_visible()
    if page.evaluate('navigator.maxTouchPoints > 0'):
        close.tap()
    else:
        close.press('Enter')
    expect(region).to_be_focused()
    expect(svg).to_be_visible()
    chooser = p('#regionChooser')
    chooser.select_option('mangystau')
    open_card = p('#btnOpenRegionCard')
    open_card.press('Enter')
    expect(p('#infoRegionTitle')).to_have_text(re.compile('Маңғыстау облысы' if lang == 'kk' else 'Мангистауская область', re.I))
    close.press('Enter')
    expect(open_card).to_be_focused()
    search = p('#mapSearchInput')
    search.fill('Атырау')
    result = p('#searchAutocompleteList button').filter(has_text=re.compile(re.escape(name), re.I)).first
    result.press('Enter')
    expect(p('#infoRegionTitle')).to_have_text(re.compile('^'+re.escape(name)+'$',re.I))
    close.press('Enter')
    expect(search).to_be_focused()
    return 'Atyrau path, Mangystau via selector, localized title/search, close restores focus'

def wait_for_cache(page, routes):
    """Wait for resolved cache state, not the truthiness of an async Promise."""
    version = re.search(r'^const VERSION = "([^"]+)"', (ROOT / 'sw.js').read_text(), re.M).group(1)
    deadline = monotonic() + 75
    while monotonic() < deadline:
        ready = page.evaluate(r"""async ([paths, version]) => {
            if (!navigator.serviceWorker.controller) return false;
            const meta = await (await caches.open('ul-meta')).match('/__ul-offline-status');
            if (!meta) return false;
            const status = await meta.json();
            if (status.version !== version || !status.extra || status.busy) return false;
            const pages = await caches.open('ul-pages');
            const tools = (await pages.keys()).filter(k => new URL(k.url).pathname.startsWith('/app/'));
            if (tools.length !== 47) return false;
            function key(p) {
                let u = new URL(p, location.origin).pathname.replace(/\/index\.html$/, '/');
                return u.length > 1 ? u.replace(/\/$/, '') : u;
            }
            return (await Promise.all(paths.map(path => pages.match(key(path))))).every(Boolean);
        }""", [routes, version])
        if ready is True:
            return
        page.wait_for_timeout(200)
    raise AssertionError(f"Service worker {version} did not prepare all tools and {routes}")


def run_checks(cases):
    chrome = os.environ.get('CHROME') or which('chromium')
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}'
    args = ['--no-sandbox', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost']
    failures = []
    viewports = os.environ.get('TEST_VIEWPORTS', '')
    dimensions = [tuple(map(int, item.split('x'))) for item in viewports.split(',')] if viewports else [
        (int(width),844) for width in os.environ.get('TEST_WIDTHS','320,390,768,1280').split(',')
    ]
    try:
        with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
            for lang in ('ru', 'kk'):
                for width,height in dimensions:
                    profile = Path(temp) / f'{lang}-{width}x{height}'
                    for offline in (False, True):
                        ctx = pw.chromium.launch_persistent_context(profile, executable_path=chrome, headless=True, args=args, viewport={'width': width, 'height': height}, has_touch=(width <= 390), reduced_motion='reduce', accept_downloads=True)
                        ctx.set_offline(offline)
                        mode = 'offline' if offline else 'online'
                        try:
                            if offline:
                                home = ctx.new_page()
                                response = home.goto(origin + '/', timeout=20000)
                                assert response.from_service_worker and 'Ұстаз Лаб' in home.title()
                                home.close()
                            for name, route, check in cases:
                                page = ctx.new_page()
                                page.set_default_timeout(15000)
                                errors = []
                                page.on('pageerror', lambda exc: errors.append(str(exc)))
                                try:
                                    response = page.goto(origin + route + f'?lang={lang}', timeout=20000)
                                    if offline:
                                        assert response.from_service_worker and not page.evaluate('navigator.onLine')
                                    summary = check(page, lang, offline)
                                    expect(page.locator('html')).to_have_attribute('lang', re.compile(rf'^{lang}(?:-[A-Z]{{2}})?$'))
                                    assert not errors, errors
                                    if not offline:
                                        wait_for_cache(page, [case[1] for case in cases])
                                    print('PASS', name, lang, f'{width}x{height}', mode, summary, flush=True)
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
    sys.exit(run_checks([
        ('T15', '/app/history-timeline.html', timeline),
        ('T16', '/app/kazakhstan-map.html', map_region),
    ]))
