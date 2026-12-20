"""R11 only: real local page controls and disposable in-process fixtures.
No production traffic, actual code, contact, purchase or activation.
CHROME=/path/to/chromium python tests/r11-access-browser.py [--cold]
"""
import json
from email import policy
from email.parser import BytesParser
import os
import re
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from runpy import run_path
from tempfile import TemporaryDirectory
from threading import Event, Thread
from time import monotonic
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
FORMS = ('pricing', 'schools', 'order')
GEO = [('ru', 390), ('ru', 1280), ('kk', 390), ('kk', 1280)]
CHROME_ARGS = ['--no-sandbox', '--no-proxy-server', '--disable-background-networking',
               '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']


def language_copy(page, lang, slug):
    expect(page.locator('html')).to_have_attribute('lang', re.compile(r'^'+lang+r'(?:-[A-Z]{2})?$'))
    if slug == 'ai':
        expect(page.locator('.pro-note h3 [lang='+lang+']')).to_be_visible()
        explain = page.locator('.pro-note p [lang='+lang+']')
        expect(explain).to_be_visible()
        expect(explain).to_contain_text(re.compile(r'6.+24|24.+6'))
        assert 'приоритет' not in explain.inner_text()
        assert page.locator('.pro-note a[href*="t.me"]').count()==0
        expect(page.locator('#aiLegacy summary')).to_be_visible()
        expect(page.locator('#aiLimit')).to_contain_text('Оценка' if lang=='ru' else 'болжам')
    else:
        note = page.locator('[data-r11-inquiry] [lang='+lang+']')
        expect(note).to_be_visible()
        expect(note).to_contain_text('не подтверждённый' if lang=='ru' and slug=='order' else
            'не списывает' if lang=='ru' else 'расталған' if slug=='order' else 'ақша алынбайды')
        if slug == 'schools':
            other = 'kk' if lang=='ru' else 'ru'
            for selector, phrase in [('#schoolDemoScope', 'вымышленные' if lang=='ru' else 'ойдан шығарылған'),
                                     ('#schoolInquiryScope', 'взрослый представитель' if lang=='ru' else 'кәмелетке толған')]:
                expect(page.locator(selector+' [lang='+lang+']')).to_be_visible()
                expect(page.locator(selector+' [lang='+lang+']')).to_contain_text(phrase)
                expect(page.locator(selector+' [lang='+other+']')).to_be_hidden()
            for name in ('name', 'phone', 'comment'):
                expect(page.locator('form[data-source=schools] [name='+name+']')).to_have_attribute(
                    'aria-describedby', 'schoolInquiryScope')
            expect(page.locator('[data-r11-code-limit] [lang='+lang+']')).to_contain_text(re.compile(r'6.+24|24.+6'))
        if slug == 'pricing':
            assert page.locator('form[data-source=pricing] option[value*="Pro"]').count()==0
    expect(page.locator('.limits-'+('kk' if lang=='ru' else 'ru')).first).to_be_hidden()


class Loopback(SimpleHTTPRequestHandler):
    fixture_count = 0
    lead_posts = []
    release_failure = Event()
    def log_message(self, *_):
        pass

    def copyfile(self, source, dest):
        try:
            super().copyfile(source, dest)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def fixture(self, data, status):
        blob = json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(blob)))
        self.end_headers()
        self.wfile.write(blob)

    def do_POST(self):
        path = urlsplit(self.path).path
        body = self.rfile.read(int(self.headers['Content-Length']))
        if path == '/api/verify':
            self.fixture({'valid': json.loads(body)['code']=='R11-LOCAL-FIXTURE'}, 200)
        elif path == '/api/send-lead.php':
            msg = BytesParser(policy=policy.default).parsebytes(
                ('Content-Type: '+self.headers['Content-Type']+'\r\n\r\n').encode()+body)
            fields = {part.get_param('name',header='content-disposition'):part.get_content()
                      for part in msg.iter_parts()}
            assert fields['name']=='R11 synthetic only' and fields['comment']=='Fixture only; no real recipient.'
            assert not {'amount','price','teacher_count','card','code'} & fields.keys()
            self.lead_posts.append(fields)
            n = len(self.lead_posts) - self.fixture_count
            if n==1:
                # Only test code controls the response; real UI still starts both attempts.
                if not self.release_failure.wait(40):
                    return self.fixture({'status':'error','message':'Test fixture release timed out'}, 504)
                self.fixture({'status':'error','message':'R11 mock failure'}, 502)
            else:
                self.fixture({'status':'success','message':'R11 mock accepted only'}, 200)
        else:
            self.send_error(403, 'Unexpected fixture path')


