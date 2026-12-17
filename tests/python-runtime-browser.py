"""T30: genuine pinned Pyodide distribution, deliberate network failure/retry.
Set PYODIDE_TEST_DIR to the five official v0.26.4 distribution assets (test only).
No product file is replaced and no fake Python output is injected.
"""
from pathlib import Path
from runpy import run_path
from functools import partial
from http.server import ThreadingHTTPServer
from threading import Thread
from tempfile import TemporaryDirectory
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
import os, sys

ROOT=Path(__file__).resolve().parents[1]
base=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
ASSETS=Path(os.environ.get('PYODIDE_TEST_DIR',ROOT.parent/'pyodide-test'))
NAMES={'pyodide.js','pyodide.asm.js','pyodide.asm.wasm','python_stdlib.zip','pyodide-lock.json'}
PREFIX='https://cdn.jsdelivr.net/pyodide/v0.26.4/full/'
ROUTE='/app/python-trainer.html'
DRAFT='# classroom draft\nprint(6 * 7)'


def check(page,ctx,mode,gate):
    p=page.locator
    status=p('#engineStatusBadge')
    editor=p('#codeEditor')
    run=p('#runCodeBtn')
    stop=p('#stopExecutionBtn')
    retry=p('#retryPython')
    expect(status).to_have_attribute('data-state','unavailable',timeout=30000)
    expect(run).to_be_disabled()
    expect(editor).to_be_editable()
    if mode=='offline':
        expect(editor).to_have_value(DRAFT)
    else:
        editor.fill(DRAFT)
    p('#copyCodeBtn').click()
    expect(p('#editorFeedback')).not_to_be_empty()
    assert page.evaluate('navigator.clipboard.readText()') == DRAFT
    retry.click()
    expect(status).to_have_attribute('data-state','unavailable',timeout=30000)
    expect(editor).to_have_value(DRAFT)
    gate['loaded']=True
    if mode=='offline':
        ctx.set_offline(False)
    else:
        retry.click()
    expect(status).to_have_attribute('data-state','ready',timeout=45000)
    assert NAMES <= gate['provided']
    expect(editor).to_have_value(DRAFT)
    run.click()
    expect(p('#consolePane .console-stdout').last).to_have_text('42',timeout=12000)
    editor.fill('# ordinary long arithmetic\nprint(sum(n*n for n in range(30000000)))')
    run.click()
    expect(status).to_have_attribute('data-state','running')
    stop.click()
    expect(status).to_have_attribute('data-state',__import__('re').compile('loading|ready'))
    expect(status).to_have_attribute('data-state','ready',timeout=45000)
    editor.fill('print(3 + 4)')
    run.click()
    expect(p('#consolePane .console-stdout').last).to_have_text('7',timeout=12000)
    page.wait_for_timeout(5200)
    expect(p('#consolePane .console-stdout').last).to_have_text('7')
    expect(status).to_have_attribute('data-state','ready')
    editor.fill(DRAFT)
    page.reload()
    expect(editor).to_have_value(DRAFT)
    expect(status).to_have_attribute('data-state','ready',timeout=45000)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    return 'authentic WASM 42 and 7, unavailable and retry, copy, stop, no stale timeout, unrun draft reload'


def main():
    for name in NAMES:
        if not (ASSETS/name).is_file():raise FileNotFoundError(f'Missing pinned Pyodide test asset: {name}')
    s=ThreadingHTTPServer(('127.0.0.1',0),partial(base['Quiet'],directory=str(ROOT)))
    Thread(target=s.serve_forever,daemon=True).start()
    origin=f'http://127.0.0.1:{s.server_port}'
    chrome=os.environ['CHROME']
    args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost']
    fails=[]
    with sync_playwright() as pw:
      for lang in ('ru','kk'):
        for width in map(int,os.environ.get('TEST_WIDTHS','390,1280').split(',')):
          with TemporaryDirectory() as profile:
            for offline in (False,True):
              ctx=pw.chromium.launch_persistent_context(profile, executable_path=chrome,args=args,viewport={'width':width,'height':844},has_touch=width<=390,reduced_motion='reduce')
              ctx.grant_permissions(['clipboard-read','clipboard-write'],origin=origin)
              gate={'loaded':False,'provided':set()}
              def route_handler(route):
                name=urlparse(route.request.url).path.rsplit('/',1)[-1]
                if not gate['loaded'] or name not in NAMES:return route.abort()
                gate['provided'].add(name)
                mime={'js':'application/javascript','wasm':'application/wasm','json':'application/json','zip':'application/zip'}[name.rsplit('.',1)[-1]]
                route.fulfill(status=200,path=ASSETS/name,headers={'Access-Control-Allow-Origin':'*','content-type':mime})
              ctx.route(PREFIX+'*',route_handler)
              ctx.set_offline(offline)
              page=ctx.new_page()
              page.set_default_timeout(8000)
              errors=[]
              page.on('pageerror',lambda error: errors.append(str(error)))
              mode='offline' if offline else 'online'
              try:
                if offline:
                    home=page.goto(origin+'/')
                    assert home.from_service_worker
                response=page.goto(origin+ROUTE+f'?lang={lang}')
                if offline:assert response.from_service_worker and not page.evaluate('navigator.onLine')
                if page.locator('#ulOffline').is_visible():page.locator('#ulOffline button').click()
                expect(page.locator('html')).to_have_attribute('lang',lang)
                report=check(page,ctx,mode,gate)
                assert not errors,errors
                if not offline:
                    base['wait_for_cache'](page,[ROUTE])
                    # Keep prepared app pages + draft, but model an unprepared engine
                    # on the next cold start by removing only its CDN entries.
                    page.evaluate('''async prefix => {
                      for(const name of await caches.keys()){
                        const cache=await caches.open(name);
                        for(const key of await cache.keys()){
                          if(key.url.startsWith(prefix))await cache.delete(key);
                        }
                      }
                    }''',PREFIX)
                    ctx.new_cdp_session(page).send('Network.clearBrowserCache')
                print('PASS T30',lang,width,mode,report,flush=True)
              except Exception as exc:
                fails.append((lang,width,mode,str(exc)));print('FAIL',fails[-1],flush=True)
              finally:ctx.close()
    s.shutdown();s.server_close()
    print('Failures:',fails,flush=True)
    return bool(fails)

if __name__=='__main__':sys.exit(main())
