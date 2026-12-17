"""Master T31: authentic pinned Pyodide assets, no real CDN or paid service.
Set CHROME and optionally PYODIDE_TEST_DIR, as in python-runtime-browser.py.
"""
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
import os
ROOT=Path(__file__).resolve().parents[1]
ASSETS=Path(os.environ.get('PYODIDE_TEST_DIR', ROOT.parent/'pyodide-test'))
CHROME=os.environ['CHROME']
URL='/app/code-debugger.html'; P='https://cdn.jsdelivr.net/pyodide/v0.26.4/full/'
NAMES={'pyodide.js','pyodide.asm.js','pyodide.asm.wasm','pyodide-lock.json','python_stdlib.zip'}
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kw):super().__init__(*args,directory=str(ROOT),**kw)
 def log_message(self,*args): pass
 def copyfile(self,src,dst):
  try:super().copyfile(src,dst)
  except (BrokenPipeError,ConnectionResetError):pass
def run():
 s=ThreadingHTTPServer(('127.0.0.1',0),Handler);Thread(target=s.serve_forever,daemon=True).start()
 origin=f'http://127.0.0.1:{s.server_port}';fails=[]
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=CHROME,args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'])
  for lang,w in [('ru',390),('kk',1280),('kk',390),('ru',1280)]:
   c=b.new_context(service_workers='block',viewport={'width':w,'height':844},has_touch=w<=390)
   allowed=False; seen=set()
   def route(r):
    name=r.request.url.rsplit('/',1)[-1]
    if not allowed or name not in NAMES:r.abort();return
    seen.add(name)
    mime={'js':'application/javascript','wasm':'application/wasm','zip':'application/zip','json':'application/json'}[name.rsplit('.',1)[-1]]
    r.fulfill(path=ASSETS/name,headers={'content-type':mime,'access-control-allow-origin':'*'})
   c.route(P+'*',route);p=c.new_page();p.set_default_timeout(7500)
   errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
   l=p.locator
   try:
    p.goto(origin+URL+'?lang='+lang)
    st=l('#engineStatusBadge');ed=l('#codeEditorTextarea');go=l('#diagnosticGo');dg=l('#diagnosticText');run=l('#btnRunEditor');grade=l('#btnTestEditor'); stop=l('#btnStopExecution')
    expect(l('html')).to_have_attribute('lang',lang);expect(st).to_have_attribute('data-state','unavailable');expect(run).to_be_disabled()
    row=l('#codeLinesWrap button[data-line="2"]')
    if w==390:row.tap()
    else:row.press('Enter')
    expect(row).to_have_attribute('aria-pressed','true');l('[data-type=syntax]').click();l('#btnCheckFind').click();expect(l('#findFeedbackBox')).to_have_class('find-feedback-box success');expect(l('#xpCount')).to_have_text('25')
    l('#btnCheckFind').click();expect(l('#xpCount')).to_have_text('25');l('#btnGoToFixMode').click()
    template=ed.input_value(); assert 'if age >= 18\n' in template
    # Special editing with no input on native browser events; language & reload must retain it.
    ed.fill('if True:');ed.press('End');ed.press('Enter');ed.press('Tab');expect(ed).to_have_value('if True:\n        ');other='ru' if lang=='kk' else 'kz';l('.lang-btn[data-lang='+other+']').click();expect(ed).to_have_value('if True:\n        ');p.reload();expect(l('#viewModeFix')).to_be_visible();expect(ed).to_have_value('if True:\n        ')
    expect(st).to_have_attribute('data-state','unavailable');ed.fill(template)
    allowed=True
    if w==390:p.evaluate("window.dispatchEvent(new Event('online'))")
    else:l('#retryPython').click()
    expect(st).to_have_attribute('data-state','ready',timeout=45000);assert seen==NAMES
    l('#tabBtnStdin').click();l('#customStdinInput').fill('20')
    run.click();expect(dg).to_contain_text('SyntaxError');expect(l('#diagnosticBox')).to_have_attribute('data-line','2');expect(l('#editorLineNumbers .error-line')).to_have_text('2');expect(dg).to_contain_text('2-жол' if lang=='kk' else 'Строка 2')
    assert 'Traceback' not in l('#paneConsole').inner_text() and 'if age >= 18:' not in dg.inner_text()
    go.click();assert ed.evaluate('e=>e.value.slice(e.selectionStart,e.selectionEnd)')=='if age >= 18'
    l('.lang-btn[data-lang='+other+']').click();expect(dg).to_contain_text('Строка 2' if lang=='kk' else '2-жол');expect(ed).to_have_value(template)
    l('.lang-btn[data-lang='+('kz' if lang=='kk' else 'ru')+']').click()
    fixed=template.replace('if age >= 18\n','if age >= 18:\n');ed.fill(fixed);expect(l('#diagnosticBox')).not_to_be_visible();run.click();expect(l('#paneConsole .console-stdout').last).to_have_text('Access granted');grade.click();expect(l('#testsTableBody .test-badge.pass')).to_have_count(2);expect(l('#xpCount')).to_have_text('50');grade.click();expect(l('#testsTableBody .test-badge.pass')).to_have_count(2);expect(l('#xpCount')).to_have_text('50')
    ed.fill('print(sum(n*n for n in range(30000000)))');grade.click();expect(st).to_have_attribute('data-state','running');stop.click();expect(run).to_be_disabled();expect(st).to_have_attribute('data-state','ready',timeout=45000)
    ed.fill('print(3 + 4)');run.click();expect(l('#paneConsole .console-stdout').last).to_have_text('7')
    if lang=='ru' and w==390:
     ed.fill('print(sum(n*n for n in range(200000000)))');run.click();expect(l('#paneConsole .console-stderr').last).to_contain_text('5',timeout=10000);expect(st).to_have_attribute('data-state','ready',timeout=45000);ed.fill('print(3 + 4)');run.click();expect(l('#paneConsole .console-stdout').last).to_have_text('7')
    l('#nextTaskBtn').click();l('#prevTaskBtn').click();expect(ed).to_have_value('print(3 + 4)');expect(l('#diagnosticBox')).not_to_be_visible()
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    assert not errors,errors
    print('PASS',lang,w,'true Find line2, scoped SyntaxError & localized/selected line 2, correct output/2 tests/XP once, draft custom keys/switch/refresh, genuine worker failure/retry/stop/restart; real pinned assets',flush=True)
   except Exception as e:
    print('FAIL',lang,w,str(e),errors[:3],flush=True);fails.append((lang,w))
   finally:c.close()
  b.close()
 s.shutdown();return bool(fails)
if __name__=='__main__':raise SystemExit(run())
