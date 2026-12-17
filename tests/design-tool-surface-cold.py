"""Verify opt-in surface tokens load from the prepared service worker.
Avoids external calls and changes to tool data."""
import os, sys
from pathlib import Path
from runpy import run_path
from tempfile import TemporaryDirectory
from threading import Thread
from functools import partial
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
base=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
CHROME=os.environ['CHROME']
cases={'qr-generator':'light-lab','time-trainer':'ink-workspace','cell-structure':'ink-classic','python-trainer':'code-light','board-game':'dark-stage','function-plotter':'bare','economic-simulator':'economy'}
server=ThreadingHTTPServer(('127.0.0.1',0),partial(base['Quiet'],directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
fails=[]
try:
 with sync_playwright() as w:
  for lang,width in [('ru',390),('kk',1280)]:
   with TemporaryDirectory() as profile:
    for offline in (False,True):
     ctx=w.chromium.launch_persistent_context(profile,executable_path=CHROME,args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'],viewport={'width':width,'height':844},has_touch=width<=390,reduced_motion='reduce')
     ctx.set_offline(offline)
     page=ctx.new_page();page.on('dialog',lambda d:d.dismiss())
     for slug,family in cases.items():
      route='/app/'+slug+'.html'
      try:
       res=page.goto(origin+route+'?lang='+lang,wait_until='load')
       if offline:assert res.from_service_worker and not page.evaluate('navigator.onLine')
       expect(page.locator('body')).to_have_attribute('data-ul-v3-tool',slug)
       expect(page.locator('body')).to_have_attribute('data-ul-v3-family',family)
       expect(page.locator('html')).to_have_attribute('lang',lang)
       assert page.evaluate("""()=>!!getComputedStyle(document.body).getPropertyValue('--ul-v3-title').trim()""")
       if not offline:base['wait_for_cache'](page,[route])
       print('PASS',lang,width,'cold' if offline else 'warm',slug,family,flush=True)
      except Exception as e:fails.append((lang,width,offline,slug,str(e)));print('FAIL',fails[-1],flush=True)
     try:
      page.goto(origin+'/app/qr-generator.html?lang='+lang+'&embed=1')
      assert page.locator('body').get_attribute('data-ul-v3-tool') is None
      print('PASS embed opt-out',lang,width,offline,flush=True)
     except Exception as e:fails.append((lang,width,offline,'embed',str(e)))
     ctx.close()
finally:server.shutdown();server.server_close()
print('Failures:',fails,flush=True);sys.exit(bool(fails))
