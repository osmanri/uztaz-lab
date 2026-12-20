"""V6 catalog and home retain functioning targets with flat logo-colour covers and one consistent action colour."""
import os, re
from runpy import run_path
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from functools import partial
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parents[1]
h=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
server=ThreadingHTTPServer(('127.0.0.1',0),partial(h['Quiet'],directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
def styles(q): return q.evaluate('e=>{let s=getComputedStyle(e),r=e.getBoundingClientRect();return {bg:s.backgroundImage,fill:s.backgroundColor,fg:s.color,shadow:s.boxShadow,transform:s.transform,transition:s.transitionDuration,h:r.height,w:r.width,x:r.x+scrollX,y:r.y+scrollY,tone:s.getPropertyValue("--catalog-tone").trim(),position:s.backgroundPosition}}')
try:
 with sync_playwright() as pw:
  for lang in ('ru','kk'):
   for width in (320,390,1280):
    for mode in ('no-preference','reduce'):
     with TemporaryDirectory() as profile:
      for offline in (False,True):
       ctx=pw.chromium.launch_persistent_context(profile,executable_path=os.environ['CHROME'],viewport={'width':width,'height':844},has_touch=width<=390,reduced_motion=mode,args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'])
       try:
        ctx.set_offline(offline);page=ctx.new_page();page.set_default_timeout(6000)
        res=page.goto(origin+'/?lang='+lang)
        if offline: assert res.from_service_worker
        expect(page.locator('.td-act[data-an-glowing-card]')).to_have_count(3)
        tiles=page.locator('#tdPinned .td-tool')
        expect(tiles).to_have_count(3)
        assert all(styles(x)['bg']=='none' for x in tiles.all())
        assert all(styles(x)['h']>=44 for x in tiles.all())
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        if not offline: h['wait_for_cache'](page,['/','/for-teachers/app/','/app/countdown.html'])
        res=page.goto(origin+'/for-teachers/app/?lang='+lang)
        if offline: assert res.from_service_worker
        expect(page.locator('html')).to_have_attribute('lang',re.compile('^'+lang+'(?:-|$)'))
        cards=page.locator('#catalogGrid .catalog-card')
        expect(cards).to_have_count(47)
        tones={styles(cards.nth(i))['tone'] for i in range(47)}
        assert len(tones)>=6,tones
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        primary=cards.locator('.catalog-card-actions>a.btn-primary')
        card=page.locator('#catalogGrid .catalog-card[data-id=countdown]')
        launch=card.locator('.catalog-card-actions>a.btn-primary')
        guide=card.locator('.btn-how-it-works')
        fav=card.locator('.fav-btn')
        expect(launch).to_be_visible()
        before=styles(launch)
        assert primary.count()==47
        assert primary.evaluate_all("""items=>items.every(el=>{const s=getComputedStyle(el);return s.backgroundImage==='none' && s.backgroundColor==='rgb(37, 99, 235)'})""")
        assert before['bg']=='none' and before['fg']=='rgb(255, 255, 255)' and before['h']>=44
        assert styles(guide)['h']>=44
        page.keyboard.press('Tab');launch.focus();page.wait_for_timeout(200)
        after=styles(launch)
        assert all(abs(before[k]-after[k])<.1 for k in ('x','y','w','h'))
        assert after['transform']=='none'
        if mode=='reduce': assert after['transition']=='0s'
        expect(launch).to_be_focused()
        guide.press('Enter')
        page.keyboard.press('Escape')
        expect(guide).to_be_focused()
        old=fav.get_attribute('aria-pressed')
        fav.press('Space');expect(fav).to_have_attribute('aria-pressed','false' if old=='true' else 'true')
        fav.press('Space');expect(fav).to_have_attribute('aria-pressed',old)
        launch.press('Enter')
        page.wait_for_load_state('domcontentloaded')
        assert '/app/countdown.html' in page.url,page.url
        print('PASS V6',lang,width,mode,'cold' if offline else 'warm',flush=True)
       finally: ctx.close()
finally: server.shutdown();server.server_close()
