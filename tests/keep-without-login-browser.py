"""Work is kept without an account after one click, and only then. Synthetic data, loopback only."""
import os,sys
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
LEGACY={'ul_planner':'[{"id":"old","parts":{},"task":"bundle","topic":"OLD-UNKNOWN"}]','ul_context':'{"topic":"OLD-UNKNOWN"}'}
RAW="()=>Object.fromEntries(['ul_planner','ul_context'].map(k=>[k,localStorage.getItem(k)]))"
KEPT="()=>Object.keys(localStorage).filter(k=>k.startsWith('ustaz:v2:device')).length"
def run(b,o,lang,w):
    c=b.new_context(viewport={'width':w,'height':844},service_workers='block');errors=[]
    c.route('**/*',lambda r:r.continue_() if r.request.url.startswith((o,'blob:','data:')) else r.abort())
    def page(path):
        p=c.new_page();p.set_default_timeout(10000);p.on('pageerror',lambda e:errors.append(str(e)));p.goto(o+path,wait_until='domcontentloaded');return p
    a=page('/?lang='+lang);a.evaluate("d=>{for(const k in d)localStorage.setItem(k,d[k])}",LEGACY)
    # 1. Default: nothing outlives the tab, old records stay closed.
    a.goto(o+'/lesson/?sample=bundle#bundle');expect(a.locator('#result-bundle')).not_to_be_empty()
    a.goto(o+'/my/');expect(a.locator('#matAI')).to_be_visible();expect(a.locator('#tfLogin')).not_to_be_visible()
    expect(a.locator('#myWorks .my-card')).to_have_count(1)
    b2=page('/my/');expect(b2.locator('#myEmpty')).to_be_visible();assert a.evaluate(KEPT)==0
    # 2. A full disk leaves no half-written copy and says so.
    b2.evaluate("()=>{window.realSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith('ustaz:v2:device'))throw new DOMException('full','QuotaExceededError');return realSet.call(this,k,v)}}")
    b2.locator('#keepHere').click();expect(b2.locator('#privacyMode')).to_contain_text('не дал' if lang=='ru' else 'рұқсат бермеді')
    assert b2.evaluate(KEPT)==0;b2.close();a.bring_to_front()
    # 3. One click, no reload: the work of this tab comes along and is there in a new tab.
    a.locator('#keepHere').click();expect(a.locator('#privacyMode')).to_have_text('Работа сохраняется на этом устройстве.' if lang=='ru' else 'Жұмысыңыз осы құрылғыда сақталады.')
    expect(a.locator('#myWorks .my-card')).to_have_count(1);a.close()
    h=page('/');expect(h.locator('#tdContinue')).to_be_visible();h.locator('#tdContinue').click()
    h.wait_for_url('**/lesson**');expect(h.locator('#result-bundle')).not_to_be_empty()
    # 4. Class screen text and a new assessment survive closing the tab too.
    h.goto(o+'/lesson/?x=1#board');h.locator('#instruction').fill('BOARD-TASK');expect(h.locator('#boardDraftState')).to_contain_text('на этом устройстве' if lang=='ru' else 'осы құрылғыда');h.close()
    h=page('/lesson/#board');expect(h.locator('#instruction')).to_have_value('BOARD-TASK')
    h.goto(o+'/my/');h.evaluate("""()=>ULPrivate.local.setItem('ul_sor_workspace',JSON.stringify({current:'w1',works:['w1','w2'].map(id=>({id,kind:'СОР',subject:'S-'+id,grade:'5',section:'SEC-'+id,minutes:20,tasks:[],updated:1}))}))""")
    h.reload();h.locator('#myWorks .my-card',has_text='SEC-w2').click();h.wait_for_url('**/sor-builder**')
    assert h.evaluate("()=>JSON.parse(ULPrivate.local.getItem('ul_sor_workspace')).current")=='w2'
    # 5. Tools share the same choice.
    t=page('/app/randomizer.html');assert t.evaluate('()=>ULPrivate.mode')=='device'
    expect(t.locator('#keepHere')).to_have_count(0)
    # 6. Erase: every open tab is back to temporary work; old unknown records keep their bytes.
    h.bring_to_front();h.goto(o+'/');h.locator('[data-profile]:visible').first.click();expect(h.locator('#pfLogout')).to_be_visible();expect(h.locator('#pfKeep')).to_be_hidden()
    h.locator('#pfLogout').click();h.locator('dialog.ui-sheet .ui-row.danger').click()
    h.wait_for_function("()=>window.ULPrivate?.mode==='temporary'");t.wait_for_function("()=>window.ULPrivate?.mode==='temporary'")
    assert h.evaluate(KEPT)==0 and h.evaluate(RAW)==LEGACY
    expect(h.locator('#tdContinue')).to_be_hidden();assert 'OLD-UNKNOWN' not in h.locator('body').inner_text()
    # 7. The profile offers the same choice.
    h.wait_for_load_state('load')
    h.locator('[data-profile]:visible').first.click();h.locator('#pfKeep').click();assert h.evaluate('()=>ULPrivate.mode')=='device'
    # 8. Signing in never exposes this work under an account, and it is still here afterwards.
    h.evaluate("()=>localStorage.setItem('teacher-session','{}')");h.goto(o+'/my/');assert h.evaluate('()=>ULPrivate.mode')=='temporary' and not h.evaluate('()=>ULPrivate.keep()')
    h.evaluate("()=>localStorage.removeItem('teacher-session')");h.goto(o+'/my/');assert h.evaluate('()=>ULPrivate.mode')=='device'
    c.close();assert not errors,errors
    print('PASS',lang,w,'temporary by default; one click keeps lesson, board, assessment and tools; full disk; erase; old records unchanged',flush=True)
if __name__=='__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    s=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)));Thread(target=s.serve_forever,daemon=True).start()
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ.get('CHROME') or None)
        for lang,w in (('ru',1280),('kk',390)):run(b,f'http://127.0.0.1:{s.server_port}',lang,w)
        b.close()
