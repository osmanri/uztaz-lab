"""D09: synthetic responses only; compare actual warm and closed-origin browser recovery."""
import json,os,socket,tempfile
from functools import partial
from pathlib import Path
from threading import Thread
from runpy import run_path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect

H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')))
T=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
SOURCE='D09 · Алгоритмді үш қадаммен түсіндіріңіз.'
NOTE='D09 · Тапсырманы жұппен орындау.'
ASK='D09 · Другой короткий пример.'
ANSWER='D09 synthetic material'
QUERY='  QzxД09  '
class Fixture(H['Quiet']):
    def do_POST(self):
        body=json.loads(self.rfile.read(int(self.headers.get('Content-Length',0))) or b'{}')
        if self.path=='/api/verify':status,data=200,{'valid':False}
        elif self.path=='/api/ai':
            self.server.posts.append(body);status=self.server.reply
            data={'status':'success','text':ANSWER,'pro':True} if status==200 else {'status':'error'}
        else:status,data=404,{}
        raw=json.dumps(data).encode();self.send_response(status);self.send_header('Content-Type','application/json')
        self.send_header('Content-Length',str(len(raw)));self.end_headers();self.wfile.write(raw)

def verify(c,o,s,lang,w,cold):
    ru=lang=='ru';p=c.pages[0];p.set_default_timeout(9000);q=p.locator
    r=p.goto(o+'/ai/?lang='+lang+'&phase='+('cold' if cold else 'warm'),wait_until='domcontentloaded')
    if cold:assert r.from_service_worker and r.headers.get('server-timing')=='ul-saved'
    else:T['wait_for_cache'](p,['/ai/','/for-teachers/app/','/my/'])
    q('#aiTask').select_option('adapt');q('#aiSource').fill(SOURCE)
    q('[name=subject]').fill('Informatics');q('#aiNotes').fill(NOTE)
    def original():
        expect(q('#aiSource')).to_have_value(SOURCE);expect(q('#aiNotes')).to_have_value(NOTE)
        expect(q('[name=subject]')).to_have_value('Informatics')
    def catalog():
        with c.expect_page() as pop:q('#aiLocal').click()
        page=pop.value;b=page.locator('#catalogSearchInput');expect(b).to_be_visible()
        b.fill(QUERY);button=page.locator('#catalogEmptyResetBtn')
        expect(button).to_have_text('Изменить запрос' if ru else 'Сұрауды өзгерту')
        button.click();expect(b).to_be_focused();expect(b).to_have_value(QUERY)
        b.fill('');expect(page.locator('.catalog-card:visible').first).to_be_visible()
        page.close();p.bring_to_front();original()
    if cold:
        requests=[];p.on('request',lambda r:requests.append(r.method) if r.url.endswith('/api/ai') else None)
        q('#aiGo').click();expect(q('#aiDiagnosis')).to_contain_text('Нет сети' if ru else 'Интернет жоқ')
        q('#aiForm').evaluate('f=>{f.requestSubmit();f.requestSubmit()}')
        expect(q('#aiGo')).to_be_disabled();assert not requests
        catalog();print('PASS D09 cold',lang,w,'offline/no requests + prepared catalog/edit + original',flush=True);return
    q('#aiLegacy summary').click()
    s.reply=403;q('#aiCode').fill('fixture-only');q('#aiGo').press('Enter')
    expect(q('#aiDiagnosis')).to_contain_text('Код доступа' if ru else 'Кіру коды');expect(q('#aiGo')).to_be_disabled()
    q('#aiCorrect').click();expect(q('#aiCode')).to_be_focused();original()
    q('#aiForm').evaluate('f=>f.requestSubmit()');assert len(s.posts)==1
    q('#aiCode').fill('');expect(q('#aiGo')).to_be_enabled()
    s.reply=200;q('#aiGo').click();expect(q('#aiOut')).to_contain_text(ANSWER);assert len(s.posts)==2
    p.clock.install();q('#aiReviseText').fill(ASK);s.reply=429;q('#aiReviseGo').click()
    expect(q('#aiDiagnosis')).to_contain_text('Сервис занят' if ru else 'Сервис бос емес')
    expect(q('#aiOut')).to_contain_text(ANSWER);expect(q('#aiReviseText')).to_have_value(ASK)
    expect(q('#aiReviseGo')).to_be_disabled();expect(q('#aiGo')).to_be_disabled()
    q('#aiForm').evaluate('f=>{f.requestSubmit();f.requestSubmit()}')
    assert len(s.posts)==3 and s.posts[-1]['source']==SOURCE and s.posts[-1]['revise']==ASK
    catalog();expect(q('#aiReviseText')).to_have_value(ASK)
    p.clock.fast_forward(61000);expect(q('#aiGo')).to_be_enabled();assert len(s.posts)==3
    s.reply=200;q('#aiReviseGo').click();expect(q('#aiReviseText')).to_have_value('')
    assert len(s.posts)==4 and s.posts[-1]==s.posts[-2]
    print('PASS D09 warm',lang,w,'denied/change code, busy/no repeat, prior answer + revision, catalog/edit',flush=True)

