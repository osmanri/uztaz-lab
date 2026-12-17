"""Q02. Two synthetic release labels on an otherwise real local /lesson UI and SW.
No host selection, live login, remote deployment or real data. Optionally ROOT=…
Test physically drops local HTTP connections after the new worker and one new
HTML page are available, before the new JS can install. Produces one row per stage.
Uses playwright, node, CHROME=…; exits nonzero unless every release gate passes.
"""
import json,os,re,shutil,socket,subprocess,tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from threading import Event,Thread,Lock
from time import monotonic,sleep
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
ROOT=Path(os.getenv('ROOT',Path(__file__).resolve().parents[1])).resolve()
DRAFT='Q02 черновик · сабақ';TOPIC='Q02 тема'; ISSUES=[]
def isok(label,passed,detail):
    print(label,'PASS' if passed else 'FAIL',json.dumps(detail,ensure_ascii=False),flush=True)
    if not passed:ISSUES.append(label)
def release(src,dst,label):
    shutil.copytree(src,dst,ignore=shutil.ignore_patterns('.git','node_modules','__pycache__'))
    idx=dst/'lesson/index.html';st=idx.read_text()
    st,n=re.subn(r'<html\b','<html data-q02-html="'+label+'"',st,count=1,flags=re.I);assert n==1
    st,n=re.subn(r'/lesson/main\.js\?v=[\w.-]+','/lesson/main.js?v=q02-'+label,st,count=1);assert n==1
    idx.write_text(st)
    main=dst/'lesson/main.js';main.write_text(main.read_text()+'\ndocument.documentElement.dataset.q02Js='+json.dumps(label)+';\n')
    subprocess.run(['node','scripts/build-offline.mjs'],cwd=dst,check=True,capture_output=True)
    return re.search(r'^const VERSION = "([^"]+)"',(dst/'sw.js').read_text(),re.M).group(1)
class Origin(ThreadingHTTPServer):
    daemon_threads=True
    def __init__(self,*args):
        self.epoch='old';self.armed=False;self.cut=False;self.allowScript=False;self.halted=Event();self.seen=[];self.lock=Lock()
        super().__init__(*args)
    def handle_error(self,*args):pass
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
    def copyfile(self,src,dst):
        try:super().copyfile(src,dst)
        except (BrokenPipeError,ConnectionResetError):pass
    def do_GET(self):
        path=urlsplit(self.path).path;s=self.server
        with s.lock:
            self.directory=str(s.roots[s.epoch]);self.serving=s.epoch
            drop=s.cut
            if s.armed and not drop:
                if path=='/sw.js':
                    s.allowScript=True
                elif s.allowScript and path in ('/lesson','/lesson/'):
                    # Only this single success during partial staging. Other new assets
                    # are unavailable; the next navigation is made after loss of origin.
                    s.armed=False;s.cut=True;s.halted.set()
                elif s.allowScript and path=='/lesson/main.js':drop=True
                # Unrelated new pages may also need downloading (especially from
                # the first legacy generation). Let them finish until the chosen
                # /lesson trigger; failing them early would test a different cut.
            s.seen.append((s.epoch,path,not drop))
        if drop:
            self.close_connection=True
            try:self.connection.shutdown(socket.SHUT_RDWR)
            except OSError:pass
            return
        # Both test releases may be written in one second; never return a false 304.
        if 'If-Modified-Since' in self.headers:del self.headers['If-Modified-Since']
        return super().do_GET()
    def end_headers(self):
        self.send_header('Cache-Control','no-cache' if urlsplit(self.path).path=='/sw.js' else ('public,max-age=2592000' if self.path.startswith(('/assets/','/images/')) else 'no-cache'))
        super().end_headers()
def snapshot(p):
    return p.evaluate("""()=>({html:document.documentElement.dataset.q02Html||null,js:document.documentElement.dataset.q02Js||null,
    draft:document.querySelector('#note')?.value??null, controller:!!navigator.serviceWorker.controller,workerChanged:window.firstController?window.firstController!==navigator.serviceWorker.controller:null})""")
