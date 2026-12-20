"""R04: a prepared /my/ shell opens after a cold offline restart; the private archive does not.
Loopback + intercepted synthetic owner and file only; never use a real provider or account.
CHROME=/path/to/chromium python tests/file-cold-start-browser.py
"""
import base64, hashlib, json, os, re, socket, tempfile
from contextlib import contextmanager
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread
from time import monotonic, time
from urllib.parse import urlsplit
from playwright.sync_api import Error, expect, sync_playwright

ROOT=Path(os.getenv('ROOT',Path(__file__).resolve().parents[1]))
MARKER=('A07 · Контрольная копия\nСабаққа арналған мәтін: ә, ғ, қ, ң, ө, ұ, ү, һ, і.\n').encode()+b'final line\r\n'
LABEL='A07-копия.txt'
D1=hashlib.sha256(MARKER).hexdigest()
VERSION=re.search(r'^const VERSION = "([^"]+)"',(ROOT/'sw.js').read_text(),re.M).group(1)
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
    def copyfile(self,src,dst):
        try:super().copyfile(src,dst)
        except (BrokenPipeError,ConnectionResetError): pass
class Server(ThreadingHTTPServer):
    daemon_threads=True
    def handle_error(self,*_):pass
def open_ctx(w,pf,lang,width,off):
    return w.chromium.launch_persistent_context(str(pf),executable_path=os.getenv('CHROME') or which('chromium'),
            offline=off,viewport={'width':width,'height':850},has_touch=width<700,accept_downloads=True,
            args=['--no-sandbox','--no-proxy-server','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
def wait_prepared(p):
    deadline=monotonic()+90
    while monotonic()<deadline:
        status=p.evaluate("""async v=>{
        if(!navigator.serviceWorker.controller)return null;
        const m=await (await caches.open('ul-meta')).match('/__ul-offline-status');if(!m)return null;
        const s=await m.json();if(s.version!==v||s.busy)return null;
        const pg=await caches.open('ul-pages');if(!await pg.match('/my'))return null;
        return {version:s.version, remoteUnavailable:s.failed.filter(x=>/^https?:/.test(x)).length,localUnavailable:s.failed.filter(x=>!/^https?:/.test(x)).length,persisted:await navigator.storage.persisted(),controller:new URL(navigator.serviceWorker.controller.scriptURL).pathname}
        }""",VERSION)
        if status and p.locator('#tfReady.tf-ready').is_visible():
            assert status['localUnavailable']==0,status
            return status
        p.wait_for_timeout(120)
    raise AssertionError('Viewer and matching service worker did not become ready')
# Keep the shared warmup/browser helpers above usable by the other browser suites.
OWNER='r04-owner-A'
TOKEN='test-only-R04-A'
PROVIDER='jsxloooowamqgmclhjos.supabase.co'
KEY='00000000-0000-4000-8000-000000000004_'+base64.urlsafe_b64encode(LABEL.encode()).decode().rstrip('=')
FILE_ID='r04-fixture-id'
REMOTE_DATE='2026-01-01T00:00:00Z'

@contextmanager
def serve(port=0):
    server=Server(('127.0.0.1',port),partial(Quiet,directory=str(ROOT)))
    thread=Thread(target=server.serve_forever,daemon=True)
    thread.start()
    try:
        yield server.server_port
    finally:
        server.shutdown(); server.server_close(); thread.join()

def fixture_provider(context,origin,*,allow_bytes):
    """Mock only this product's provider. Every other external hostname fails DNS."""
    calls=dict(auth=0,list=0,bytes=0)
    def route(r):
        req=r.request
        path=urlsplit(req.url).path
        headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET,POST,OPTIONS',
                 'Access-Control-Allow-Headers':req.headers.get('access-control-request-headers','authorization,apikey,content-type,x-client-info')}
        if req.method=='OPTIONS':return r.fulfill(status=204,headers=headers)
        if req.headers.get('authorization')!='Bearer '+TOKEN:
            return r.fulfill(status=401,json={},headers=headers)
        if req.method=='GET' and path=='/auth/v1/user':
            calls['auth']+=1
            return r.fulfill(headers=headers,json={'id':OWNER})
        if req.method=='POST' and path=='/storage/v1/object/list/teacher-files' and req.post_data_json['prefix']==OWNER:
            calls['list']+=1
            return r.fulfill(headers=headers,json=[dict(id=FILE_ID,name=KEY,metadata={'size':len(MARKER)},created_at=REMOTE_DATE)])
        if req.method=='GET' and path=='/rest/v1/lesson_labels':
            return r.fulfill(headers=headers,json=[])
        if req.method=='GET' and path=='/storage/v1/object/teacher-files/'+OWNER+'/'+KEY:
            calls['bytes']+=1
            if allow_bytes:return r.fulfill(headers=headers,content_type='text/plain',body=MARKER)
            return r.fulfill(status=503,json={},headers=headers)
        return r.fulfill(status=404,json={},headers=headers)
    context.route('https://'+PROVIDER+'/**',route)
    return calls

def require_closed(p):
    expect(p.locator('#tfLogin')).to_have_count(1)
    if p.evaluate('navigator.onLine'):
        expect(p.locator('#tfLogin')).to_be_visible()
    else:
        expect(p.locator('#matOfflineNote')).to_be_visible()
        expect(p.locator('#tfLogin')).to_be_hidden()
    assert p.evaluate("window.ULPrivate.mode==='temporary' && window.ULPrivate.verifiedId===null")
    expect(p.locator('#tfList')).to_be_empty()
    expect(p.locator('#tfList .tf-open,#tfDialog[open],#tfDownload[href],#tfDownload[download]')).to_have_count(0)
    assert LABEL not in p.locator('body').inner_text()
    # Same write that failed in the obsolete setup, now a negative regression
    # assertion. Neither operation may reach the object store or change any row.
    for mode in ('readonly','readwrite'):
        result=p.evaluate("""async mode=>{
          const {stored}=await import('/assets/js/files-store.js?v=1');let entered=false;
          try{await stored(mode,s=>{entered=true;return mode==='readonly'?s.getAll():s.put({path:'r04-denied'});});return [entered,null];}
          catch(e){return [entered,e.message];}
        }""",mode)
        assert result==[False,'Verified owner required'],(mode,result)

def verified_file(p,width):
    expect(p.locator('#tfList .tf-open')).to_have_count(1)
    expect(p.locator('#tfList .tf-open')).to_contain_text(LABEL)
    # Refresh is disabled until the UI has completed its own listing/save transaction.
    expect(p.locator('#tfActions button').first).to_be_enabled()
    assert p.evaluate('window.ULPrivate.verifiedId')==OWNER
    row=p.evaluate("""async ()=>{
      const {stored}=await import('/assets/js/files-store.js?v=1');
      const rows=await stored('readonly',s=>s.getAll());
      if(rows.length!==1)return null;
      const {id,path,name,size,date,sha256,blob}=rows[0];
      return {id,path,name,size,date,sha256,bytes:btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer())))};
    }""")
    assert row==dict(id=FILE_ID,path=OWNER+'/'+KEY,name=LABEL,size=len(MARKER),date=int(datetime.fromisoformat(REMOTE_DATE.replace('Z','+00:00')).timestamp()*1000),
                     sha256=D1,bytes=base64.b64encode(MARKER).decode()),row
    op=p.locator('#tfList .tf-open')
    if width<700:op.tap()
    else:op.press('Enter')
    expect(p.locator('#tfBody pre')).to_contain_text('Сабаққа арналған мәтін')
    with p.expect_download() as event:p.locator('#tfDownload').click()
    dl=event.value
    assert dl.suggested_filename==LABEL and dl.path().read_bytes()==MARKER
    return row

def run(lang,width):
    with tempfile.TemporaryDirectory() as tmp,sync_playwright() as w:
        profile=Path(tmp)/'known'; virgin=Path(tmp)/'never-prepared'
        with serve() as port:
            origin=f'http://127.0.0.1:{port}'; url=origin+'/my/?lang='+lang
            c=open_ctx(w,profile,lang,width,False)
            try:
                warm_calls=fixture_provider(c,origin,allow_bytes=True)
                p=c.pages[0];p.goto(url,wait_until='domcontentloaded')
                require_closed(p);warm=wait_prepared(p)
                # Simulate a remembered sign-in, not a verified flag or DB row. The production
                # app must still obtain fresh /user proof and save the downloaded fixture itself.
                session={'user':{'id':OWNER},'access_token':TOKEN,'expires_at':int(time())+3600}
                p.evaluate("s=>localStorage.setItem('teacher-session',JSON.stringify(s))",session)
                p.goto(url+'&stage=prepare',wait_until='domcontentloaded')
                before=verified_file(p,width)
                assert warm_calls['auth'] and warm_calls['list'] and warm_calls['bytes']==1,warm_calls
                version=c.browser.version
            finally:c.close()
        # New process, no HTTP listener, protocol offline too. This response must be
        # the service worker's actual saved shell, not HTTP cache or a synthetic route.
        with socket.socket() as probe:
            assert probe.connect_ex(('127.0.0.1',port))!=0,'origin still reachable'
        c=open_ctx(w,profile,lang,width,True)
        try:
            p=c.pages[0]
            # Record any private row or viewer action inserted during initial paint,
            # even if the UI removes it before the final-state assertions.
            p.add_init_script('''window.r04Exposure=false;{
              const sel='#tfList .tf-open,#tfDialog[open],#tfDownload[href],#tfDownload[download]';
              new MutationObserver(ms=>{
                for(const m of ms){
                  if(m.type==='attributes' && m.target.matches(sel))window.r04Exposure=true;
                  for(const n of m.addedNodes)if(n.nodeType===1 && (n.matches(sel)||n.querySelector(sel)))window.r04Exposure=true;
                }
              }).observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['open','href','download']});
            }''')
            resp=p.goto(url+'&cold=file',wait_until='domcontentloaded')
            assert resp and resp.from_service_worker and resp.headers.get('server-timing')=='ul-saved'
            expect(p.locator('#tfReady')).to_have_class(re.compile(r'\btf-ready\b'),timeout=12000)
            assert p.evaluate("!navigator.onLine && new URL(navigator.serviceWorker.controller.scriptURL).pathname==='/sw.js'")
            assert p.evaluate("JSON.parse(localStorage.getItem('teacher-session')).user.id")==OWNER
            require_closed(p)
            assert not p.evaluate('window.r04Exposure'), 'private viewer appeared during offline startup'
            expect(p.locator('html')).to_have_attribute('lang',re.compile('^'+lang+'(-|$)'))
        finally:c.close()
        c=open_ctx(w,virgin,lang,width,True)
        try:
            p=c.pages[0]
            try:
                r=p.goto(url+'&cold=virgin',wait_until='domcontentloaded',timeout=8000)
                assert not r or not r.ok,('virgin offline profile received application',r.status)
            except Error as e:
                assert any(x in str(e) for x in ('ERR_INTERNET_DISCONNECTED','ERR_CONNECTION_REFUSED','net::ERR_FAILED')),str(e)
            p.wait_for_function("document.readyState==='complete' && location.href!=='about:blank'",timeout=8000)
            assert not p.locator('#tfReady,#tfDownload,#tfList .tf-open,#tfLogin').count()
            assert p.evaluate('!navigator.serviceWorker?.controller')
        finally:c.close()
        with serve(port):
            c=open_ctx(w,profile,lang,width,False)
            try:
                # A fresh proof for the same owner unlocks the original on-disk file.
                # Unavailable remote bytes ensure deletion and silent redownload cannot pass.
                back_calls=fixture_provider(c,origin,allow_bytes=False)
                p=c.pages[0];p.goto(url+'&stage=return',wait_until='domcontentloaded')
                assert verified_file(p,width)==before
                assert back_calls['auth'] and back_calls['list'] and back_calls['bytes']==0,back_calls
            finally:c.close()
        print('PASS R04 private',json.dumps(dict(lang=lang,width=width,browser=version,**warm,
              bytes=len(MARKER),sha256=D1,warm=warm_calls,offline='saved shell; list/open/download closed',
              virgin='no shell/controller',reverified=back_calls),ensure_ascii=False),flush=True)

if __name__=='__main__':
    for lang in os.getenv('TEST_LANGS','ru,kk').split(','):
        for width in map(int,os.getenv('TEST_WIDTHS','390,1280').split(',')):
            run(lang,width)
