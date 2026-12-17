"""Verify the actual local site wordmark in all tool start screens,
plus cold tool navigation, print and embed handling."""
from pathlib import Path
from tempfile import TemporaryDirectory
from runpy import run_path
from functools import partial
from threading import Thread
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import os,sys
ROOT=Path(__file__).resolve().parents[1]
base=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
server=ThreadingHTTPServer(('127.0.0.1',0),partial(base['Quiet'],directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
pages=sorted(ROOT.glob('app/*.html'))
fails=[]
def mark(page,lang):
 b=page.locator('#ulBrand')
 expect(b).to_have_count(1);expect(b).to_be_visible();expect(b).to_have_attribute('href','/')
 expect(b.locator('img')).to_have_attribute('src','/images/logo.svg?v=7')
 assert b.locator('img').evaluate('e=>e.complete && e.naturalWidth>0')
 assert b.evaluate('e=>e.getBoundingClientRect().height>=44')
 expect(page.locator('a[href="/"]:visible')).to_have_count(1)
 assert page.locator('a[href="/for-teachers/app"]:visible').count()>=1
 return b
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
  for lang,width in [('ru',390),('kk',1280)]:
   c=b.new_context(viewport={'width':width,'height':844},has_touch=width<=390,reduced_motion='reduce',service_workers='block')
   c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
   p=c.new_page();p.on('dialog',lambda d:d.dismiss())
   for path in pages:
    try:
     p.goto(origin+'/app/'+path.name+'?lang='+lang,wait_until='load')
     mark(p,lang)
     print('PASS',lang,width,path.stem,flush=True)
    except Exception as e:fails.append((lang,width,path.name,str(e)));print('FAIL',fails[-1],flush=True)
   c.close()
  b.close()
  for lang,width in [('ru',390),('kk',1280)]:
   with TemporaryDirectory() as profile:
    for offline in (False,True):
     c=w.chromium.launch_persistent_context(profile,executable_path=os.environ['CHROME'],args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'],viewport={'width':width,'height':844},has_touch=width<=390,reduced_motion='reduce')
     c.set_offline(offline);p=c.new_page()
     try:
      res=p.goto(origin+'/app/lens-simulator.html?lang='+lang)
      badge=mark(p,lang)
      if offline:
       assert res.from_service_worker and not p.evaluate('navigator.onLine')
       p.emulate_media(media='print');expect(badge).to_be_hidden();p.emulate_media(media='screen')
       p.goto(origin+'/app/lens-simulator.html?lang='+lang+'&embed=1');expect(p.locator('#ulBrand')).to_have_count(0)
      else:base['wait_for_cache'](p,['/app/lens-simulator.html'])
      print('PASS modes',lang,width,offline,flush=True)
     except Exception as e:fails.append((lang,width,offline,str(e)));print('FAIL',fails[-1],flush=True)
     finally:c.close()
finally:server.shutdown();server.server_close()
print('Failures:',fails,flush=True);sys.exit(bool(fails))
