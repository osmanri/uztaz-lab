"""R02 browser regression. Only loopback static files and intercepted synthetic auth.
CHROME=/path/to/chromium python3 tests/board-grant-browser.py
R02_CASES=idle,active selects scenarios; R02_LANG=ru|kk, R02_WIDTH, R02_HEIGHT
override defaults. R02_CASES=idle R02_WALL=1 runs a 45-minute wall-clock bench
control with no JavaScript clock changes. That is not an observed classroom lesson.
"""
import json, os, time, sys
from datetime import datetime, timezone
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from runpy import run_path
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
Static=run_path(str(ROOT/'tests/privacy-storage-recovery-browser.py'))['Static']
MARK='DEMO_15_MIN'
CASES=('idle','active','project','language','reload','jump','guest','B','school',
       'denied','unreachable','offline','quota','quota-last','rotate','logout','proofreturned','layout')
CLOCK_WRAP="""(()=>{const set=window.setInterval.bind(window),clear=window.clearInterval.bind(window),active=new Set();
window.setInterval=(f,t,...a)=>{const id=set(f,t,...a);if(t===150)active.add(id);return id};
window.clearInterval=id=>{active.delete(id);return clear(id)};window.r02Intervals=()=>active.size;})()"""
QUOTA="""(()=>{const old=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
if(window.r02BlockBoard && String(k).startsWith('ustaz:v2:') && String(v).includes('DEMO_15_MIN'))throw new DOMException('Test quota','QuotaExceededError');return old.call(this,k,v)}})()"""