def wait_cache(p,version):
    end=monotonic()+65
    while monotonic()<end:
        value=p.evaluate("""async v=>{const r=await (await caches.open('ul-meta')).match('/__ul-offline-status');if(!r)return false;
        const s=await r.json();return navigator.serviceWorker.controller&&s.version===v&&!s.busy&&s.failed.every(x=>/^https?:/.test(x))}""",version)
        if value:return
        p.wait_for_timeout(120)
    raise Exception('Local files never became ready on '+version)
def update(p):
    p.evaluate("""()=>{window.updateDone=false;navigator.serviceWorker.getRegistration().then(r=>r.update()).catch(()=>{}).finally(()=>window.updateDone=true)}""")
def wait_new_prepared(p,version):
    deadline=monotonic()+70;last=monotonic();retries=0
    while monotonic()<deadline:
        phase=p.evaluate("""async v=>{const r=await navigator.serviceWorker.getRegistration();
            if(r.waiting?.state==='installed')return 'waiting';
            const m=await(await caches.open('ul-meta')).match('/__ul-offline-status');
            if(m){const s=await m.json();if(s.version===v&&!s.busy&&s.failed.every(x=>/^https?:/.test(x)))return 'active'}
            return ''}""",version)
        if phase:return phase
        # Registration on page creation may already be checking the preceding
        # deployment. If the browser coalesces the explicit update into that old
        # request, repeat rather than mistaking its no-change result for a failure.
        if monotonic()-last>5 and retries<3 and p.evaluate("async()=>{const r=await navigator.serviceWorker.getRegistration();return !r.installing&&!r.waiting}"):
            retries+=1;last=monotonic();update(p);print('explicit update recheck',retries,flush=True)
        p.wait_for_timeout(150)
    info=p.evaluate("async()=>{const r=await navigator.serviceWorker.getRegistration();const m=await(await caches.open('ul-meta')).match('/__ul-offline-status');let s=m?await m.json():{};return [r.installing?.state,r.waiting?.state,r.active?.state,s.version,s.busy,(s.failed||[]).filter(x=>!x.startsWith('http'))]}")
    raise AssertionError(('Restored network did not prepare '+version,info))

def notify_recovery(p):
    p.evaluate("()=>navigator.serviceWorker.controller?.postMessage({type:'save-all'})")
