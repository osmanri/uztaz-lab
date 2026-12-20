"""T31 cold start from saved school device: shell and draft without optional runtime."""
import runpy,os
from tempfile import TemporaryDirectory
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
A=runpy.run_path(str(Path(__file__).with_name('code-debugger-browser.py'))); ROOT=A['ROOT']; URL=A['URL']; P=A['P']; N=A['NAMES']
cache=runpy.run_path(str(ROOT/'tests/timeline-and-map-browser.py'))['wait_for_cache']
s=A['ThreadingHTTPServer'](('127.0.0.1',0),A['Handler']);A['Thread'](target=s.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{s.server_port}'
fails=[]
with sync_playwright() as pw:
 for lang in ('ru','kk'):
  for w in (390,1280):
   try:
    with TemporaryDirectory() as profile:
     for off in (False,True):
      c=pw.chromium.launch_persistent_context(profile,executable_path=A['CHROME'],viewport={'width':w,'height':844},has_touch=w==390,reduced_motion='reduce',args=['--no-sandbox','--host-resolver-rules=EXCLUDE 127.0.0.1, MAP * ~NOTFOUND'])
      allowed=False;hits=set()
      def route(r):
       name=r.request.url.rsplit('/',1)[-1]
       if not allowed or name not in N:r.abort();return
       mime={'js':'application/javascript','json':'application/json','wasm':'application/wasm','zip':'application/zip'}[name.rsplit('.',1)[-1]];hits.add(name)
       r.fulfill(path=A['ASSETS']/name,headers={'content-type':mime,'access-control-allow-origin':'*'})
      c.route(P+'*',route);c.set_offline(off)
      p=c.new_page();p.set_default_timeout(7500);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
      try:
       if not off:
        p.goto(origin+'/for-teachers/app/?lang='+lang)
        # Use the actual link from the catalog.
        p.locator('#catalogSearchInput').fill('Code Debugger')
        item=p.locator('a[href="/app/code-debugger.html"]').first
        item.click()
        p.wait_for_load_state()
       else:
        home=p.goto(origin+'/');assert home.from_service_worker
        resp=p.goto(origin+URL+'?lang='+lang);assert resp.from_service_worker and not p.evaluate('navigator.onLine')
        if p.locator('#ulOffline').is_visible():p.locator('#ulOffline button').click()
       p.on('pageerror',lambda e:errors.append(str(e)));l=p.locator
       expect(l('html')).to_have_attribute('lang',lang);st=l('#engineStatusBadge');ed=l('#codeEditorTextarea')
       expect(st).to_have_attribute('data-state','unavailable',timeout=20000);expect(l('#btnRunEditor')).to_be_disabled()
       if not off:
        l('#modeBtnFix').click();ed.fill('# lesson draft\nif True\n    print(7)');cache(p,[URL]);print('PASS prepare',lang,w,'catalog actual link; optional runtime unavailable & scratch saved; shell in SW',flush=True)
       else:
        expect(ed).not_to_have_value('# lesson draft\nif True\n    print(7)');l('#modeBtnFix').click();ed.fill('# lesson draft\nif True\n    print(7)');p.reload();expect(l('#viewModeFix')).to_be_visible();expect(ed).to_have_value('# lesson draft\nif True\n    print(7)')
        l('#retryPython').click();expect(st).to_have_attribute('data-state','unavailable')
        allowed=True;c.set_offline(False)
        expect(st).to_have_attribute('data-state','ready',timeout=45000);assert hits==N,hits;l('#btnRunEditor').click();expect(l('#diagnosticBox')).to_have_attribute('data-line','2');expect(l('#diagnosticText')).to_contain_text('2-жол' if lang=='kk' else 'Строка 2')
        ed.fill('# lesson draft\nif True:\n    print(7)');l('#btnRunEditor').click();expect(l('#paneConsole .console-stdout').last).to_have_text('7');expect(l('#diagnosticBox')).not_to_be_visible()
        print('PASS cold',lang,w,'SW shell, offline draft/edit, engine absent; online event loads 5 real files; true SyntaxError line 2 then 7',flush=True)
       assert not errors,errors
      finally:c.close()
   except Exception as e:
    print('FAIL',lang,w,str(e),flush=True);fails.append((lang,w))
s.shutdown();print('Failures:',fails,flush=True);raise SystemExit(bool(fails))
