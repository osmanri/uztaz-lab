"""A07: start the actual /my/ UI from a stopped local origin after closing Chromium.
Only a known temporary personal-device fixture, no real account or network service.
CHROME=/path/to/chromium python tests/file-cold-start-browser.py
"""
import base64, hashlib, json, os, re, socket, tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread
from time import monotonic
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
def run(lang,width):
    with tempfile.TemporaryDirectory() as tmp,sync_playwright() as w:
        profile=Path(tmp)/'known'; virgin=Path(tmp)/'never-prepared'
        server=Server(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)));port=server.server_port;origin=f'http://127.0.0.1:{port}'
        th=Thread(target=server.serve_forever,daemon=True);th.start()
        try:
            c=open_ctx(w,profile,lang,width,False);p=c.pages[0]
            try:
                p.goto(origin+'/my/?lang='+lang,wait_until='domcontentloaded');p.wait_for_selector('#tfLogin')
                warm=wait_prepared(p)
                assert p.locator('#tfList .tf-open').count()==0
                # Fixture for an already acquired copy: the production transaction stores the
                # whole synthetic Blob. This is not a test of remote authentication/upload.
                p.evaluate("""async ([name,b64])=>{
                const {stored,filePath}=await import('/assets/js/files-store.js?v=1');
                const user='a07-personal-fixture',blob=new Blob([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],{type:'text/plain'});
                await stored('readwrite',s=>s.put({id:'a07-immutable-file',path:filePath(user,name),name,date:Date.now(),size:blob.size,blob}));
                localStorage.setItem('teacher-session',JSON.stringify({user:{id:user}}));
                }""",[LABEL,base64.b64encode(MARKER).decode()])
                assert not p.evaluate("sessionStorage.getItem('teacher-session')")
                version=c.browser.version
            finally:c.close()
        finally:server.shutdown();server.server_close();th.join()
        # Physical failure, independent of navigator.onLine / protocol emulation:
        with socket.socket() as probe:
            assert probe.connect_ex(('127.0.0.1',port))!=0,'origin still reachable'
        c=open_ctx(w,profile,lang,width,True)
        try:
            p=c.pages[0];resp=p.goto(origin+'/my/?lang='+lang+'&cold=file',wait_until='domcontentloaded')
            assert resp and resp.from_service_worker and resp.headers.get('server-timing')=='ul-saved'
            expect(p.locator('#tfReady')).to_have_class(re.compile(r'\btf-ready\b'),timeout=12000)
            assert p.evaluate("!navigator.onLine && new URL(navigator.serviceWorker.controller.scriptURL).pathname==='/sw.js'")
            expect(p.locator('#tfList .tf-open')).to_have_count(1)
            op=p.locator('#tfList .tf-open');expect(op).to_contain_text(LABEL);op.tap() if width<700 else op.press('Enter')
            expect(p.locator('#tfBody pre')).to_contain_text('Сабаққа арналған мәтін')
            with p.expect_download() as ev: p.locator('#tfDownload').click()
            data=ev.value.path().read_bytes();assert data==MARKER and hashlib.sha256(data).hexdigest()==D1 and ev.value.suggested_filename==LABEL
            report=dict(lang=lang,width=width,browser=version,**warm,storage='localStorage toy identity + IndexedDB file; persistent Chromium directory',bytes=len(data),sha256=D1,source='ul-saved',origin='listener closed')
        finally:c.close()
        c=open_ctx(w,virgin,lang,width,True)
        try:
            p=c.pages[0]
            # A fresh profile cannot have a controller or an application ready message.
            try:
                r=p.goto(origin+'/my/?lang='+lang+'&cold=virgin',wait_until='domcontentloaded',timeout=8000)
                assert not r or not r.ok,('new offline profile unexpectedly received application',r.status)
            except Error as e:
                assert any(x in str(e) for x in ('ERR_INTERNET_DISCONNECTED','ERR_CONNECTION_REFUSED','net::ERR_FAILED')),str(e)
            assert not p.locator('#tfReady,#tfDownload,#tfList .tf-open').count()
            assert p.evaluate('!navigator.serviceWorker?.controller')
            report['virgin']='no page/controller/ready promise/file'
        finally:c.close()
        print('PASS A07',json.dumps(report,ensure_ascii=False),flush=True)
if __name__=='__main__':
    for lang,width in [('ru',390),('kk',1280)]:run(lang,width)