def main():
  with tempfile.TemporaryDirectory() as tmp,sync_playwright() as w:
    tmp=Path(tmp);roots={lab:tmp/lab for lab in ('old','new')};vs={lab:release(Path(os.environ.get('Q02_LEGACY_ROOT',ROOT)) if lab=='old' else ROOT,path,lab) for lab,path in roots.items()}
    assert vs['old']!=vs['new']
    s=Origin(('127.0.0.1',0),Handler);s.roots=roots;h=Thread(target=s.serve_forever,daemon=True);h.start()
    origin='http://127.0.0.1:'+str(s.server_port);profile=tmp/'profile';chrome=os.getenv('CHROME') or shutil.which('chromium')
    def browser():return w.chromium.launch_persistent_context(profile,executable_path=chrome,args=['--no-sandbox','--no-proxy-server','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
    c=browser()
    try:
        p=c.pages[0];p.set_default_timeout(8500);p.goto(origin+'/lesson/?lang=ru#memory',wait_until='domcontentloaded')
        p.wait_for_function("document.documentElement.dataset.q02Js==='old'");wait_cache(p,vs['old'])
        p.fill('#grade','7A');p.fill('#subject','Информатика');p.fill('#topic',TOPIC);p.fill('#note',DRAFT)
        p.evaluate("window.firstController=navigator.serviceWorker.controller")
        isok('old-ready',snapshot(p)['html']==snapshot(p)['js']=='old',{'versions':vs,**snapshot(p)})
        with s.lock:s.epoch='new';s.armed=True
        update(p)
        if not s.halted.wait(25):raise AssertionError(('New installation never requested lesson entry',s.seen[-16:],p.evaluate('window.updateDone')))
        p.wait_for_function("window.updateDone",timeout=20000)
        # Wait for failed installation or erroneous activation, rather than testing on a timer.
        p.wait_for_function("async()=>{let r=await navigator.serviceWorker.getRegistration();return !r.installing}",timeout=15000)
        end=monotonic()+8
        while monotonic()<end:
            settled=p.evaluate("async()=>{const r=await navigator.serviceWorker.getRegistration();const m=await(await caches.open('ul-meta')).match('/__ul-offline-status');return !r.installing&&!r.waiting && (!m||!(await m.json()).busy)}")
            if settled:break
            p.wait_for_timeout(120)
        state=snapshot(p)
        p.fill('#note',DRAFT+' + ввод');state=snapshot(p);isok('old-tab-still-editable',state['html']==state['js']=='old' and state['draft']==DRAFT+' + ввод',state)
        nav=c.new_page();nav.set_default_timeout(9500)
        r=nav.goto(origin+'/lesson/?lang=ru&probe=interrupted#memory',wait_until='domcontentloaded');nav.wait_for_timeout(1000)
        paired=snapshot(nav);isok('cold-page-and-module-same-ready-release',paired['html']==paired['js']=='old',{'source':r.headers.get('server-timing'),**paired})
        state=snapshot(p);isok('no-incomplete-takeover',not state['workerChanged'],state);nav.close()
        # Restore network, keep the existing editor open, explicitly save before reload.
        with s.lock:s.cut=False;s.armed=False
        update(p);p.wait_for_function('window.updateDone');notify_recovery(p)
        # The current service worker auto-activates. A waiting-worker implementation
        # must keep the old page usable, until all old clients close or user approves.
        p.locator('#quick').click();expect(p.locator('#history')).to_contain_text(TOPIC);expect(p.locator('#result-bridge')).to_contain_text('Q02')
        expect(p.locator('#result-bridge details').first).to_contain_text(DRAFT+' + ввод')
        # The editor deliberately clears a saved lesson. A second, distinct unsubmitted
        # draft tests whether the browser safely restores both kinds of teacher work.
        p.fill('#note',DRAFT+' №2')
        ready=wait_new_prepared(p,vs['new'])
        print('new-prepared-before-close',ready,flush=True)
        # A previously patched controller must not pull new HTML while the old
        # editor is still open, even with connectivity restored and update waiting.
        if ready=='waiting' and not os.environ.get('Q02_LEGACY_ROOT'):
            held=c.new_page();rr=held.goto(origin+'/lesson/?lang=ru&probe=held#memory',wait_until='domcontentloaded')
            held.wait_for_function("!!document.documentElement.dataset.q02Js");pair=snapshot(held)
            isok('waiting-tab-held-online-without-false-outage',pair['html']==pair['js']=='old' and rr.headers.get('server-timing')=='ul-held' and not held.locator('#ulOffline').is_visible(),pair)
            held.close()
        c.close();c=browser();p=c.pages[0]
        p.goto(origin+'/lesson/?lang=ru&probe=after-save#memory',wait_until='domcontentloaded')
        p.wait_for_function("!!document.documentElement.dataset.q02Js");notify_recovery(p);wait_cache(p,vs['new'])
        expect(p.locator('#history')).to_contain_text(TOPIC)
        p.locator('#history [data-open]').first.click();expect(p.locator('#result-bridge details').first).to_contain_text(DRAFT+' + ввод')
        state=snapshot(p);isok('updated-after-save',state['html']==state['js']=='new' and state['draft']==DRAFT+' №2',state)
        # The same profile, now updated, runs the prior release after operator rollback.
        with s.lock:s.epoch='old'
        update(p);p.wait_for_function('window.updateDone');notify_recovery(p)
        wait_new_prepared(p,vs['old']);c.close();c=browser();p=c.pages[0]
        p.goto(origin+'/lesson/?lang=ru&probe=rollback#memory',wait_until='domcontentloaded')
        p.wait_for_function("!!document.documentElement.dataset.q02Js");notify_recovery(p);wait_cache(p,vs['old'])
        expect(p.locator('#history')).to_contain_text(TOPIC)
        p.locator('#history [data-open]').first.click();expect(p.locator('#result-bridge details').first).to_contain_text(DRAFT+' + ввод')
        state=snapshot(p);isok('rollback-updated-profile',state['html']==state['js']=='old' and state['draft']==DRAFT+' №2',state)
    finally:c.close();s.shutdown();s.server_close();h.join()
    if ISSUES:raise AssertionError('Q02 not accepted: '+', '.join(ISSUES))
if __name__=='__main__':main()
