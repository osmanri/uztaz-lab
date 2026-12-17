"""Narrow classroom controls should be visible and clickable, not clipped.
Does not certify the simulation's financial formulas or T32."""
import os,sys
from pathlib import Path
from http.server import ThreadingHTTPServer
from threading import Thread
from functools import partial
from runpy import run_path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
base=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
server=ThreadingHTTPServer(('127.0.0.1',0),partial(base['Quiet'],directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
fails=[];screens=ROOT.parent/'design-economy-screens';screens.mkdir(exist_ok=True)
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
  for lang in ['ru','kk']:
   for width in [320,390,768,1280]:
    ctx=b.new_context(viewport={'width':width,'height':844},reduced_motion='reduce',service_workers='block',has_touch=width<=390)
    ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
    page=ctx.new_page();page.on('dialog',lambda d:d.dismiss())
    try:
     page.goto(origin+'/app/economic-simulator.html?lang='+lang)
     expect(page.locator('body')).to_have_attribute('data-ul-v3-tool','economic-simulator')
     heading=page.locator('.welcome-header h1')
     if width<=390:assert heading.evaluate('e=>parseFloat(getComputedStyle(e).fontSize)')<=36
     page.screenshot(path=str(screens/f'econ-menu-{lang}-{width}.png'))
     page.locator('button[onclick="startNewGame()"]').click()
     expect(page.locator('#game-screen')).to_have_class('screen active')
     for button in page.locator('#game-screen .action-buttons button').all():
      button.scroll_into_view_if_needed()
      r=button.bounding_box()
      assert r and r['x']>=-1 and r['x']+r['width']<=width+1,(button.inner_text(),r)
      assert button.evaluate("""e=>{const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return t===e||e.contains(t)}"""),button.inner_text()
     page.screenshot(path=str(screens/f'econ-active-{lang}-{width}.png'))
     page.locator('button[onclick="showMainMenu()"]').first.click()
     expect(page.locator('#main-menu')).to_have_class('screen active')
     print('PASS',lang,width,flush=True)
    except Exception as e:fails.append((lang,width,str(e)));print('FAIL',fails[-1],flush=True)
    finally:ctx.close()
  b.close()
finally:server.shutdown();server.server_close()
print('Failures:',fails,flush=True);sys.exit(bool(fails))
