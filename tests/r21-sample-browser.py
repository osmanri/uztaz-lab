"""Isolated, non-product classroom follow-up fixture. Browser actions + imports of actual scoring functions. No account, network or persistence."""
import os
import re
import sys
from urllib.parse import urlsplit
from pathlib import Path
from contextlib import contextmanager
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread, Event
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
class Silent(SimpleHTTPRequestHandler):
    # Expose exactly the two synthetic templates and two plain calculation modules.
    def do_GET(self):
        allowed={'/tests/fixtures/r21-sample/':('tests/fixtures/r21-sample/index.html.in','text/html'),
                 '/tests/fixtures/r21-sample/r21-sample.js':('tests/fixtures/r21-sample/r21-sample.js.in','text/javascript'),
                 '/assets/js/score-model.js':('assets/js/score-model.js','text/javascript'),
                 '/lesson/model.js':('lesson/model.js','text/javascript')}
        item=allowed.get(urlsplit(self.path).path)
        if item is None:return self.send_error(404)
        rel,kind=item;raw=(ROOT/rel).read_bytes();self.send_response(200);self.send_header('Content-Type',kind+'; charset=utf-8')
        self.send_header('Content-Length',str(len(raw)));self.end_headers();self.wfile.write(raw)
    def log_message(self,*args): pass
@contextmanager
def origin():
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Silent,directory=str(ROOT))) as s:
        thread=Thread(target=s.serve_forever,daemon=True);thread.start()
        try:yield f'http://127.0.0.1:{s.server_port}'
        finally:s.shutdown();thread.join()
if '--show' in sys.argv:
 with origin() as website:
  print(website+'/tests/fixtures/r21-sample/',flush=True)
  try:Event().wait()
  except KeyboardInterrupt:pass
 sys.exit()
with origin() as website,sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
 for lang in ('ru','kk'):
  for width in (390,1280):
   c=b.new_context(service_workers='block',has_touch=width==390,viewport={'width':width,'height':844});p=c.new_page();p.set_default_timeout(4500);q=p.locator
   unexpected=[]
   def route(r):
    if r.request.url.startswith(website+'/') and r.request.method=='GET':return r.continue_()
    unexpected.append(r.request.method);r.abort()
   c.route('**/*',route);p.goto(website+'/tests/fixtures/r21-sample/');act=(lambda s:q('#'+s).tap()) if width==390 else (lambda s:q('#'+s).press('Enter'))
   act(lang)
   for state in ('high','absent'):
    q('#sample').select_option(state);expect(q('#goal option')).to_have_count(1)
   act('create');assert q('#prompt').input_value()==q('#question').input_value()==''
   expect(q('#save')).to_be_disabled();act('undo')
   q('#sample').select_option('low');expect(q('#goal option')).to_have_count(3)
   # Actual two complete rows = 10% and 30%; absent row excluded from denominator.
   expect(q('#goal option[value="1"]')).to_contain_text('10%');expect(q('#goal option[value="2"]')).to_contain_text('30%')
   q('#goal').select_option('2');act('create');expect(q('#prompt')).to_have_value(re.compile('1/2.*2/4'));expect(q('#question')).to_have_value(re.compile('3/6'))
   source=q('#question').input_value()+' 📌';q('#question').fill(source);act('save');act('board');expect(q('#studentQuestion')).to_have_text(source)
   assert '3/6 = 1/2' not in p.locator('body').inner_text() and q('#key').count()==0;p.keyboard.press('Escape');act('later')
   expect(q('#status')).to_contain_text('2');act('undo');expect(q('#status')).to_contain_text('1');act('done');expect(q('#board')).to_have_count(0);act('undo');expect(q('#board')).to_be_visible()
   q('#group').select_option('5Б');expect(q('#savedQuestion')).to_have_count(0);q('#goal').select_option('2');act('create');expect(q('#question')).to_have_value(re.compile('4/8'));act('save')
   q('#group').select_option('5А');expect(q('#savedQuestion')).to_have_text(source)
   act('kk' if lang=='ru' else 'ru');expect(q('#savedQuestion')).to_have_text(source);act(lang)
   # Reload deliberately loses the synthetic session; no false durability claim.
   p.reload();expect(q('#goal')).to_be_visible();assert not q('#savedQuestion').count() and not unexpected
   print('PASS synthetic objective -> authored question / class switch / postpone / undo / reset',lang,width,flush=True);c.close()
 b.close()
