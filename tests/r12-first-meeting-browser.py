"""R12 synthetic A/B rehearsal. No participant evidence or new deployed route."""
import argparse
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import re
from threading import Event, Thread
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGINAL = (ROOT / 'index.html').read_text(encoding='utf-8')
MARKER = ' <div class="td-actions">'
SAMPLE = re.compile(r' <a class="td-continue td-sample" id="tdSample"[^>]*>.*?</a>', re.S)
LABELS = {
    'ru': ('09:00 · 5А · Математика', 'Сложение дробей', 'Открыть материал', 'Лист ученика'),
    'kk': ('09:00 · 5А · Математика', 'Бөлшектерді қосу', 'Материалды ашу', 'Оқушы парағы'),
}

def home(variant, lang):
    if variant == 'A':
        return ORIGINAL
    (sample,) = SAMPLE.findall(ORIGINAL)
    assert ORIGINAL.count(MARKER) == 1 and ORIGINAL.index(MARKER) < ORIGINAL.index(sample)
    time, topic, action, _ = LABELS[lang]
    card = (f' <a class="td-continue td-sample" id="tdSample" '
            f'href="/lesson?sample=bundle#bundle" hidden data-noi18n>'
            f'<span class="td-continue-ico" aria-hidden="true"><i class="fa fa-book-open"></i></span>'
            f'<span class="td-continue-txt"><small>{time}</small><b>{topic}</b></span>'
            f'<span class="td-go">{action}</span></a>')
    return ORIGINAL.replace(sample, '').replace(MARKER, card + '\n' + MARKER)

class Local(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        if urlsplit(self.path).path in ('/', '/index.html'):
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(self.server.home)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(self.server.home)
        else:
            super().do_GET()

@contextmanager
def stand(variant, lang):
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Local, directory=str(ROOT))) as server:
        server.home = home(variant, lang).encode()
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f'http://127.0.0.1:{server.server_port}'
        finally:
            server.shutdown()
            thread.join()

def verify(browser, variant, lang, touch):
    with stand(variant, lang) as origin, browser.new_context(
        viewport={'width': 390 if touch else 1280, 'height': 844},
        has_touch=touch, locale=lang, reduced_motion='reduce', service_workers='block',
    ) as context:
        context.route('**/*', lambda route: route.continue_() if
                      route.request.url.startswith(origin + '/') and route.request.method in ('GET', 'HEAD')
                      else route.abort())
        page = context.new_page()
        page.set_default_timeout(8000)
        page.goto(f'{origin}/?lang={lang}', wait_until='domcontentloaded')
        expect(page.locator('html')).to_have_attribute('lang', re.compile(f'^{lang}(-|$)'))
        card = page.locator('#tdSample')
        expect(card).to_be_visible()
        expect(card).to_have_attribute('href', '/lesson?sample=bundle#bundle')
        assert page.locator('.td-actions').evaluate(
            '(el) => !!(el.compareDocumentPosition(document.querySelector("#tdSample")) & 2)'
        ) == (variant == 'B')
        if variant == 'B':
            expect(card).to_contain_text(LABELS[lang][0])
            expect(card).to_contain_text(LABELS[lang][2])
        if touch:
            card.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
            card.tap()
        else:
            for _ in range(48):
                page.keyboard.press('Tab')
                if card.evaluate('(a) => document.activeElement === a'):
                    break
            else:
                raise AssertionError('Sample not reached through tab order')
            page.keyboard.press('Enter')
        result = page.locator('#result-bundle')
        expect(result.locator('.result h2')).to_contain_text(LABELS[lang][1])
        expect(result.locator('[data-view=student]')).to_have_attribute('aria-selected', 'true')
        expect(result.locator('[data-view=student]')).to_contain_text(LABELS[lang][3])
        expect(result.locator('[data-view=key]')).to_have_attribute('aria-selected', 'false')
        expect(result.locator('[data-part=sheet]')).to_contain_text('1/2 + 1/6')
        expect(result.locator('[data-part=sheet]')).to_be_visible()
        expect(result.locator('[data-part=key]')).to_be_hidden()
        print('PASS R12', variant, lang, 'touch/390' if touch else 'keyboard/1280', flush=True)

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--show', choices=['A', 'B'])
    parser.add_argument('--lang', choices=['ru', 'kk'], default='ru')
    args = parser.parse_args()
    if args.show:
        with stand(args.show, args.lang) as origin:
            print(f'{origin}/?lang={args.lang} (use a temporary browser profile)', flush=True)
            try:
                Event().wait()
            except KeyboardInterrupt:
                pass
    else:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROME'), args=['--no-sandbox'])
            try:
                for variant in ('A', 'B'):
                    for lang in LABELS:
                        for touch in (True, False):
                            verify(browser, variant, lang, touch)
            finally:
                browser.close()