def online(w, origin):
    browser = w.chromium.launch(executable_path=os.environ['CHROME'], args=CHROME_ARGS)
    try:
        for lang, width in GEO:
            ctx = browser.new_context(viewport={'width':width,'height':860}, has_touch=width==390,
                                      service_workers='block')
            # Intercept external traffic, without pausing each loopback asset in Playwright.
            ctx.route(re.compile('^(?!'+re.escape(origin+'/')+r')https?://'), lambda route: route.abort())
            page = ctx.new_page()
            page.set_default_timeout(25000)
            assert page.goto(f'{origin}/ai/?lang={lang}', wait_until='load').ok
            language_copy(page, lang, 'ai')
            code, limit = page.locator('#aiCode'), page.locator('#aiLimit')
            expect(limit).to_have_attribute('title', re.compile('сервер'))
            page.locator('#aiLegacy summary').click()
            code.fill('R11-LOCAL-FIXTURE')
            expect(limit).to_contain_text('60')
            assert limit.get_attribute('title') is None
            code.fill('')
            expect(limit).to_contain_text('Оценка' if lang=='ru' else 'болжам')
            for slug in FORMS:
                Loopback.fixture_count = len(Loopback.lead_posts)
                Loopback.release_failure.clear()
                assert page.goto(f'{origin}/{slug}/?lang={lang}', wait_until='load').ok
                language_copy(page, lang, slug)
                form = page.locator('form[data-source='+slug+']')
                submit = form.locator('button[type=submit]')
                name = form.locator('[name=name]')
                comment = form.locator('[name=comment]')
                name.fill('R11 synthetic only')
                form.locator('[name=phone]').fill('+7 000 000 00 00')
                comment.fill('Fixture only; no real recipient.')
                if slug == 'pricing':
                    form.locator('select[name=type]').select_option(value='Лицензия для школы')
                assert form.evaluate('el => el.checkValidity()')
                success = form.locator('#formSuccessAlert')
                expect(success).to_be_hidden()
                press = submit.tap if width==390 else submit.click
                with page.expect_response('**/api/send-lead.php', timeout=25000) as res:
                    try:
                        press()
                        expect(submit).to_be_disabled()
                        form.evaluate('el => el.requestSubmit()')
                        expect(submit).to_be_disabled()
                        expect(success).to_be_hidden()
                    finally:
                        Loopback.release_failure.set()
                assert res.value.status==502
                expect(page.locator('.lead-toast[role=alert]')).to_contain_text('R11 mock failure')
                expect(submit).to_be_enabled()
                expect(name).to_have_value('R11 synthetic only')
                expect(comment).to_have_value('Fixture only; no real recipient.')
                expect(success).to_be_hidden()
                assert len(Loopback.lead_posts)==Loopback.fixture_count+1
                with page.expect_response('**/api/send-lead.php', timeout=25000) as res:
                    press()
                assert res.value.status==200
                expect(success).to_be_visible()
                expect(name).to_be_empty()
                expect(comment).to_be_empty()
                assert len(Loopback.lead_posts)==Loopback.fixture_count+2
                assert Loopback.lead_posts[-1] == Loopback.lead_posts[-2]
                print('PASS',lang,width,slug,'duplicate suppressed; error retains draft; retry confirms')
            ctx.close()
    finally:
        browser.close()


def cold(w):
    h = run_path(str(ROOT/'tests/file-cold-start-browser.py'))
    with TemporaryDirectory(prefix='r11-offline-') as d:
        with h['serve']() as port:
            origin=f'http://127.0.0.1:{port}'
            for i, (lang,width) in enumerate(GEO):
                ctx=h['open_ctx'](w,Path(d)/str(i),lang,width,False)
                try:
                    p=ctx.pages[0]; p.goto(f'{origin}/ai/?lang={lang}',wait_until='load')
                    ready=monotonic()+90
                    while monotonic()<ready:
                        status=p.evaluate("""async () => {
                          if(!navigator.serviceWorker.controller)return null;
                          const entry=await (await caches.open('ul-meta')).match('/__ul-offline-status');
                          return entry ? await entry.json() : null;
                        }""")
                        if status and status['version']==h['VERSION'] and not status['busy']:
                            assert not [u for u in status['failed'] if not u.startswith('http')]
                            break
                        p.wait_for_timeout(150)
                    else:
                        raise AssertionError('Exact worker did not finish preparing local content.')
                finally:
                    ctx.close()
        for i,(lang,width) in enumerate(GEO):
            ctx=h['open_ctx'](w,Path(d)/str(i),lang,width,True)
            try:
                page=ctx.pages[0]
                for slug in ('ai',*FORMS):
                    res=page.goto(f'{origin}/{slug}/?lang={lang}',wait_until='load')
                    assert res.ok and res.from_service_worker
                    assert page.evaluate('navigator.onLine') is False
                    language_copy(page,lang,slug)
                    print('PASS cold/offline',lang,width,slug,h['VERSION'])
            finally:
                ctx.close()


if __name__=='__main__':
    with sync_playwright() as w:
        if '--cold' in sys.argv:
            cold(w)
        else:
            http=ThreadingHTTPServer(('127.0.0.1',0),partial(Loopback,directory=str(ROOT)))
            thread=Thread(target=http.serve_forever,daemon=True); thread.start()
            try:
                online(w,f'http://127.0.0.1:{http.server_port}')
            finally:
                http.shutdown(); http.server_close(); thread.join()
