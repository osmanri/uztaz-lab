"""Q02 edge regressions. Local static origin only. CDP quota is synthetic.
Q02_EDGE=quota|stale|save-data (or omit for all); CHROME points to Chromium.
"""
import os,re,shutil,sys,tempfile,zipfile
from pathlib import Path
from runpy import run_path
from urllib.parse import urlsplit
from threading import Thread,Event
from playwright.sync_api import sync_playwright,expect
spec=run_path(str(Path(__file__).with_name('update-rollback-browser.py')))
ROOT=spec['ROOT']
class Handler(spec['Handler']):
    def do_GET(self):
        s=self.server;url=urlsplit(self.path)
        if url.path=='/lesson/main.js' and s.epoch=='new' and s.fault=='hold':
            s.held.set();s.release.wait(25);self.close_connection=True;return
        if url.path=='/for-teachers/app/' and s.fault=='partial-first':
            data=b'<!doctype html><title>different synthetic catalog build</title>'
            self.send_response(200);self.send_header('Content-Type','text/html');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
        if url.path=='/lesson/main.js' and s.epoch=='new' and s.fault=='stale':
            # Simulate two deployment nodes out of sync: ordinary new HTML and
            # the prior module bytes. It is still a harmless working lesson.
            data=(s.roots['old']/'lesson/main.js').read_bytes()
            s.seen.append(('new',url.path,True));self.send_response(200);self.send_header('Content-Type','text/javascript');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
        super().do_GET()
