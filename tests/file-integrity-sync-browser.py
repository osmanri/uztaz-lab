"""New offline copy gets a reference digest. A subsequent manual refresh repairs same-size changed bytes.
Local HTTP + synthetic interception only; no real account, token or provider.
"""
import base64,hashlib,os
from pathlib import Path
from shutil import which
from http.server import ThreadingHTTPServer
from threading import Thread
from functools import partial
from runpy import run_path
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright
H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')))
GOOD=b'A08 example';BAD=b'A08 changed'
assert len(GOOD)==len(BAD)
F='Mock-new-copy.txt';UID='mock-a08-user';key='1'*36+'_'+base64.urlsafe_b64encode(F.encode()).decode().rstrip('=')
def main():
    srv=ThreadingHTTPServer(('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])))
    th=Thread(target=srv.serve_forever,daemon=True);th.start();origin=f'http://127.0.0.1:{srv.server_port}'
    try:
        with sync_playwright() as w:
            b=w.chromium.launch(executable_path=os.getenv('CHROME') or which('chromium'),args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
            try:
                c=b.new_context(service_workers='block',viewport={'width':390,'height':844},reduced_motion='reduce',has_touch=True);read=[]
                p=c.new_page();p.set_default_timeout(10000)
                def route(r):
                    u=urlsplit(r.request.url)
                    if u.netloc==urlsplit(origin).netloc:
                        if u.path=='/assets/js/files-config.js':return r.fulfill(content_type='application/javascript',body="export const endpoint='https://storage.invalid';export const anon='fixture-public';")
                        if r.request.method=='GET' and not u.path.startswith('/api/'):return r.continue_()
                    if u.hostname=='storage.invalid':
                        hdr={'access-control-allow-origin':origin,'access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':r.request.headers.get('access-control-request-headers','authorization,apikey,content-type,x-client-info')}
                        if r.request.method=='OPTIONS':return r.fulfill(status=204,headers=hdr)
                        if u.path.startswith('/rest/v1/lesson_labels'):return r.fulfill(json=[],headers=hdr)
                        if u.path=='/storage/v1/object/list/teacher-files':return r.fulfill(headers=hdr,json=[{'id':'file-id','name':key,'metadata':{'size':len(GOOD)},'created_at':'2026-01-01T00:00:00Z'}])
                        if u.path.endswith('/'+UID+'/'+key):
                            read.append(1);return r.fulfill(content_type='text/plain',body=GOOD,headers=hdr)
                    return r.abort()
                c.route('**/*',route)
                p.goto(origin+'/my/?lang=ru',wait_until='domcontentloaded')
                p.evaluate("uid=>localStorage.setItem('teacher-session',JSON.stringify({user:{id:uid},access_token:'not-a-credential',expires_at:Date.now()/1000+3600}))",UID)
                p.reload(wait_until='domcontentloaded');expect(p.locator('#tfList .tf-open')).to_contain_text(F)
                refresh=p.locator('#tfActions button').filter(has_text='Обновить');expect(refresh).to_be_enabled()
                digest=hashlib.sha256(GOOD).hexdigest()
                def local_info():
                    return p.evaluate("""async n=>{const {stored}=await import('/assets/js/files-store.js?v=1');
                      const r=(await stored('readonly',s=>s.getAll())).find(r=>r.name===n);
                      return [r.sha256,await r.blob.text()];}""",F)
                assert local_info()==[digest,GOOD.decode()] and read==[1]
                # Only this synthetic local row changes; use the real manual refresh, not a direct repair call.
                p.evaluate("""async ([n,bytes])=>{const {stored}=await import('/assets/js/files-store.js?v=1');
                  const r=(await stored('readonly',s=>s.getAll())).find(r=>r.name===n);
                  await stored('readwrite',s=>s.put({...r,blob:new Blob([bytes])}));}""",[F,BAD.decode()])
                with p.expect_response(lambda r:r.url.endswith('/'+UID+'/'+key) and r.request.method=='GET'):
                    refresh.tap()
                expect(refresh).to_be_enabled()
                assert len(read)==2
                info=local_info()
                assert info==[digest,GOOD.decode()]
                p.locator('.lf-row .fa-check-circle >> ..').tap()
                expect(p.locator('.lf-checklist li')).to_have_attribute('data-copy-state','verified')
                print('PASS synthetic fresh download gets SHA-256; manual refresh detects and repairs same-length corruption; real checklist verified')
            finally:b.close()
    finally:srv.shutdown();srv.server_close();th.join()
if __name__=='__main__':main()
