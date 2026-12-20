"""Restored illustrated home cards: exact logo colours, readable text, real interactions and cold SW."""
import os, re, sys
from pathlib import Path
from tempfile import TemporaryDirectory
from runpy import run_path
from functools import partial
from http.server import ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
base=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
server=ThreadingHTTPServer(('127.0.0.1',0),partial(base['Quiet'],directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
def L(rgb):
 x=[int(v)/255 for v in re.findall(r'\d+',rgb)[:3]]
 return sum(a*b for a,b in zip([v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in x],[.2126,.7152,.0722]))
def contrast(c,d):
 a,b=sorted([L(c),L(d)])
 return (b+.05)/(a+.05)
fails=[];screens=ROOT.parent/'home-restored-screens';screens.mkdir(exist_ok=True)
try:
 with sync_playwright() as w:
  for lang,width in [('ru',390),('kk',320),('ru',1366),('kk',1280)]:
   with TemporaryDirectory() as profile:
    for offline in (False,True):
     ctx=w.chromium.launch_persistent_context(profile,executable_path=os.environ['CHROME'],args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'],viewport={'width':width,'height':844},has_touch=width<=390,reduced_motion='reduce')
     ctx.set_offline(offline);p=ctx.new_page();p.on('dialog',lambda d:d.dismiss())
     try:
      res=p.goto(origin+'/?lang='+lang,wait_until='load')
      if offline:assert res.from_service_worker and not p.evaluate('navigator.onLine')
      expect(p.locator('html')).to_have_attribute('lang',re.compile('^'+lang+'(?:-.*)?$'))
      expect(p.locator('.td-actions .td-act')).to_have_count(3)
      expect(p.locator('#brandStart')).to_have_count(0)
      colors=[]
      for card,target in zip(p.locator('.td-actions .td-act').all(),['rgb(37, 99, 235)','rgb(34, 197, 94)','rgb(249, 115, 22)']):
       expect(card).to_be_visible()
       expect(card.locator('.lesson-art')).to_have_count(1)
       img,bg,mat,matImg,heading,desc=card.evaluate("""e=>[getComputedStyle(e).backgroundImage,getComputedStyle(e).backgroundColor,getComputedStyle(e,'::before').backgroundColor,getComputedStyle(e,'::before').backgroundImage,getComputedStyle(e.querySelector('b')).color,getComputedStyle(e.querySelector(':scope >span')).color]""")
       assert img==matImg=='none' and bg=='rgb(255, 255, 255)' and mat==target,(img,bg,mat,target)
       assert contrast(bg,heading)>=4.5 and contrast(bg,desc)>=4.5,(bg,heading,desc)
       colors.append(mat)
       card.focus()
       assert card.evaluate('e=>getComputedStyle(e).outlineStyle')=='solid'
      assert len(set(colors))==3
      assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
      p.screenshot(path=str(screens/f'home-{lang}-{width}-{"cold" if offline else "warm"}.png'))
      p.locator('.td-check').click();expect(p.locator('#tdChoose')).to_be_visible();p.keyboard.press('Escape');expect(p.locator('#tdChoose')).to_be_hidden()
      if not offline:
       base['wait_for_cache'](p,['/','/for-teachers/app/'])
      p.locator('#tdQ').fill('таймер');p.locator('#tdQ').press('Enter')
      expect(p.locator('#catalogSearchInput')).to_have_value('таймер',timeout=30000)
      print('PASS',lang,width,'cold' if offline else 'warm',flush=True)
     except Exception as e:fails.append((lang,width,offline,str(e)));print('FAIL',fails[-1],flush=True)
     finally:ctx.close()
finally:server.shutdown();server.server_close()
print('Failures:',fails,flush=True);sys.exit(bool(fails))