def at(c,x):return c.pages[0] if c.pages else c.new_page()
def hello(mode):
  with tempfile.TemporaryDirectory() as temp,sync_playwright() as w:
    root=Path(temp);rs={k:root/k for k in ('old','new')};v={k:spec['release'](ROOT,d,k) for k,d in rs.items()}
    if mode=='save-data':
        for d in rs.values():
            f=d/'sw.js';f.write_text("if(self.navigator.connection)Object.defineProperty(self.navigator.connection,'saveData',{value:true});\n"+f.read_text())
    for d in rs.values():(d/'q02-not-listed.js').write_text("console.info('unlisted release asset');")
    s=spec['Origin'](('127.0.0.1',0),Handler);s.roots=rs;s.fault=mode if mode=='partial-first' else '';s.held=Event();s.release=Event();h=Thread(target=s.serve_forever,daemon=True);h.start();o='http://127.0.0.1:'+str(s.server_port)
    def browser():return w.chromium.launch_persistent_context(root/'profile',executable_path=os.getenv('CHROME') or shutil.which('chromium'),args=['--no-sandbox','--no-proxy-server','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
    b=browser()
    try:
        p=at(b,0);p.set_default_timeout(13000)
        if mode=='partial-first':
            p.goto(o+'/my/?lang=kk',wait_until='domcontentloaded')
            # Here the control is the live SW's first fill, not a fabricated status.
            note=p.locator('[data-offline-card].off-page .off-st')
            expect(note).to_contain_text('бір бөлігі сақталмады',timeout=70000)
            st=p.evaluate("async()=>await(await(await caches.open('ul-meta')).match('/__ul-offline-status')).json()")
            assert st['version']==v['old'] and '/for-teachers/app/' in st['failed'] and not st['busy']
            assert not p.evaluate("caches.open('ul-pages').then(c=>c.match('/for-teachers/app')).then(Boolean)")
            print('PASS Q02 first fill wrong catalog bytes: actual .off-st refuses full offline readiness; mismatch absent from page cache',flush=True);return
        p.goto(o+'/lesson/?lang=kk#memory',wait_until='domcontentloaded')
        p.wait_for_function("document.documentElement.dataset.q02Js==='old'");spec['wait_cache'](p,v['old'])
        status="async()=>await(await(await caches.open('ul-meta')).match('/__ul-offline-status')).json()"
        st=p.evaluate(status);assert st['version']==v['old'] and all(x.startswith('http') for x in st['failed']) and bool(st['failed'])
        assert st['extra']==(mode!='save-data'),st
        p.wait_for_function("window.ULPrivate?.mode==='temporary'")
        if mode=='restart':
            # Closing a temporary tab does not transfer its work to a fresh browser.
            # Exercise the supported recovery path: explicitly save a Word copy first.
            for field,value in [('grade','7А'),('subject','Математика'),('topic','Q02-тема'),('note','Q02-сохранено-в-файл')]:
                p.fill('#'+field,value)
            p.click('#quick');expect(p.locator('#word-bridge')).to_be_visible()
            with p.expect_download() as doc:
                p.locator('#word-bridge').press('Enter')
            copy=root/'lesson.docx';doc.value.save_as(copy)
            assert zipfile.is_zipfile(copy)
        p.fill('#note','Q02-черновик-'+mode);p.evaluate("""async()=>{window.originalController=navigator.serviceWorker.controller;window.events=[];const r=await navigator.serviceWorker.getRegistration();
            r.addEventListener('updatefound',()=>{const w=r.installing;if(w)w.addEventListener('statechange',()=>window.events.push(w.state));})}""")
        cdp=b.new_cdp_session(p);before=p.evaluate("navigator.storage.estimate().then(x=>x.usage)")
        if mode=='quota':cdp.send('Storage.overrideQuotaForOrigin',{'origin':o,'quotaSize':int(before)+128})
        if mode=='stale':s.fault='stale'
        if mode=='restart':s.fault='hold'
        s.epoch='new';pos=len(s.seen);spec['update'](p)
        if mode=='restart':
            assert s.held.wait(40),'new learner JS was never requested'
            # Release bytes are in the separate stage, not the live profile.
            # Stop the complete browser with that request still unfinished.
            s.cut=True;b.close();s.release.set();s.fault='';b=browser();b.set_offline(True);p=b.pages[0]
            rr=p.goto(o+'/lesson/?lang=kk&fresh=interrupted-restart#memory',wait_until='domcontentloaded')
            assert rr.from_service_worker and rr.headers.get('server-timing')=='ul-saved'
            p.wait_for_function("document.documentElement.dataset.q02Js==='old'")
            assert spec['snapshot'](p)['html']=='old'
            expect(p.locator('#note')).to_have_value('')
            with zipfile.ZipFile(copy) as doc:
                assert doc.testzip() is None
                xml=doc.read('word/document.xml').decode()
                assert 'Q02-тема' in xml and 'Q02-черновик-restart' not in xml
            p.fill('#note','Q02-после-перезапуска')
            s.cut=False;b.set_offline(False);spec['update'](p);p.wait_for_function('window.updateDone')
        if mode in ('quota','stale'):
            p.wait_for_function("window.events.includes('redundant')",timeout=60000)
            assert p.evaluate('window.originalController===navigator.serviceWorker.controller')
            assert (p.evaluate(status))['version']==v['old'];assert not p.locator('#ulUpdateNote').count()
            assert not p.evaluate("caches.keys().then(xs=>xs.some(x=>x.startsWith('ul-upgrade-')))")
            preview=b.new_page();r=preview.goto(o+'/lesson/?lang=kk&edge='+mode+'#memory',wait_until='domcontentloaded')
            preview.wait_for_function("document.documentElement.dataset.q02Js==='old'")
            assert spec['snapshot'](preview)['html']=='old' and r.headers.get('server-timing')=='ul-held'
            expect(preview.locator('#ulUpdateNote')).to_have_count(0);expect(preview.locator('#ulOffline')).to_have_count(0)
            # Even when a new executable exists at the same origin and a caller
            # uses an unknown query, the *old* release can't be made to run new bytes.
            assert preview.evaluate("fetch('/q02-not-listed.js').then(r=>r.status)")==503
            alias=preview.evaluate("fetch('/lesson/main.js?edgeAlias=yes').then(r=>r.text())")
            assert not re.search(r'dataset\.q02Js="new"',alias)
            if alias:assert 'dataset.q02Js="old"' in alias
            # This is an independent temporary tab, not a duplicate or a recovery action.
            expect(preview.locator('#note')).to_have_value('');preview.close()
            expect(p.locator('#note')).to_have_value('Q02-черновик-'+mode)
            if mode=='quota':cdp.send('Storage.overrideQuotaForOrigin',{'origin':o})
            s.fault=''
            spec['update'](p);p.wait_for_function('window.updateDone')
        phase=spec['wait_new_prepared'](p,v['new']);assert phase=='waiting',phase
        expect(p.locator('#ulUpdateNote')).to_have_count(0)
        expect(p.locator('#ulOffline')).to_have_count(0);expect(p.locator('#note')).to_have_value('Q02-после-перезапуска' if mode=='restart' else 'Q02-черновик-'+mode)
        if mode=='save-data':
            newly_attempted=[path for epoch,path,served in s.seen[pos:] if epoch=='new' and path.startswith('/app/')]
            assert not newly_attempted,newly_attempted
        print('PASS Q02 edge',mode,'CDN intentionally blocked',len(st['failed']),'old ready remains truthful; restored update waits; saveData extra',st['extra'],'starting site bytes',before,flush=True)
    finally:b.close();s.shutdown();s.server_close();h.join()
if __name__=='__main__':
    for case in ([os.environ['Q02_EDGE']] if os.environ.get('Q02_EDGE') else ['stale','quota','save-data','partial-first','restart']):hello(case)
