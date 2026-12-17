"""Regression checks for code workbench header contrast and quiz wrap."""
import os,sys,re
from pathlib import Path
from runpy import run_path
from threading import Thread
from functools import partial
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
base=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
server=ThreadingHTTPServer(('127.0.0.1',0),partial(base['Quiet'],directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
def L(c):
 x=[int(v)/255 for v in re.findall(r'\d+',c)[:3]]
 return sum(v*w for v,w in zip([a/12.92 if a<=.04045 else ((a+.055)/1.055)**2.4 for a in x],[.2126,.7152,.0722]))
def check(loc,background):
 a,b=sorted([L(loc.evaluate('e=>getComputedStyle(e).color')),L(background)])
 assert (b+.05)/(a+.05)>=4.5,(a,b,loc.inner_text())
 return round((b+.05)/(a+.05),2)
fails=[]
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
  for lang,width in [('ru',390),('kk',320),('kk',1280)]:
   c=b.new_context(viewport={'width':width,'height':844},has_touch=width<=390,reduced_motion='reduce',service_workers='block')
   c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
   p=c.new_page()
   for slug in ['python-trainer','code-debugger','quiz-battle']:
    try:
     p.goto(origin+'/app/'+slug+'.html?lang='+lang,wait_until='load')
     expect(p.locator('body')).to_have_attribute('data-ul-v3-tool',slug)
     p.wait_for_timeout(250)
     if slug!='quiz-battle':
      status=p.locator('#engineStatusText');badge=p.locator('#engineStatusBadge')
      ratios=[check(status,badge.evaluate('e=>getComputedStyle(e).backgroundColor'))]
      for button in p.locator('.app-header .lang-switcher .lang-btn').all():
       bg=button.evaluate('e=>getComputedStyle(e).backgroundColor')
       if bg=='rgba(0, 0, 0, 0)':bg=button.evaluate('e=>getComputedStyle(e.parentElement).backgroundColor')
       ratios.append(check(button,bg))
      print('PASS',slug,lang,width,ratios,flush=True)
     else:
      header=p.locator('.app-header').bounding_box()
      hero=p.locator('#view-menu .hero-title').bounding_box()
      assert header['y']+header['height']<=hero['y']+1,(header,hero)
      for loc in p.locator('.quiz-header-actions > :is(button,a)').all():
       r=loc.bounding_box();assert r and r['y']+r['height']<=header['y']+header['height']+1,(r,header)
      print('PASS',slug,lang,width,'header height',header['height'],'hero y',hero['y'],flush=True)
    except Exception as e:fails.append((slug,lang,width,str(e)));print('FAIL',fails[-1],flush=True)
   c.close()
  b.close()
finally:server.shutdown();server.server_close()
print('Failures:',fails,flush=True);sys.exit(bool(fails))
