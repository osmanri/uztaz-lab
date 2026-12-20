"""R15: guest catalog return/pagination by ordinary UI, including a cold prepared offline browser."""
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from runpy import run_path
from shutil import which
from threading import Thread
from urllib.error import URLError
from urllib.parse import urlsplit
from urllib.request import urlopen
import os
import re
import tempfile

from playwright.sync_api import expect, sync_playwright

H = run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
CATALOG = '/for-teachers/app/'
VISIBLE = '#catalogGrid .catalog-card:not(.is-hidden)'
FRACTION = '/app/fraction-simulator.html'
CATALOG_URL = re.compile(r'/for-teachers/app/(?:[?#].*)?$')


def target(page, path):
    return page.locator(f'#catalogGrid .catalog-card-actions a[href="{path}"]')


def hits(page, locator, touch):
    # Automation positions the viewport but uses native input for activation.
    locator.evaluate("el=>el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})")
    if touch:
        page.wait_for_function("""el => {
            const r=el.getBoundingClientRect();
            return r.width && r.height && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        }""", arg=locator.element_handle(), timeout=4000)
        locator.tap()
    else:
        locator.press('Enter')


def tool_return(page, link, path, touch, offline, button=False):
    # Record native activation itself: Playwright may nudge an element into view
    # when tapping or moving focus, so an earlier coordinate is not the launch position.
    observed = []
    def snapshot(message):
        if message.text.startswith('R15 outlet '):
            observed.append(float(message.text.removeprefix('R15 outlet ')))
    page.on('console', snapshot)
    link.evaluate("""el=>el.addEventListener('click',()=>console.debug('R15 outlet '+scrollY),{capture:true,once:true})""")
    try:
        with page.expect_response(lambda response: response.request.resource_type == 'document'
                                  and urlsplit(response.url).path == path) as arrived:
            hits(page, link, touch)
    finally:
        page.remove_listener('console', snapshot)
    assert len(observed) == 1 and observed[0] > 30, observed
    before = observed[0]
    if offline:
        assert arrived.value.from_service_worker
    page.wait_for_url(re.compile(re.escape(path)+r'(?:[?#].*)?$'), wait_until='domcontentloaded')
    back = page.locator('.ul-catalog-return')
    expect(back).to_be_visible()
    if button:
        hits(page, back, touch)
    else:
        reply = page.go_back(wait_until='domcontentloaded')
        if offline and reply is not None:
            assert reply.from_service_worker
    page.wait_for_url(CATALOG_URL, wait_until='domcontentloaded')
    return before


def assert_position(page, link, before):
    expect(link).to_be_focused()
    page.evaluate('() => document.fonts.ready.then(() => true)')
    page.wait_for_function('y=>Math.abs(scrollY-y)<=3', arg=before, timeout=4000)
    assert link.evaluate("""el=>{const r=el.getBoundingClientRect();return r.top>=0 && r.bottom<=innerHeight;}"""), (
        before, page.evaluate('scrollY'), link.bounding_box())


def short_route(page, lang, touch, offline):
    query = '  дроби  ' if lang == 'ru' else '  бөлшек  '
    field = page.locator('#catalogSearchInput')
    field.fill(query)
    link = target(page, FRACTION)
    expect(link).to_be_visible()
    ids = page.locator(VISIBLE).evaluate_all("cards=>cards.map(card=>card.dataset.id)")
    star = page.locator('[data-id=fraction-simulator] .fav-btn')
    if star.get_attribute('aria-pressed') != 'true':
        hits(page, star, touch)
    before = tool_return(page, link, FRACTION, touch, offline)
    expect(field).to_have_value(query)
    assert page.locator(VISIBLE).evaluate_all("cards=>cards.map(card=>card.dataset.id)") == ids
    expect(star).to_have_attribute('aria-pressed', 'true')
    assert 'q=' not in page.url
    assert_position(page, link, before)
    hits(page, page.locator('#catalogResetBtn'), touch)
    expect(field).to_have_value('')
    expect(field).to_be_focused()
    expect(page.locator(VISIBLE)).to_have_count(9)


def paginate(page, touch):
    shown = page.locator(VISIBLE)
    more = page.locator('.find-more')
    expect(shown).to_have_count(9)
    for count in (18, 27, 36, 45, 47):
        hits(page, more, touch)
        expect(shown).to_have_count(count)
    expect(more).to_be_hidden()
    ids = shown.evaluate_all('cards=>cards.map(card=>card.dataset.id)')
    assert len(ids) == len(set(ids)) == 47
    return ids


