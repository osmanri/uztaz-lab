"""P01: positive local account-lifecycle controls on a fresh, offline-capable fixture.
Serves only this checkout at a generated loopback origin. No live accounts, secrets,
production target, or migration. Content-bearing profiles never change identity;
a separate EMPTY profile exercises notification delivery from a second tab.
"""
import json,os,re,sys,tempfile,subprocess,time
from functools import partial
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from shutil import which
from playwright.sync_api import expect,sync_playwright
ROOT=Path(os.environ.get('P01_ROOT',Path(__file__).resolve().parents[1])).resolve()
class Local(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_GET(self):
        if self.path.split('?')[0]=='/__p01_fixture__':
            self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(b'<!doctype html><title>Local P01 fixture</title>');return
        if self.path.startswith('/api/'):
            self.send_error(503,'No remote/account API in this fixture');return
        super().do_GET()
    def copyfile(self,source,output):
        try:super().copyfile(source,output)
        except (BrokenPipeError,ConnectionResetError):pass
def demo(p,role):
    # This is a TEST DOUBLE for the existing local session signal. No login takes place.
    assert re.fullmatch(r'http://127\.0\.0\.1:\d+/__p01_fixture__',p.url)
    assert role in ('LEGACY','A','GUEST','B','TEMP')
    p.evaluate("""role=>{if(role==='TEMP'){sessionStorage.setItem('teacher-session',JSON.stringify({user:{id:'p01-demo-temporary'}}));return;}if(role==='A'||role==='B') localStorage.setItem('teacher-session',JSON.stringify({user:{id:'p01-demo-'+role}}));
        else localStorage.removeItem('teacher-session')}""",role)
def visible(node,word):
    return node.is_visible() and word in node.inner_text()
def inspect(p,role,origin):
    short={'LEGACY':'L','GUEST':'G','TEMP':'T'}.get(role,role); mk='P01-'+short
    topic,note,work=mk+'-L',mk+'-N',mk+'-S'
    r={};loc=p.locator
    p.goto(origin+'/lesson/?lang=ru#memory');expect(loc('#note')).to_be_visible()
    for id,val in [('grade','5'),('subject','Математика'),('topic',topic),('note',note)]:loc('#'+id).fill(val)
    r['lesson-editor']=[topic if loc('#topic').input_value()==topic else 'not observed',note if loc('#note').input_value()==note else 'not observed']
    loc('#quick').click();expect(loc('#history')).to_contain_text(topic);expect(loc('#result-bridge')).to_be_visible()
    r['lesson-history']=topic if visible(loc('#history'),topic) else 'not observed'
    loc('#search').fill(topic);r['search-match']=topic if visible(loc('#history'),topic) else 'not observed'
    loc('#search').fill('P01-NONMATCH');r['search-unrelated-absent']=not visible(loc('#history'),topic)
    loc('#search').fill('')
    # Print the document the learner actually generated; never open the operating system dialog.
    printButton=loc('#result-bridge button[id^=print-]').first
    p.evaluate('() => {window.__p01Print=0;window.print=()=>{window.__p01Print++}}');printButton.click()
    p.emulate_media(media='print');r['lesson-print-css']=topic if visible(loc('#print'),topic) else 'not observed'
    r['lesson-print-request']=p.evaluate('window.__p01Print===1')
    if which('pdftotext'):
        pdf=p.pdf(format='A4',print_background=True)
        txt=subprocess.run(['pdftotext','-','-'],input=pdf,stdout=subprocess.PIPE,check=True).stdout.decode()
        r['lesson-pdf']=topic if topic in txt else 'not observed'
    p.emulate_media(media='screen')
    # A new unsent local draft should remain in this same test identity.
    draft=note+'-D';loc('#note').fill(draft)
    p.goto(origin+'/?lang=ru');expect(loc('#tdContinueTopic')).to_be_visible()
    r['home-title']=topic if visible(loc('#tdContinueTopic'),topic) else 'generic'
    r['home-personal-recent-controls']=loc('.td-recent#tdRecent').is_visible()
    r['home-note-not-shown']=note not in loc('body').inner_text()
    p.go_back(wait_until='commit');expect(loc('#note')).to_have_value(draft)
    p.wait_for_function('typeof window.__p01Show==="boolean"')
    r['browser-back-draft']=draft;r['back-pageshow-persisted']=p.evaluate('window.__p01Show===true')
    r['back-navigation-type']=p.evaluate('performance.getEntriesByType("navigation")[0]?.type || "unreported"')
    p.goto(origin+'/sor-builder/?lang=ru');expect(loc('#sbExample')).to_be_visible();loc('#sbExample').click()
    # Example is an ordinary local worksheet, not an imported or remote record.
    expect(loc('#sbSection')).not_to_have_value('');loc('#sbSection').fill(work);loc('#sbGrade').focus()
    expect(loc('#sbSaved')).to_have_class(re.compile(r'\bok\b'),timeout=10000)
    r['sor-editor']=work if loc('#sbSection').input_value()==work else 'not observed'
    r['sor-selector']=work if work in loc('#sbWorks option:checked').text_content() else 'not observed'
    r['sor-preview']=work if visible(loc('#sbPreview'),work) else 'not observed'
    loc('#sbPrint').click();soft=loc('button').filter(has_text=re.compile('Всё равно распечатать'))
    if soft.is_visible():soft.click()
    p.wait_for_function("v=>[...document.querySelectorAll('iframe')].some(f=>f.contentDocument?.body?.textContent.includes(v))",arg=work,timeout=10000)
    r['sor-print-document']=work
    return r
def cold(p,role,origin):
    short={'LEGACY':'L','GUEST':'G','TEMP':'T'}.get(role,role);mk='P01-'+short
    p.context.set_offline(True);r={}
    for label,path,selector,wanted in [('lesson','/lesson/?lang=ru#memory','#note',mk+'-N-D'),('sor','/sor-builder/?lang=ru','#sbSection',mk+'-S')]:
        res=p.goto(origin+path);assert res and res.from_service_worker and not p.evaluate('navigator.onLine')
        expect(p.locator(selector)).to_have_value(wanted);r[label]=wanted
    return r
def blank_transitions(ctx,origin):
    # Record only lifecycle signals with no documents or previous users' content in this profile.
    one=ctx.new_page();two=ctx.new_page();home=ctx.new_page();sor=ctx.new_page()
    two.goto(origin+'/__p01_fixture__');one.goto(origin+'/lesson/?lang=ru#memory');expect(one.locator('#note')).to_have_value('')
    home.goto(origin+'/?lang=ru');sor.goto(origin+'/sor-builder/?lang=ru');expect(sor.locator('#sbSection')).to_be_visible()
    one.evaluate("window.__p01Transitions=0;window.addEventListener('storage', e=>{if(e.key==='teacher-session')window.__p01Transitions++})")
    out=[]
    for role,k in [('LEGACY',0),('A',1),('GUEST',2),('B',3),('A',4)]:
        demo(two,role);one.wait_for_function('v=>window.__p01Transitions===v',arg=k)
        assert one.locator('#note').input_value()==''
        # Record only presence/absence of this neutral sentinel; no materials exist in any state.
        sentinel='P01-EMPTY-CONTROL'
        one.locator('#search').fill(sentinel)
        observed=dict(mock_state=role,editor='empty',cross_tab_signal=k,history_no_marker=not visible(one.locator('#history'),sentinel),
            home_no_personal_recents=not home.locator('.td-recent#tdRecent').is_visible(),sor_section_empty=sor.locator('#sbSection').input_value()=='',
            sor_preview_no_marker=not visible(sor.locator('#sbPreview'),sentinel))
        assert all(observed[x] for x in ('history_no_marker','home_no_personal_recents','sor_section_empty','sor_preview_no_marker'))
        out.append(observed)
    return out
def main():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Local,directory=str(ROOT)));Thread(target=server.serve_forever,daemon=True).start()
    origin=f'http://127.0.0.1:{server.server_port}';results={}
    try:
        with tempfile.TemporaryDirectory(prefix='p01-positive-') as tmp,sync_playwright() as pw:
            def ctxt(folder,offline=False):
                ctx=pw.chromium.launch_persistent_context(str(Path(tmp)/folder),executable_path=os.environ.get('CHROME') or which('chromium'),headless=True,ignore_default_args=['--disable-back-forward-cache'],
                    args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--disable-background-networking'],viewport={'width':1280,'height':900},offline=offline)
                ctx.add_init_script('window.addEventListener("pageshow",event=>{window.__p01Show=event.persisted})')
                ctx.set_default_timeout(15000);return ctx
            isolated=ctxt('signal-only')
            try:results['empty-signal-test']=blank_transitions(isolated,origin)
            finally:isolated.close()
            print('PASS empty-profile cross-tab session signals: 0 → 1 → 2 → 3 → 4',flush=True)
            for role in ('LEGACY','A','GUEST','B','TEMP'):
                ctx=ctxt(role)
                try:
                    p=ctx.new_page();p.goto(origin+'/__p01_fixture__');demo(p,role)
                    r=inspect(p,role,origin)
                    # Verify exact cached app routes, without writing a cache entry ourselves.
                    deadline=time.monotonic()+75;ready=False
                    while time.monotonic()<deadline:
                        ready=p.evaluate("""async()=>{const c=await caches.open('ul-pages');return !!navigator.serviceWorker.controller &&
                            !!await c.match('/lesson') && !!await c.match('/sor-builder')}""")
                        if ready:break
                        p.wait_for_timeout(200)
                    assert ready,'Exact local routes not in real service worker cache'
                    short={'LEGACY':'L','GUEST':'G','TEMP':'T'}.get(role,role);prefix='P01-'+short
                    assert r['lesson-editor']==[prefix+'-L',prefix+'-N']
                    assert all(r[key]==prefix+'-L' for key in ('lesson-history','search-match','lesson-print-css'))
                    if 'lesson-pdf' in r:assert r['lesson-pdf']==prefix+'-L'
                    assert all(r[key]==prefix+'-S' for key in ('sor-editor','sor-selector','sor-preview','sor-print-document'))
                    assert r['home-title']==(prefix+'-L' if role in ('A','B') else 'generic')
                    assert r['home-personal-recent-controls']==(role in ('A','B'))
                    assert r['search-unrelated-absent'] and r['home-note-not-shown'] and r['lesson-print-request']
                    results[role]=r
                finally:ctx.close()
                print('PASS same-identity screens:',role,json.dumps(r,ensure_ascii=False),flush=True)
            for role in ('LEGACY','GUEST','B','A'):
                ctx=ctxt(role,True)
                try:
                    r=cold(ctx.new_page(),role,origin);results[role]['cold-relaunch']=r
                finally:ctx.close()
                print('PASS cold same-identity relaunch:',role,r,flush=True)
            assert all(results[r]['search-unrelated-absent'] and results[r]['home-note-not-shown'] and results[r]['lesson-print-request'] for r in ('LEGACY','A','GUEST','B'))
            print(json.dumps(results,ensure_ascii=False,sort_keys=True,indent=2))
    finally:server.shutdown();server.server_close()
if __name__=='__main__':main()
