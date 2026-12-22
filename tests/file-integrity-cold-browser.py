"""R04/A08: authorized local integrity states while verified; a cold offline
restart must not reopen that private list. Synthetic loopback fixtures only.
CHROME=/path/to/chromium python3 tests/file-integrity-cold-browser.py
"""
import base64,hashlib,json,os,re,socket,tempfile,sys,time
from urllib.parse import unquote,urlsplit
from pathlib import Path
from functools import partial
from runpy import run_path
from threading import Thread
from http.server import ThreadingHTTPServer
from playwright.sync_api import expect,sync_playwright
H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')))
MISSING='A08-Missing.pdf';CORRUPT='A08-Damaged.pptx';OLD='A08-Old.txt'
GOOD=b'fixture-text-one';BAD=b'fixture-text-two';LEGACY='A08: бұрынғы көшірме\r\nTest line.'.encode()
assert len(GOOD)==len(BAD) and GOOD!=BAD
HASH=hashlib.sha256(GOOD).hexdigest()
UID='fixture-r04-a08'; PROVIDER='jsxloooowamqgmclhjos.supabase.co'
KEY='lessons:'+UID
def run(w,lang,width):
    with tempfile.TemporaryDirectory() as profile:
        srv=ThreadingHTTPServer(('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])))
        t=Thread(target=srv.serve_forever,daemon=True);t.start();origin=f'http://127.0.0.1:{srv.server_port}'
        try:
            c=H['open_ctx'](w,profile,lang,width,False)
            try:
                p=c.pages[0];q=p.locator;p.set_default_timeout(12000)
                shares={'path':None,'bad_get':0}
                def route(r):
                    u=urlsplit(r.request.url)
                    if u.netloc==urlsplit(origin).netloc:return r.continue_()
                    if u.hostname!=PROVIDER:return r.abort()
                    h={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET,POST,OPTIONS',
                       'Access-Control-Allow-Headers':r.request.headers.get('access-control-request-headers','authorization,apikey,content-type,x-client-info')}
                    if r.request.method=='OPTIONS':return r.fulfill(status=204,headers=h)
                    if r.request.headers.get('authorization')!='Bearer fixture-r04-a08':
                        return r.fulfill(status=401,json={},headers=h)
                    if u.path=='/auth/v1/user':return r.fulfill(json={'id':UID},headers=h)
                    if u.path=='/storage/v1/object/list/teacher-files':return r.fulfill(status=503,json={},headers=h)
                    if shares['path'] and unquote(u.path).endswith('/teacher-files/'+shares['path']):
                        shares['bad_get']+=1
                        return r.fulfill(body=BAD,content_type='application/octet-stream',headers=h)
                    return r.fulfill(status=404,json={},headers=h)
                c.route('**/*',route)
                p.goto(origin+'/robots.txt')
                p.evaluate("s=>localStorage.setItem('teacher-session',JSON.stringify(s))",
                           {'user':{'id':UID},'access_token':'fixture-r04-a08','expires_at':int(time.time())+3600})
                p.goto(origin+'/my/?lang='+lang+'&case=seed#files',wait_until='domcontentloaded')
                p.wait_for_function('id=>ULPrivate?.verifiedId===id && ULPrivate.mode==="verified"',arg=UID)
                expect(q('#tfActions button.tf-main')).to_be_enabled()
                H['wait_prepared'](p)
                names=[MISSING,CORRUPT,OLD];legacy64=base64.b64encode(LEGACY).decode()
                shares['path']=p.evaluate("""async({names,sha,bad,old,uid,key})=>{
                  const {filePath,stored}=await import('/assets/js/files-store.js?v=1');
                  const oldBlob=new Blob([Uint8Array.from(atob(old),c=>c.charCodeAt(0))]),badBlob=new Blob([bad]);
                  const rows=names.map((name,i)=>({id:'a08-item-'+i,path:filePath(uid,name),date:1730000000000+i,name,
                    size:[9,badBlob.size,oldBlob.size][i]}));
                  const index=rows.map((r,i)=>i===1?{...r,sha256:sha}:r);
                  ULPrivate.local.setItem(key,JSON.stringify({index}));
                  await stored('readwrite',s=>s.put({...rows[1],blob:badBlob}));
                  await stored('readwrite',s=>s.put({...rows[2],blob:oldBlob}));
                  return rows[1].path;
                }""",{'names':names,'sha':HASH,'bad':BAD.decode(),'old':legacy64,'uid':UID,'key':KEY})
                p.goto(origin+'/my/?lang='+lang+'&case=authorized#files',wait_until='domcontentloaded')
                expect(q('#tfActions button.tf-main')).to_be_enabled()
                expect(q('#tfReady')).to_have_class(re.compile(r'\btf-ready\b'));expect(q('#tfList .tf-open')).to_have_count(3)
                hit=lambda el:el.tap() if width<700 else el.press('Enter')
                before=p.evaluate('k=>ULPrivate.local.getItem(k)',KEY)
                hit(q('.lf-row .fa-check-circle >> ..'))
                rows=q('.lf-checklist li');expect(rows).to_have_count(3)
                ru=lang=='ru'
                for n,state,copy,fmt in [(MISSING,'missing','Нет локальной' if ru else 'жергілікті көшірме жоқ','поддерживается' if ru else 'көрсетуге'),
                  (CORRUPT,'corrupt','SHA-256 не совпадает' if ru else 'SHA-256 сәйкес емес','слайды' if ru else 'слайдтар'),
                  (OLD,'legacy','содержимое не сверено' if ru else 'мазмұны салыстырылмады','до 1 МБ' if ru else '1 МБ')]:
                    row=rows.filter(has=q('b',has_text=n));expect(row).to_have_attribute('data-copy-state',state)
                    expect(row.locator('.lf-copy-state')).to_contain_text(copy)
                    expect(row.locator('.lf-format-hint')).to_contain_text(re.compile(re.escape(fmt),re.IGNORECASE))
                    if state=='corrupt':expect(row.locator('.lf-format-hint')).to_contain_text('оригинал' if ru else 'түпнұсқа')
                    if state!='legacy':expect(row.locator('.lf-next')).to_be_visible()
                expect(q('.lf-result strong')).to_contain_text('1 / 3')
                expect(q('.mat-copies strong')).to_contain_text('1 / 3')
                main_bad=q('#tfList .tf-open').filter(has_text=CORRUPT)
                expect(main_bad).to_contain_text('повреждена' if ru else 'бүлінген');expect(main_bad.locator('.tf-ready')).to_have_count(0)
                # The ordinary file list, not just the checklist, must not offer these damaged bytes for download.
                hit(q('#tfList .tf-open').filter(has_text=CORRUPT))
                expect(q('#tfBody')).to_contain_text('Целостность' if ru else 'тұтастығы')
                expect(q('#tfDownload')).to_be_hidden();assert shares['bad_get']==1;hit(q('#tfClose'))
                hit(rows.filter(has=q('b',has_text=OLD)).locator('button'))
                expect(q('#tfBody pre')).to_contain_text('бұрынғы көшірме')
                with p.expect_download() as ev:hit(q('#tfDownload'))
                assert ev.value.path().read_bytes()==LEGACY and ev.value.suggested_filename==OLD
                state=p.evaluate("""async()=>{const {stored}=await import('/assets/js/files-store.js?v=1');
                  return await Promise.all((await stored('readonly',s=>s.getAll())).map(async r=>({
                    name:r.name,hasDigest:Object.hasOwn(r,'sha256'),bytes:btoa(String.fromCharCode(...new Uint8Array(await r.blob.arrayBuffer())))
                  })));}""")
                assert {x['name']:base64.b64decode(x['bytes']) for x in state}=={CORRUPT:BAD,OLD:LEGACY}
                assert not any(x['hasDigest'] for x in state)
                # Opening the legacy file can record 'last opened'; the index/reference itself must not be changed.
                assert json.loads(p.evaluate('k=>ULPrivate.local.getItem(k)',KEY))['index']==json.loads(before)['index']
                print('PASS R04 integrity',lang,width,'verified A: missing / same-length damaged / pre-digest copy distinguished, damaged blocked, old original exact, scoped records unchanged',flush=True)
            finally:c.close()
        finally:srv.shutdown();srv.server_close();t.join()
        with socket.socket() as probe:assert probe.connect_ex(('127.0.0.1',srv.server_port))!=0
        c=H['open_ctx'](w,profile,lang,width,True)
        try:
            p=c.pages[0];q=p.locator;p.set_default_timeout(12000)
            r=p.goto(origin+'/my/?lang='+lang+'&case=r04-integrity-cold#files',wait_until='domcontentloaded')
            assert r.from_service_worker and r.headers.get('server-timing')=='ul-saved' and not p.evaluate('navigator.onLine')
            expect(q('#tfReady')).to_have_class(re.compile(r'\btf-ready\b'))
            expect(q('#matOfflineNote')).to_be_visible();expect(q('#tfLogin')).to_be_hidden()
            expect(q('#tfList .tf-open')).to_have_count(0)
            expect(q('#tfDownload')).to_be_hidden()
            for name in (MISSING,CORRUPT,OLD):assert name not in q('body').inner_text()
            assert p.evaluate('(k)=>ULPrivate.verifiedId===null && ULPrivate.local.getItem(k)===null',KEY)
            # Remove one viewing module in this disposable profile only, not a private record.
            assert p.evaluate("caches.open('ul-files').then(c=>c.delete('/lesson/projector.js?v=1'))")
            p.reload(wait_until='domcontentloaded')
            expect(q('#tfReady')).to_contain_text('оставьте страницу' if lang=='ru' else 'бетті интернетпен')
            expect(q('#matOfflineNote')).to_be_visible();expect(q('#tfLogin')).to_be_hidden();expect(q('#tfList .tf-open')).to_have_count(0)
            print('PASS R04 integrity cold',lang,width,'stopped origin: app shell opens, private list and original remain closed; incomplete cache loses readiness',flush=True)
        finally:c.close()
def main():
    fail=0
    with sync_playwright() as w:
        for lang in ('ru','kk'):
            for width in map(int,os.environ.get('TEST_WIDTHS','390,1280').split(',')):
                try:run(w,lang,width)
                except Exception as e:fail+=1;print('FAIL A08',lang,width,str(e).split('Aria snapshot:')[0][:1600],flush=True)
    return bool(fail)
if __name__=='__main__':sys.exit(main())
