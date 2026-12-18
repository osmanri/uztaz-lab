"""Q07 launch inventory only: navigate every catalog route online and in a restarted prepared profile."""
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from runpy import run_path
from tempfile import TemporaryDirectory
from threading import Thread
from urllib.parse import urlsplit
import json, os, re, sys, socket
from playwright.sync_api import sync_playwright,expect
ROOT=Path(os.environ.get('Q07_ROOT',Path(__file__).resolve().parents[1]))
harness=run_path(str(ROOT/'tests/timeline-and-map-browser.py'))
routes=['/app/'+p.name for p in sorted((ROOT/'app').glob('*.html'))]
assert len(routes)==47
class NoHttpCache(harness['Quiet']):
 def end_headers(self):
  self.send_header('Cache-Control','no-store')
  super().end_headers()
def open_server():
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(NoHttpCache,directory=str(ROOT)))
 Thread(target=server.serve_forever,daemon=True).start()
 return server

def close_server(server):
 addr=server.server_address
 server.shutdown(); server.server_close()
 try:probe=socket.create_connection(addr,timeout=1)
 except ConnectionRefusedError:return
 probe.close();raise AssertionError('cold origin remained reachable')

version=re.search(r'^const VERSION = "([^"]+)"',(ROOT/'sw.js').read_text(),re.M)[1]
pairs=[(t.split(':')[0],int(t.split(':')[1])) for t in os.environ.get('Q07_MATRIX','ru:390,kk:1280').split(',')]
failures=[];passes=0;server=None
try:
 with sync_playwright() as w,TemporaryDirectory() as temp:
  for lang,width in pairs:
   server=open_server()
   origin=f'http://127.0.0.1:{server.server_port}'
   for offline in (False,True):
    mode='cold' if offline else 'online'
    if offline:
     close_server(server);server=None
     print('COLD origin CLOSED, TCP connection refused:',lang,width,flush=True)
    ctx=w.chromium.launch_persistent_context(Path(temp)/f'{lang}-{width}',executable_path=os.environ['CHROME'],
      viewport={'width':width,'height':844},has_touch=width<=390,reduced_motion='reduce',
      args=['--no-sandbox','--no-proxy-server','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'])
    try:
     ctx.set_offline(offline)
     home=ctx.new_page();rsp=home.goto(origin+'/?lang='+lang+'&q07='+mode,timeout=20000)
     if offline:
      assert rsp.from_service_worker and rsp.headers.get('server-timing')=='ul-saved' and not home.evaluate('navigator.onLine'),(rsp.status,rsp.from_service_worker,rsp.headers,home.url,home.title(),home.evaluate('navigator.onLine'))
     else:harness['wait_for_cache'](home,routes)
     home.close()
     for route in routes:
      errors=[]
      p=ctx.new_page()
      p.on('pageerror',lambda e:errors.append(str(e)))
      p.on('dialog',lambda d:d.dismiss())
      try:
       rsp=p.goto(origin+route+'?lang='+lang+'&q07='+mode,wait_until='load',timeout=20000)
       assert rsp.ok and (not offline or rsp.from_service_worker),(rsp.status,rsp.from_service_worker)
       expect(p.locator('html')).to_have_attribute('lang',re.compile('^'+lang+'(?:-|$)'),timeout=3500)
       canonical=p.locator('link[rel=canonical]').get_attribute('href',timeout=3500)
       assert urlsplit(canonical).path==route,(route,canonical)
       m=p.evaluate('''()=>({body:document.body.innerText.trim().length,overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),title:document.title})''')
       assert m['body']>=10 and m['title'] and not errors,(m,errors)
       if offline:assert rsp.headers.get('server-timing')=='ul-saved' and not p.evaluate('navigator.onLine')
       # Overflow is recorded as a distinct initial-layout observation; it isn't navigation failure.
       print('LOAD',lang,width,mode,route,json.dumps(m,ensure_ascii=False),'SW',rsp.from_service_worker,flush=True)
       passes+=1
      except Exception as exc:
       failures.append((lang,width,mode,route,str(exc),errors))
       print('FAIL',lang,width,mode,route,str(exc),flush=True)
      finally:p.close()
    finally:ctx.close()
finally:
 if server is not None:server.shutdown();server.server_close()
print(json.dumps({'version':version,'launches':passes,'expected':len(pairs)*2*len(routes),'failures':failures},ensure_ascii=False),flush=True)
sys.exit(bool(failures))