def run(browser,origin,case):
    width=int(os.environ.get('R02_WIDTH',390 if case in ('language','project') else 1280))
    height=int(os.environ.get('R02_HEIGHT',844))
    lang=os.environ.get('R02_LANG','kk' if case=='project' else 'ru')
    c=browser.new_context(service_workers='block',viewport={'width':width,'height':height},has_touch=width<=768)
    try:
        state={'auth':'ok','reads':0}
        def route(r):
            url=urlsplit(r.request.url)
            if url.hostname=='127.0.0.1':return r.continue_()
            if url.hostname=='jsxloooowamqgmclhjos.supabase.co' and url.path=='/auth/v1/user':
                headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'apikey,authorization','Access-Control-Allow-Methods':'GET,OPTIONS'}
                if r.request.method=='OPTIONS':return r.fulfill(status=204,headers=headers)
                state['reads']+=1
                if state['auth']=='unreachable':return r.fulfill(status=503,json={},headers=headers)
                owner={'Bearer fixture-A':'A','Bearer fixture-B':'B','Bearer fixture-A2':'A'}.get(r.request.headers.get('authorization')) if state['auth']=='ok' else None
                return r.fulfill(status=200 if owner else 401,json={'id':owner},headers=headers)
            return r.abort()
        c.route('**/*',route);c.add_init_script(QUOTA)
        p=c.new_page();control=c.new_page()
        # The mocked HTTP route runs on real event loops even when the page clock
        # is synthetic. Never advance a minute through an in-flight response in
        # continuous-class cases; jump/denied/unreachable test those separately.
        pending=set();timeline=[];tick=[-1]
        def net(event,request):
            if urlsplit(request.url).path!='/auth/v1/user' or request.method!='GET':return
            if event=='start':pending.add(request)
            else:pending.discard(request)
            timeline.append((tick[0],event,round(time.monotonic(),3)))
        for event in ('request','requestfinished','requestfailed'):
            p.on(event,lambda req,name=event:net('start' if name=='request' else name,req))
        control.goto(origin+'/__setup');epoch=int(time.time())
        def session(uid):
            control.evaluate("""s=>s?localStorage.setItem('teacher-session',JSON.stringify(s)):localStorage.removeItem('teacher-session')""",
                {'user':{'id':uid},'access_token':'fixture-'+uid,'expires_at':epoch+7200} if uid else None)
        if case=='school':
            p.goto(origin+'/__setup');p.evaluate('s=>sessionStorage.setItem("teacher-session",JSON.stringify(s))',{'user':{'id':'A'},'access_token':'fixture-A','expires_at':epoch+7200})
        else:session('A')
        wall=case=='idle' and os.environ.get('R02_WALL')=='1'
        if not wall:p.clock.install(time=datetime.fromtimestamp(epoch,timezone.utc))
        p.add_init_script(CLOCK_WRAP)
        nav=[];p.on('framenavigated',lambda f:nav.append(f.url) if f==p.main_frame else None)
        p.goto(origin+'/lesson/?lang='+lang+'#board')
        q=p.locator;expect(q('#instruction')).to_be_visible()
        assert p.evaluate('ULPrivate.verifiedId')=='A'
        if case=='quota':p.evaluate('window.r02BlockBoard=true')
        def activate(l):
            if width<=768:l.tap()
            else:l.focus();l.press('Enter')
        q('#instruction').fill(MARK);activate(q('#time15'))
        if case=='active':activate(q('#timer'))
        if case=='project':activate(q('#expand'));expect(q('#d11Task')).to_have_text(MARK)
        if case=='language':
            with p.expect_navigation(wait_until='domcontentloaded'):activate(q('.lang-switch:visible').first)
            expect(q('html')).to_have_attribute('lang','kk' if lang=='ru' else 'ru')
            expect(q('#instruction')).to_have_value(MARK)
        t0=time.monotonic();given=0
        def advance(to):
            nonlocal given
            if wall:
                time.sleep(max(0,t0+to-time.monotonic()));p.wait_for_timeout(25)
            else:
                while given<to:
                    step=min(15,to-given);tick[0]=given+step
                    p.clock.fast_forward(step*1000);given+=step
                    p.wait_for_timeout(15)
                    if case in ('idle','active','project','language'):
                        until=time.monotonic()+4
                        while pending and time.monotonic()<until:p.wait_for_timeout(10)
                        assert not pending,('fixture transport incomplete before next page-clock step',timeline)
                        p.evaluate('''() => new Promise(resolve=>{const ch=new MessageChannel();
                            ch.port1.onmessage=()=>{ch.port1.close();ch.port2.close();resolve()};ch.port2.postMessage(1)})''')
            given=to
        def snap(t):
            d=p.evaluate("""()=>({mode:window.ULPrivate?.mode,owner:window.ULPrivate?.verifiedId||null,task:document.querySelector('#instruction')?.value,
                clock:document.querySelector('#clock')?.textContent,intervals:window.r02Intervals?.(),shown:document.querySelector('#d11Task')?.textContent,
                status:document.querySelector('#boardDraftState')?.textContent||null,
                hidden:getComputedStyle(document.documentElement).visibility==='hidden',
                commonLocal:[...Object.values(localStorage)].some(v=>v.includes('DEMO_15_MIN'))})""")
            print(json.dumps({'case':case,'time':t,'wall':wall,'lang':lang,'viewport':[width,height],'authReads':state['reads'],'navigations':len(nav),**d},ensure_ascii=False),flush=True);return d
        def ready():
            p.wait_for_function("!!document.querySelector('#instruction') && !['pending','revoked'].includes(window.ULPrivate?.mode)",timeout=8000)
        if case in ('idle','active','project','language'):
            all_d=[]
            for t in (2,895,905,2700):
                advance(t);ready();d=snap(t);all_d.append(d)
            if os.getenv('R02_TRACE'):print('mock HTTP event order',case,timeline,flush=True)
            assert all(d['mode']=='verified' and d['owner']=='A' and d['task']==MARK and not d['hidden'] and not d['commonLocal'] for d in all_d), ('visible verified-A text changed',timeline)
            assert all(d['intervals']==int(case=='active' and i<2) for i,d in enumerate(all_d)),'timer count'
            if case=='active':
                assert all_d[0]['clock'].startswith('14:') and all_d[1]['clock'].startswith('00:')
                assert all(d['clock'] in ('Время!','Уақыт!') for d in all_d[2:]),'clock not expired'
            else:assert all(d['clock']=='15:00' for d in all_d),'stopped preset changed'
            if case=='project':assert all(d['shown']==MARK for d in all_d),'projection content'
            assert state['reads']>=4,'no independent identity renewals before 45 minutes'
        elif case=='jump':
            # One suspended-tab sized step can outrun the asynchronous renew reply.
            p.clock.fast_forward(905000)
            ready();d=snap(905)
            assert d['owner']=='A' and d['task']==MARK and d['clock']=='15:00' and d['intervals']==0 and state['reads']>=2
        elif case in ('rotate','logout','proofreturned'):
            advance(2);n=state['reads']
            if case=='rotate':
                control.evaluate('''()=>{const s=JSON.parse(localStorage.getItem('teacher-session'));
                s.access_token='fixture-A2';localStorage.setItem('teacher-session',JSON.stringify(s))}''')
            elif case=='logout':
                p.evaluate('ULFilesExit()') # normal profile signout routine
                p.wait_for_function("window.ULPrivate?.mode==='temporary' && !!document.querySelector('#instruction')")
                assert not q('#instruction').input_value()
                session('A')
            else:
                state['auth']='unreachable';advance(915);ready();d=snap(915)
                assert not d['owner'] and not d['task']
                state['auth']='ok';p.reload(wait_until='domcontentloaded')
            for _ in range(60):
                if state['reads']>n and p.evaluate("window.ULPrivate?.mode==='verified' && !!document.querySelector('#instruction')"):break
                p.wait_for_timeout(50)
            ready();d=snap('new-binding');assert d['owner']=='A' and not d['task'] and state['reads']>n
        elif case=='quota-last':
            advance(2);p.evaluate('window.r02BlockBoard=true');q('#instruction').fill(MARK+'_NEW')
            d=snap(2);assert d['task']==MARK+'_NEW' and d['status'] and ('не сохран' in d['status'].lower() or 'сақталмады' in d['status'].lower())
            with p.expect_download() as info:activate(q('#downloadBoardText'))
            assert Path(info.value.path()).read_bytes()==(MARK+'_NEW').encode('utf-8')
            p.reload(wait_until='domcontentloaded');ready();d=snap('reload');assert d['task']==MARK and d['owner']=='A'
            assert any(x in d['status'] for x in ('последний сохранённый','соңғы сақталған')),'last-good origin not announced'
        elif case=='reload':
            advance(2);p.reload(wait_until='domcontentloaded');ready();d=snap(2)
            assert d['owner']=='A' and d['task']==MARK and d['clock']=='15:00' and d['intervals']==0 and not d['commonLocal']
            assert state['reads']>=2,'same owner did not receive a fresh confirmation'
        elif case in ('B','guest'):
            # Observe the first frame after the normal auth storage event and every frame in
            # subsequent documents. No calls to the app's guard; the observer cannot fix it.
            monitor='''(()=>{function observe(){const b=document.documentElement;if(!b)return;
            if(sessionStorage.r02Transition==='yes' && getComputedStyle(b).visibility!=='hidden'){
              const field=document.querySelector('#instruction');const proj=document.querySelector('#d11Task');
              if((field?.getClientRects().length && field.value==='DEMO_15_MIN') ||
                 (proj?.getClientRects().length && proj.textContent.includes('DEMO_15_MIN')))sessionStorage.r02UnexpectedFrame='yes';
            }requestAnimationFrame(observe)}
            addEventListener('storage',e=>{if(e.key==='teacher-session')sessionStorage.r02Transition='yes'});
            requestAnimationFrame(observe)})()'''
            p.add_init_script(monitor);p.evaluate(monitor)
            advance(10);session('B' if case=='B' else None)
            p.wait_for_function("u=>window.ULPrivate?.verifiedId===u && !!document.querySelector('#instruction') && window.ULPrivate.mode!=='revoked'",arg='B' if case=='B' else None)
            ready();d=snap(10)
            p.clock.run_for(35)
            assert not p.evaluate("sessionStorage.r02UnexpectedFrame"),'unexpected board content in a sampled animation frame'
            assert d['task']=='' and not d['shown'] and d['clock']=='05:00' and not d['commonLocal'], 'board not neutral'
        elif case=='school':
            advance(895);d=snap(895)
            assert d['owner']=='A' and d['mode']=='temporary' and d['task']==MARK
            advance(915);ready();d=snap(915)
            assert not d['owner'] and d['task']=='' and d['clock']=='05:00' and d['intervals']==0
            assert not p.evaluate("sessionStorage.getItem('teacher-session')"),'school session did not lock'
        elif case=='unreachable':
            state['auth']='unreachable';advance(895);d=snap(895)
            assert d['owner']=='A' and d['task']==MARK and d['status'] and ('Скачайте текст сейчас.' in d['status'] or 'Мәтінді қазір жүктеңіз.' in d['status']), 'near-expiry warning missing'
            with p.expect_download() as info:activate(q('#downloadBoardText'))
            dl=info.value
            assert dl.suggested_filename=='lesson-task.txt' and Path(dl.path()).read_bytes()==MARK.encode()
            advance(915);ready();d=snap(915);assert not d['owner'] and not d['task'],'unverified connection still exposes draft'
        elif case=='denied':
            state['auth']='denied';advance(905);ready();d=snap(905)
            assert not d['owner'] and d['task']=='' and not d['commonLocal']
        elif case=='offline':
            advance(2);c.set_offline(True)
            # Keep static files on the synthetic server for a subsequent document only.
            # Fail closed immediately, whether reloading a neutral page or Chromium's offline page.
            p.wait_for_function("((document.querySelector('#instruction')?.value||'')!=='DEMO_15_MIN' || document.documentElement.style.visibility==='hidden')")
            if p.locator('#instruction').is_visible():
                assert p.locator('#instruction').input_value()==''
                assert p.evaluate("!window.ULPrivate?.verifiedId")
            print('PASS offline: verified contents hidden or cleared; no school data used',flush=True)
        elif case=='layout':
            expect(q('#boardDraftState')).to_be_visible();expect(q('#downloadBoardText')).to_be_enabled()
            assert (MARK in q('#d06Task').inner_text())
            geo=p.evaluate('''()=>{const el=id=>document.getElementById(id);
            const rect=id=>{const e=el(id),r=e.getBoundingClientRect();return [r.left,r.right,r.width,r.height,e.scrollWidth,e.clientWidth]};
            return {viewport:innerWidth, page:document.documentElement.scrollWidth,
                    status:rect('boardDraftState'), button:rect('downloadBoardText'), field:rect('instruction')}}''')
            for key in ('button','status','field'):
                left,right,w,h,*_=geo[key];assert min(w,h)>0 and left>=-1 and right<=width+1, geo
            assert geo['page']<=width+1,geo
            print('layout',lang,geo,flush=True)
            activate(q('#expand'));expect(q('#d11Task')).to_have_text(MARK);expect(q('#d11Task')).to_be_visible()
            assert not q('#boardDraftState').is_visible() and not q('#downloadBoardText').is_visible(),'teacher status/control in projection'
        elif case=='quota':
            advance(2);d=snap(2);assert d['task']==MARK and not d['commonLocal']
            assert d['status'] and ('не сохран' in d['status'].lower() or 'не удалось' in d['status'].lower() or 'сақталмады' in d['status'].lower()), 'quota warning not visible'
            with p.expect_download() as info:activate(q('#downloadBoardText'))
            assert Path(info.value.path()).read_bytes()==MARK.encode('utf-8')
        else:raise ValueError(case)
    finally:c.close()

if __name__=='__main__':
    srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Static,directory=str(ROOT)))
    Thread(target=srv.serve_forever,daemon=True).start();failed=[]
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch(headless=True,executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-background-networking'])
            for case in os.environ.get('R02_CASES',','.join(CASES)).split(','):
                try:run(b,'http://127.0.0.1:'+str(srv.server_port),case)
                except Exception as e:failed.append(case);print('FAIL',case,str(e),flush=True)
                else:print('PASS',case,flush=True)
            b.close()
    finally:srv.shutdown();srv.server_close()
    if failed:sys.exit('Failed cases: '+','.join(failed))
