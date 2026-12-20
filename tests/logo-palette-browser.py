"""Brand chrome at all tool starts, primary pages, and a prepared offline home."""
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from tempfile import TemporaryDirectory
from pathlib import Path
from runpy import run_path
from playwright.sync_api import sync_playwright,expect
import json,os,re

ROOT=Path(__file__).resolve().parents[1]
fx=run_path(str(ROOT/'tests/update-rollback-browser.py'))
worker=(ROOT/'sw.js').read_text()
entries=lambda kind:json.loads(re.search(r'^const '+kind+r' = (.*);$',worker,re.M).group(1))
version=re.search(r'^const VERSION = "([^"]+)"',worker,re.M).group(1)
class H(SimpleHTTPRequestHandler):
 def log_message(self,*_):pass
srv=ThreadingHTTPServer(('127.0.0.1',0),lambda *a,**kw:H(*a,directory=str(ROOT),**kw))
Thread(target=srv.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{srv.server_port}'
palette={'#2563eb','#22c55e','#f97316','#8b5cf6'}
flags=['--ul-logo-blue','--ul-logo-green','--ul-logo-orange','--ul-logo-violet']
def contrast(a,b):
 def luminance(s):
  rgb=[int(x)/255 for x in re.findall(r'\d+',s)[:3]]
  return sum((v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4)*w for v,w in zip(rgb,[.2126,.7152,.0722]))
 low,high=sorted((luminance(a),luminance(b)));return (high+.05)/(low+.05)
def check(p,route,lang):
 assert p.goto(origin+route+'?lang='+lang,wait_until='domcontentloaded').ok,route
 values=p.evaluate('(names)=>names.map(k=>getComputedStyle(document.documentElement).getPropertyValue(k).trim().toLowerCase())',flags)
 if set(values)!=palette:
  p.wait_for_function('(names)=>names.every(k=>getComputedStyle(document.documentElement).getPropertyValue(k).trim())',arg=flags,timeout=7000)
  values=p.evaluate('(names)=>names.map(k=>getComputedStyle(document.documentElement).getPropertyValue(k).trim().toLowerCase())',flags)
 assert set(values)==palette,(route,values)
 if route.startswith('/app/'):
  expect(p.locator('.ul-tool-brand-strip')).to_be_visible()
  brand=p.locator('.ul-tool-brand-strip .ul-catalog-return')
  assert brand.count()==1,route
  actual=brand.evaluate("e=>{const css=getComputedStyle(e);return [css.color,css.backgroundColor,css.getPropertyValue('--studio-accent').trim()]}")
  assert actual[2] in palette and contrast(actual[0],actual[1])>=4.5,(route,actual)
 if route=='/for-teachers/app/':
  cards=p.locator('#catalogGrid .catalog-card')
  expect(cards).to_have_count(47)
  actual=cards.evaluate_all("xs=>xs.map(x=>getComputedStyle(x).getPropertyValue('--poster').trim())")
  assert set(actual)==palette, sorted(set(actual))
 if route=='/':
  for cls in ['td-prep','td-run','td-check']:expect(p.locator('.'+cls)).to_be_visible()

try:
 with sync_playwright() as w:
  args=['--no-sandbox','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']
  b=w.chromium.launch(executable_path=os.environ['CHROME'],args=args)
  for lang,width in [('ru',390),('kk',1280)]:
   c=b.new_context(viewport={'width':width,'height':844},has_touch=width<=390,reduced_motion='reduce',service_workers='block')
   c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
   p=c.new_page()
   routes=[r for r in entries('PAGES') if r not in ['/student-screen.html','/404.html']]+entries('TOOLS')
   for path in routes:check(p,path,lang)
   print('PASS',lang,width,f'{len(routes)} branded routes, 47 tool headers, 47 catalogue cards',flush=True)
   c.close()
  b.close()
  with TemporaryDirectory() as profile:
   def context():
    return w.chromium.launch_persistent_context(profile,executable_path=os.environ['CHROME'],args=args,
      viewport={'width':390,'height':844},has_touch=True,reduced_motion='reduce')
   c=context();p=c.pages[0]
   p.goto(origin+'/?lang=kk',wait_until='domcontentloaded')
   fx['wait_cache'](p,version)
   c.close()
   c=context();c.set_offline(True);p=c.pages[0]
   r=p.goto(origin+'/?lang=kk&palette=cold',wait_until='domcontentloaded')
   assert r.from_service_worker and not p.evaluate('navigator.onLine')
   assert p.locator('.td-run').evaluate("e=>getComputedStyle(e).getPropertyValue('--desk-bg').trim().toLowerCase()")=='#22c55e'
   c.close()
   print('PASS prepared cold offline homepage shows the logo green',flush=True)
finally:srv.shutdown();srv.server_close()