def empty(w,o,lang,width):
    # Use the normal sign-in form against a synthetic in-process provider. No remote traffic.
    login,password,token='demo_d09','local-fixture-d09','d09-fixture-token'
    user={'id':'d09-owner','email':login+'@users.ustaz.invalid'}
    calls=[]
    with tempfile.TemporaryDirectory() as tmp:
        c=w.chromium.launch_persistent_context(tmp,executable_path=os.environ.get('CHROME') or 'chromium',service_workers='block',
            viewport={'width':width,'height':850},args=['--no-sandbox','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
        try:
            def route(r):
                u=urlsplit(r.request.url)
                if u.netloc==urlsplit(o).netloc:
                    if r.request.method=='GET' and not u.path.startswith('/api/'):return r.continue_()
                if u.scheme=='https' and u.netloc==H['PROVIDER']:
                    headers={'access-control-allow-origin':o,'access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':r.request.headers.get('access-control-request-headers','*')}
                    if r.request.method=='OPTIONS':return r.fulfill(status=204,headers=headers)
                    req=r.request
                    if req.method=='POST' and u.path=='/auth/v1/token':
                        body=req.post_data_json
                        if body.get('email')==user['email'] and body.get('password')==password:
                            calls.append('sign-in')
                            return r.fulfill(headers=headers,json={'access_token':token,'refresh_token':'d09-refresh',
                                'token_type':'bearer','expires_in':3600,'user':user})
                    if req.headers.get('authorization')!='Bearer '+token:return r.fulfill(status=401,headers=headers,json={})
                    if req.method=='GET' and u.path=='/auth/v1/user':
                        calls.append('verify');return r.fulfill(headers=headers,json=user)
                    if req.method=='POST' and u.path=='/storage/v1/object/list/teacher-files' and req.post_data_json.get('prefix')==user['id']:
                        calls.append('list');return r.fulfill(headers=headers,json=[])
                    if req.method=='GET' and u.path=='/rest/v1/lesson_labels':return r.fulfill(headers=headers,json=[])
                return r.abort()
            c.route('**/*',route);p=c.pages[0];p.goto(o+'/my/?lang='+lang+'#files',wait_until='domcontentloaded')
            p.locator('#tfLogin').fill(login);p.locator('#tfPass').fill(password)
            p.locator('#tfForm button[type=submit]').click();expect(p.locator('#tfUser')).to_have_text(login)
            expect(p.locator('#tfStatus')).to_contain_text('Пока пусто' if lang=='ru' else 'Әзірше бос')
            assert calls.index('sign-in') < calls.index('verify') < calls.index('list'),calls
            with p.expect_file_chooser():p.locator('#tfActions button').first.click()
            assert not p.locator('#tfList .tf-open').count();print('PASS D09 empty',lang,width,'synthetic zero rows; actual local file chooser',flush=True)
        finally:c.close()

def run(w,lang,width):
    with tempfile.TemporaryDirectory() as pf:
        srv=H['Server'](('127.0.0.1',0),partial(Fixture,directory=str(H['ROOT'])));srv.posts=[]
        th=Thread(target=srv.serve_forever,daemon=True);th.start();o=f'http://127.0.0.1:{srv.server_port}'
        try:
            empty(w,o,lang,width)
            c=H['open_ctx'](w,pf,lang,width,False)
            try:verify(c,o,srv,lang,width,False)
            finally:c.close()
        finally:srv.shutdown();srv.server_close();th.join()
        with socket.socket() as sock:assert sock.connect_ex(('127.0.0.1',srv.server_port))!=0
        c=H['open_ctx'](w,pf,lang,width,True)
        try:verify(c,o,srv,lang,width,True)
        finally:c.close()

if __name__=='__main__':
    with sync_playwright() as w:
        for lang in ('ru','kk'):
            for width in map(int,os.environ.get('TEST_WIDTHS','390,1280').split(',')):run(w,lang,width)
