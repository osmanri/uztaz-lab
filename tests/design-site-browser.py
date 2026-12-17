"""Gentle workspace + in-flow site actions; synthetic local browser tests."""
import os, sys, json, re
from pathlib import Path
from tempfile import TemporaryDirectory
from runpy import run_path
from http.server import ThreadingHTTPServer
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
base=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
CHROME=os.environ['CHROME']
server=ThreadingHTTPServer(('127.0.0.1',0),partial(base['Quiet'],directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
routes=[]
for p in ROOT.rglob('*.html'):
 if 'app' in p.relative_to(ROOT).parts[:1]:continue
 if 'scrollToTopBtn' not in p.read_text():continue
 rel=p.relative_to(ROOT).as_posix()
 routes.append('/' if rel=='index.html' else '/'+rel.removesuffix('index.html') if rel.endswith('/index.html') else '/'+rel)
routes.sort()
fails=[];screens=ROOT.parent/'design-site-screens';screens.mkdir(exist_ok=True)
def rgbcontrast(a,b):
 def L(c):
  x=[int(i)/255 for i in re.findall(r'\d+',c)[:3]]
  return sum(v*w for v,w in zip([v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in x],[.2126,.7152,.0722]))
 x,y=sorted([L(a),L(b)])
 return (y+.05)/(x+.05)
def check_up(page,route,lang):
 b=page.locator('#scrollToTopBtn')
 expect(b).to_have_count(1)
 expect(b).to_have_text('Наверх ↑' if lang=='ru' else 'Жоғары ↑')
 expect(b).to_have_attribute('aria-label','К началу страницы' if lang=='ru' else 'Беттің басына өту')
 assert b.evaluate('e=>getComputedStyle(e).position==="static" && getComputedStyle(e).opacity==="1"')
 b.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
 b.focus()
 assert b.evaluate("""e=>{const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return t===e||e.contains(t)}""")
 b.press('Enter')
 page.wait_for_function('window.scrollY < 2')
def check_home(page,lang,width):
 expect(page.locator('#brandStart')).to_have_count(0)
 for c in page.locator('.td-actions .td-act').all():
  bg,fg,desc,shadow=c.evaluate("""e=>[getComputedStyle(e).backgroundColor,getComputedStyle(e.querySelector('b')).color,getComputedStyle(e.querySelector(':scope >span')).color,getComputedStyle(e).boxShadow]""")
  assert rgbcontrast(bg,fg)>=4.5 and rgbcontrast(bg,desc)>=4.5,(bg,fg,desc)
  assert shadow=='none',shadow
 page.screenshot(path=str(screens/f'home-{lang}-{width}.png'))
 page.locator('.td-check').click()
 expect(page.locator('#tdChoose')).to_be_visible()
 page.keyboard.press('Escape')
 expect(page.locator('#tdChoose')).to_be_hidden()
 page.locator('#tdQ').fill('таймер' if lang=='ru' else 'таймер')
 page.locator('#tdQ').press('Enter')
 expect(page.locator('#catalogSearchInput')).to_be_visible()
 expect(page.locator('#catalogSearchInput')).to_have_value('таймер')
 page.screenshot(path=str(screens/f'catalog-{lang}-{width}.png'))
try:
 with sync_playwright() as w:
  browser=w.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
  for lang,width in [('ru',390),('kk',320),('kk',1280)]:
   ctx=browser.new_context(viewport={'width':width,'height':844},has_touch=width<=390,reduced_motion='reduce',service_workers='block')
   ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
   page=ctx.new_page();page.on('dialog',lambda d:d.dismiss())
   for route in routes:
    try:
     page.goto(origin+route+'?lang='+lang,wait_until='load',timeout=18000)
     check_up(page,route,lang)
     print('PASS',lang,width,route,'inline keyboard top',flush=True)
    except Exception as e:fails.append((lang,width,route,str(e)));print('FAIL',fails[-1],flush=True)
   try:
    page.goto(origin+'/?lang='+lang)
    check_home(page,lang,width)
    print('PASS home search, cards and Esc',lang,width,flush=True)
   except Exception as e:fails.append((lang,width,'home',str(e)));print('FAIL',fails[-1],flush=True)
   ctx.close()
  browser.close()
  for lang,width in [('ru',390),('kk',1280)]:
   with TemporaryDirectory() as profile:
    for offline in (False,True):
     ctx=w.chromium.launch_persistent_context(profile,executable_path=CHROME,args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'],viewport={'width':width,'height':844},has_touch=width<=390,reduced_motion='reduce')
     ctx.set_offline(offline)
     page=ctx.new_page();page.on('dialog',lambda d:d.dismiss())
     try:
      res=page.goto(origin+'/?lang='+lang)
      if offline:
       assert res.from_service_worker
       banner=page.locator('#ulOffline')
       expect(banner).to_be_visible()
       assert banner.evaluate('e=>getComputedStyle(e).position!=="fixed"')
       summary=banner.locator('summary');summary.press('Enter');expect(banner).to_have_attribute('open','')
       summary.press('Enter');assert banner.get_attribute('open') is None
       page.emulate_media(media='print');expect(banner).to_be_hidden();page.emulate_media(media='screen')
       check_up(page,'/',lang)
       ctx.set_offline(False)
       expect(banner).to_have_count(0)
       print('PASS cold site status, keyboard, print, reconnect',lang,width,flush=True)
      else:base['wait_for_cache'](page,['/','/for-teachers/app/'])
     except Exception as e:fails.append((lang,width,offline,str(e)));print('FAIL',fails[-1],flush=True)
     finally:ctx.close()
finally:server.shutdown();server.server_close()
print('Failures:',json.dumps(fails,ensure_ascii=False),flush=True);sys.exit(bool(fails))