def long_route(page, touch, offline):
    ids = paginate(page, touch)
    for button, card_id in [(False, ids[-1]), (True, ids[-3])]:
        link = page.locator(f'[data-id="{card_id}"] .catalog-card-actions a')
        path = link.get_attribute('href')
        before = tool_return(page, link, urlsplit(path).path, touch, offline, button)
        expect(page.locator(VISIBLE)).to_have_count(47)
        assert page.locator(VISIBLE).evaluate_all('cards=>cards.map(card=>card.dataset.id)') == ids
        expect(page.locator('#catalogSearchInput')).to_have_value('')
        try:
            assert_position(page, link, before)
        except Exception as exc:
            current = page.evaluate("""() => ({
                y:scrollY, end:document.documentElement.scrollHeight-innerHeight,
                nav:performance.getEntriesByType('navigation')[0]?.type,
                height:document.documentElement.scrollHeight, focused:document.activeElement?.href,
                anchor:history.state?.ulCatalogAnchor, events:window.scrollTrace
            })""")
            raise AssertionError(f'long route via {path}, button={button}: before={before}, after={current}') from exc


def main():
    failures = 0
    chrome = os.getenv('CHROME') or which('chromium')
    mode = os.getenv('R15_MODE', 'short')
    long_only = mode == 'long'
    short_only = mode == 'short'
    with sync_playwright() as playwright, tempfile.TemporaryDirectory() as tmp:
        for lang in os.getenv('R15_LANGS', 'ru,kk').split(','):
            for width in map(int, os.getenv('R15_WIDTHS', '390,1280').split(',')):
                touch = width == 390
                server = ThreadingHTTPServer(('127.0.0.1', 0), partial(H['Quiet'], directory=str(H['ROOT'])))
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                origin = f'http://127.0.0.1:{server.server_port}'
                profile = str(Path(tmp) / f'{lang}-{width}')
                try:
                    for offline in (False, True):
                        if offline:
                            server.shutdown()
                            server.server_close()
                            thread.join()
                            try:
                                urlopen(origin+'/', timeout=1)
                            except (URLError, ConnectionError):
                                pass
                            else:
                                raise AssertionError('Origin must be down before the cold offline run')
                        context = playwright.chromium.launch_persistent_context(
                            profile, executable_path=chrome,
                            args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
                            viewport={'width': width, 'height': 844}, has_touch=touch, reduced_motion='reduce')
                        try:
                            context.set_offline(offline)
                            if os.getenv('R15_TRACE'):
                                context.add_init_script("""(() => {
                                    window.scrollTrace=[];
                                    for(const e of ['scroll','pageshow','pagehide','load','resize','popstate','focusin','focusout'])
                                       addEventListener(e,event=>window.scrollTrace.push([e,performance.now().toFixed(0),scrollY,
                                         document.documentElement.scrollHeight,event.target?.tagName,event.target?.href]),true);
                                })()""")
                            page = context.new_page()
                            page.set_default_timeout(10000)
                            errors = []
                            page.on('pageerror', lambda error: errors.append(str(error)))
                            response = page.goto(origin+CATALOG+'?lang='+lang, wait_until='domcontentloaded')
                            if offline:
                                assert response.from_service_worker and not page.evaluate('navigator.onLine')
                            else:
                                H['wait_for_cache'](page, [CATALOG, FRACTION])
                            assert page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")
                            if not long_only:
                                short_route(page, lang, touch, offline)
                            if not short_only:
                                long_route(page, touch, offline)
                            assert not errors, errors
                            print('PASS R15', lang, width, 'cold offline' if offline else 'online',
                                  'short' if short_only else 'long' if long_only else 'short + long', flush=True)
                        except Exception as error:
                            failures += 1
                            if os.getenv('R15_TRACE'):
                                import traceback
                                traceback.print_exc()
                            print('FAIL R15', lang, width, 'offline' if offline else 'online', error, flush=True)
                        finally:
                            context.close()
                finally:
                    if thread.is_alive():
                        server.shutdown()
                        server.server_close()
                        thread.join()
    return bool(failures)


if __name__ == '__main__':
    raise SystemExit(main())
