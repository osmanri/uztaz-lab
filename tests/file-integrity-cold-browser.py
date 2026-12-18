"""A08: trusted synthetic profile, no live accounts, local file readiness and exact byte preservation after physical cold restart."""
import base64,hashlib,os,re,socket,tempfile,sys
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
def run(w,lang,width):
    with tempfile.TemporaryDirectory() as profile:
        srv=ThreadingHTTPServer(('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])))
        t=Thread(target=srv.serve_forever,daemon=True);t.start();origin=f'http://127.0.0.1:{srv.server_port}'
        try:
            c=H['open_ctx'](w,profile,lang,width,False)
            try:
                p=c.pages[0];p.goto(origin+'/my/?lang='+lang,wait_until='domcontentloaded');H['wait_prepared'](p)
                names=[MISSING,CORRUPT,OLD];legacy64=base64.b64encode(LEGACY).decode()
                # Only this ephemeral origin receives the made-up account and files. No action authenticates a real user.
                p.evaluate("""async({names,sha,bad,old})=>{
                  const {filePath,stored}=await import('/assets/js/files-store.js?v=1'),uid='fixture-a08';
                  const oldBlob=new Blob([Uint8Array.from(atob(old),c=>c.charCodeAt(0))]),badBlob=new Blob([bad]);
                  const rows=names.map((name,i)=>({id:'a08-item-'+i,path:filePath(uid,name),date:1730000000000+i,name,
                    size:[9,badBlob.size,oldBlob.size][i]}));
                  // Simulate a known reference in the saved index, not a digest recomputed from the damaged bytes.
                  const index=rows.map((r,i)=>i===1?{...r,sha256:sha}:r);
                  localStorage.setItem('lessons:'+uid,JSON.stringify({index}));
                  await stored('readwrite',s=>s.put({...rows[1],blob:badBlob}));
                  await stored('readwrite',s=>s.put({...rows[2],blob:oldBlob}));
                  localStorage.setItem('teacher-session',JSON.stringify({user:{id:uid}}));
                }""",{'names':names,'sha':HASH,'bad':BAD.decode(),'old':legacy64})
            finally:c.close()
        finally:srv.shutdown();srv.server_close();t.join()
        with socket.socket() as probe:assert probe.connect_ex(('127.0.0.1',srv.server_port))!=0
        c=H['open_ctx'](w,profile,lang,width,True)
        try:
            p=c.pages[0];q=p.locator;p.set_default_timeout(10000)
            r=p.goto(origin+'/my/?lang='+lang+'&case=a08',wait_until='domcontentloaded')
            assert r.from_service_worker and r.headers.get('server-timing')=='ul-saved' and not p.evaluate('navigator.onLine')
            expect(q('#tfReady')).to_have_class(re.compile(r'\btf-ready\b'));expect(q('#tfList .tf-open')).to_have_count(3)
            hit=lambda el:el.tap() if width<700 else el.press('Enter')
            before=p.evaluate("localStorage.getItem('lessons:fixture-a08')")
            hit(q('.lf-row .fa-check-circle >> ..'))
            rows=q('.lf-checklist li');expect(rows).to_have_count(3)
            ru=lang=='ru'
            for n,state,copy,fmt in [(MISSING,'missing','Нет локальной' if ru else 'жергілікті көшірме жоқ','поддерживается' if ru else 'көрсетуге'),
              (CORRUPT,'corrupt','SHA-256 не совпадает' if ru else 'SHA-256 сәйкес емес','слайды' if ru else 'слайдтар'),
              (OLD,'legacy','содержимое не сверено' if ru else 'мазмұны салыстырылмады','до 1 МБ' if ru else '1 МБ')]:
                row=rows.filter(has=q('b',has_text=n));expect(row).to_have_attribute('data-copy-state',state)
                expect(row.locator('.lf-copy-state')).to_contain_text(copy)
                expect(row.locator('.lf-format-hint')).to_contain_text(fmt)
                if state!='legacy':expect(row.locator('a[href="#receive"]')).to_be_visible()
            expect(q('.lf-result strong')).to_contain_text('1 / 3')
            expect(q('.mat-copies strong')).to_contain_text('1 / 3')
            main_bad=q('#tfList .tf-open').filter(has_text=CORRUPT)
            expect(main_bad).to_contain_text('повреждена' if ru else 'бүлінген');expect(main_bad.locator('.tf-ready')).to_have_count(0)
            # The ordinary file list, not just the checklist, must not offer these damaged bytes for download.
            hit(q('#tfList .tf-open').filter(has_text=CORRUPT))
            expect(q('#tfBody')).to_contain_text('Целостность' if ru else 'тұтастығы')
            expect(q('#tfDownload')).to_be_hidden();hit(q('#tfClose'))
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
            import json
            assert json.loads(p.evaluate("localStorage.getItem('lessons:fixture-a08')"))['index']==json.loads(before)['index']
            # On this disposable disconnected profile, lose only the projection module:
            # the file organizer must still load and must not advertise full readiness.
            assert p.evaluate("caches.open('ul-files').then(c=>c.delete('/lesson/projector.js?v=1'))")
            p.reload(wait_until='domcontentloaded')
            expect(q('#tfReady')).to_contain_text('оставьте страницу' if ru else 'бетті интернетпен')
            expect(q('#tfList .tf-open')).to_have_count(3)
            print('PASS A08',lang,width,'closed-origin /my: site ready; missing + same-length damaged + legacy distinct; independent format hints; corrupt blocked; exact legacy download; file records unchanged',flush=True)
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
