"""Check relocated language and offline notice in every tool plus representative cold SW navigation."""
import os, json, sys
from pathlib import Path
from tempfile import TemporaryDirectory
from runpy import run_path
from functools import partial
from http.server import ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
harness=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
CHROME=os.environ['CHROME']
routes=['/app/'+p.name for p in sorted((ROOT/'app').glob('*.html'))]
if os.environ.get('CHROME_ROUTE'): routes=[os.environ['CHROME_ROUTE']]
s=ThreadingHTTPServer(('127.0.0.1',0),partial(harness['Quiet'],directory=str(ROOT)))
Thread(target=s.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{s.server_port}'
fails=[]; count=0
def check_buttons(page, route, lang):
    expect(page.locator('html')).to_have_attribute('lang',lang)
    state=page.evaluate("""()=>{const b=document.querySelector('.lang-switch-app');const native=document.querySelector('[data-site-languages]');const r=b?.getBoundingClientRect(), c=b?getComputedStyle(b):null;return {n:document.querySelectorAll('.lang-switch-app').length,native:!!native,fixed:c?.position==='fixed',height:r?.height,width:r?.width,visible:r?.height>0&&r?.width>0,overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth)};}""")
    assert state['n']==(0 if state['native'] else 1),state
    if state['n']:
        assert state['visible'] and not state['fixed'] and state['height']>=43 and state['width']>=43,state
        b=page.locator('.lang-switch-app')
        expect(b).to_have_attribute('aria-label', 'Перейти на казахский язык' if lang=='ru' else 'Орыс тіліне ауысу')
        b.scroll_into_view_if_needed()
        assert b.evaluate("""e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===e||e.contains(hit)}"""),state
    return state
try:
 with sync_playwright() as w:
    browser=w.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    for lang,width in [('ru',390),('kk',320),('kk',1280)]:
      ctx=browser.new_context(viewport={'width':width,'height':844},has_touch=width<=390,reduced_motion='reduce',service_workers='block')
      ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
      page=ctx.new_page();page.on('dialog',lambda d:d.dismiss())
      for route in routes:
        try:
          page.goto(origin+route+f'?lang={lang}',wait_until='load')
          page.wait_for_timeout(150)
          state=check_buttons(page,route,lang)
          print('PASS',lang,width,route,json.dumps(state),flush=True);count+=1
        except Exception as e:
          fails.append((route,lang,width,str(e)));print('FAIL',fails[-1],flush=True)
      ctx.close()
    browser.close()
    # Genuine cold SW app page and language switch plus inline offline status.
    for lang,width,route in [('ru',390,'/app/crossword-generator.html'),('kk',1280,'/app/qr-generator.html'),('ru',390,'/app/economic-simulator.html')]:
      if os.environ.get('CHROME_ROUTE') and route!=os.environ['CHROME_ROUTE']:continue
      with TemporaryDirectory() as profile:
        for offline in (False,True):
          ctx=w.chromium.launch_persistent_context(profile,executable_path=CHROME,args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'],viewport={'width':width,'height':844},has_touch=width<=390,reduced_motion='reduce')
          ctx.set_offline(offline)
          page=ctx.new_page();page.on('dialog',lambda d:d.dismiss())
          try:
            res=page.goto(origin+route+f'?lang={lang}')
            page.wait_for_timeout(150)
            if offline:
                assert res.from_service_worker and not page.evaluate('navigator.onLine')
                notice=page.locator('#ulOffline')
                expect(notice).to_be_visible()
                assert notice.evaluate('e=>getComputedStyle(e).position!=="fixed"'),notice.evaluate('e=>[e.outerHTML,getComputedStyle(e).position,[...document.scripts].map(s=>s.src).filter(s=>s.includes("brand"))]')
                assert notice.inner_text().strip()
                if route.endswith('economic-simulator.html'):
                    page.locator('button[onclick="startNewGame()"]').click()
                    expect(page.locator('#game-screen')).to_have_class('screen active')
                    expect(page.locator('#game-screen .lang-switch-app')).to_be_visible()
                    expect(page.locator('#game-screen #ulOffline')).to_be_visible()
                page.locator('#ulOffline button').click()
                expect(notice).to_have_count(0)
                check_buttons(page,route,lang)
                if not route.endswith('economic-simulator.html'):
                    page.locator('.lang-switch-app').press('Enter')
                    expect(page.locator('html')).to_have_attribute('lang','kk' if lang=='ru' else 'ru')
                print('PASS cold',route,lang,width,flush=True)
            else:
                check_buttons(page,route,lang)
                harness['wait_for_cache'](page,[route])
          except Exception as e:
              import traceback;traceback.print_exc();fails.append((route,lang,width,offline,str(e)));print('FAIL',fails[-1],flush=True)
          finally:ctx.close()
finally:s.shutdown();s.server_close()
print('Initial:',count,'Failures:',json.dumps(fails,ensure_ascii=False),flush=True)
sys.exit(bool(fails))
