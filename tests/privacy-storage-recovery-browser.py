"""P02–P06: disposable loopback browser + mocked Auth; no real credentials, DB, or cloud traffic."""
import json, os, tempfile, time
from functools import partial
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect

class Static(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_GET(self):
        if self.path=='/__setup':
            self.send_response(200);self.end_headers();self.wfile.write(b'<title>Fixture</title>');return
        super().do_GET()
    def copyfile(self,source,out):
        try:super().copyfile(source,out)
        except (BrokenPipeError,ConnectionResetError):pass

def run():
    root=Path(__file__).resolve().parents[1]
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Static,directory=str(root)))
    Thread(target=server.serve_forever,daemon=True).start()
    origin='http://127.0.0.1:'+str(server.server_port)
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-background-networking'],headless=True)
            c=browser.new_context(service_workers='block')
            def intercept(route):
                url=urlsplit(route.request.url)
                if url.hostname=='127.0.0.1':return route.continue_()
                if url.hostname=='jsxloooowamqgmclhjos.supabase.co' and url.path=='/auth/v1/user':
                    uid={'Bearer fixture-A':'A','Bearer fixture-B':'B'}.get(route.request.headers.get('authorization'))
                    return route.fulfill(status=200 if uid else 401,json={'id':uid},headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'apikey, authorization','Access-Control-Allow-Methods':'GET,OPTIONS'})
                return route.abort()
            c.route('**/*',intercept)
            c.set_default_timeout(20000)
            c.add_init_script("""{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(window.__quota&&k.startsWith('ustaz:v2:')&&k.endsWith(window.__quota))throw new DOMException('Fixture','QuotaExceededError');return set.call(this,k,v);};}""")
            p=c.new_page(); control=c.new_page();control.goto(origin+'/__setup')
            original={'ul_planner':'[{"id":"private-old-identifier","topic":"OLD-HIDDEN"}]','ul_context':'{"topic":"OLD-HIDDEN"}',
                      'ul_notedraft':'"OLD-HIDDEN"','ul_sor_works':'[{"id":"old","topic":"OLD-HIDDEN"}]',
                      'ul_sor_current':'old','ul_lib':'[{"id":"old","text":"OLD-HIDDEN"}]'}
            control.evaluate('(v)=>Object.entries(v).forEach(([k,x])=>localStorage.setItem(k,x))',original)
            def auth(uid,token=None):
                p.goto(origin+'/__setup')
                control.evaluate("""v=>{if(!v)localStorage.removeItem('teacher-session');else localStorage.setItem('teacher-session',JSON.stringify(v));}""",
                  {'user':{'id':uid},'access_token':token or 'fixture-'+uid,'expires_at':int(time.time())+1800} if uid else None)
            def page(path,mode):
                p.goto(origin+path,wait_until='domcontentloaded');p.wait_for_function('mode=>window.ULPrivate?.mode===mode',arg=mode)
            def old_intact():
                got=control.evaluate("keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)]))",list(original))
                assert got==original
            page('/lesson/?lang=ru#memory','temporary')
            expect(p.locator('#note')).to_have_value('');expect(p.locator('#topic')).to_have_value('')
            expect(p.locator('#privacyMode')).to_contain_text('Работа хранится, пока открыта эта вкладка');old_intact()
            auth('A');page('/lesson/?lang=ru#memory','verified')
            for field,val in [('grade','8'),('subject','Информатика'),('topic','A-LESSON'),('note','A-NOTE')]:p.locator('#'+field).fill(val)
            p.locator('#quick').click();expect(p.locator('#history')).to_contain_text('A-LESSON')
            frozen=p.evaluate("ULPrivate.local.getItem('ul_planner')");assert 'A-LESSON' in frozen
            p.evaluate("window.__quota='ul_planner'");p.locator('#topic').fill('FAIL-MUST-NOT-COMMIT');p.locator('#quick').click()
            assert p.evaluate("ULPrivate.local.getItem('ul_planner')")==frozen
            p.evaluate("window.__quota=null")
            for field,val in [('grade','7А'),('subject','Математика'),('topic','Один урок'),('note','NOTE-MATH')]:p.locator('#'+field).fill(val)
            p.locator('#subject').fill('Физика');expect(p.locator('#note')).to_have_value('')
            p.locator('#note').fill('NOTE-PHYSICS');p.locator('#subject').fill('Математика');expect(p.locator('#note')).to_have_value('NOTE-MATH')
            p.locator('#topic').fill('Другой урок');expect(p.locator('#note')).to_have_value('')
            p.locator('#topic').fill('Один урок');expect(p.locator('#note')).to_have_value('NOTE-MATH')
            p.evaluate("window.__quota='ul_notes_v2'");p.locator('#note').fill('TEMP-NOTE-NOT-SAVED');p.locator('#subject').fill('Физика');expect(p.locator('#note')).to_have_value('NOTE-PHYSICS')
            p.locator('#subject').fill('Математика');expect(p.locator('#note')).to_have_value('TEMP-NOTE-NOT-SAVED')
            p.evaluate("window.__quota=null")
            p.reload(wait_until='domcontentloaded');p.wait_for_function("window.ULPrivate?.mode==='verified'");expect(p.locator('#note')).to_have_value('NOTE-MATH')
            page('/sor-builder/?lang=ru','verified');p.locator('#sbExample').click();p.locator('#sbSection').fill('A-SOR-KEEP')
            p.wait_for_function("ULPrivate.local.getItem('ul_sor_workspace')?.includes('A-SOR-KEEP')")
            packet=p.evaluate("ULPrivate.local.getItem('ul_sor_workspace')")
            p.evaluate("window.__quota='ul_sor_workspace'");p.locator('#sbSection').fill('A-SOR-UNSAVED')
            expect(p.locator('#sbSaved')).to_contain_text('Не сохранилось')
            assert p.evaluate("ULPrivate.local.getItem('ul_sor_workspace')")==packet
            page('/sor-builder/?lang=ru','verified');expect(p.locator('#sbSection')).to_have_value('A-SOR-KEEP')
            saved_id=json.loads(frozen)[0]['id']
            auth('B');page('/lesson/?lang=kk#resume='+saved_id,'verified');expect(p.locator('#topic')).not_to_have_value('A-LESSON')
            assert 'A-NOTE' not in p.locator('body').inner_text() and 'OLD-HIDDEN' not in p.locator('body').inner_text()
            page('/sor-builder/?lang=kk','verified');expect(p.locator('#sbSection')).to_have_value('')
            auth('A','fixture-not-authorized');page('/lesson/?lang=ru#memory','temporary')
            assert not p.evaluate("ULPrivate.local.getItem('ul_planner')");expect(p.locator('#note')).to_have_value('')
            auth('A');page('/lesson/?lang=ru#memory','verified');expect(p.locator('#history')).to_contain_text('A-LESSON')
            page('/sor-builder/?lang=ru','verified');expect(p.locator('#sbSection')).to_have_value('A-SOR-KEEP');old_intact()
            # Native storage denied: no "saved" state, no native/unscoped fallback, page usable.
            denied=browser.new_context(service_workers='block')
            denied.route('**/*',intercept)
            denied.add_init_script("""for(const k of ['localStorage','sessionStorage'])Object.defineProperty(window,k,{get(){throw new DOMException('Fixture','SecurityError')}});""")
            q=denied.new_page();q.goto(origin+'/lesson/?lang=ru#memory');expect(q.locator('#note')).to_be_visible()
            expect(q.locator('#privacyMode')).to_contain_text('Хранилище недоступно');q.locator('#note').fill('DENIED-LOCAL')
            assert q.evaluate("""()=>{try{ULPrivate.local.setItem('test','x');return false;}catch{return ULPrivate.local.getItem('test')===null;}}""")
            denied.close();old_intact();c.close();browser.close()
            print('PASS: exact legacy bytes; lesson, note, SOR/selection; quota rollback and reload; direct resume; unverified same ID closed; verified B/A; native storage denied (RU/KK).')
    finally:server.shutdown()
if __name__=='__main__':run()
