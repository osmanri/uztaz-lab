"""R03/U05: real Home actions, board display, scope boundaries and offline restart.
CHROME=/path/to/chromium python3 tests/quick-board-timer-browser.py
Elapsed time is simulated by shifting Date.now() only (not actual OS sleep).
"""
import os,re,socket,tempfile,time
from urllib.parse import urlsplit
from functools import partial
from pathlib import Path
from shutil import which
from http.server import ThreadingHTTPServer
from threading import Thread
from runpy import run_path
from playwright.sync_api import sync_playwright,expect
H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')))
T=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
CLOCK='ul_board_timer_v1'
# Observe actual 150ms board intervals without changing their timing or callbacks.
INSTRUMENT="""(()=>{const real=Date.now,register=window.setInterval.bind(window),clear=window.clearInterval.bind(window),ids=new Set();
Date.now=()=>real()+Number(sessionStorage.getItem('u05-synthetic-shift')||0);
window.setInterval=(f,t,...args)=>{const id=register(f,t,...args);if(t===150)ids.add(id);return id};
window.clearInterval=id=>{ids.delete(id);return clear(id)};window.clockIntervals=()=>ids.size;})()"""


def verify(c,o,lang,w,cold):
    c.add_init_script(INSTRUMENT);p=c.pages[0];q=p.locator;p.set_default_timeout(12000);ru=lang=='ru'
    r=p.goto(o+'/?lang='+lang+('&case=cold' if cold else '&case=live'),wait_until='domcontentloaded')
    if cold:assert r.from_service_worker and r.headers.get('server-timing')=='ul-saved'
    else:T['wait_for_cache'](p,['/','/lesson/','/app/countdown.html'])
    expect(q('#tdBoardHint')).to_contain_text('3 минут')
    def activate(l):return l.tap() if w<700 else l.press('Enter')
    with p.expect_navigation(wait_until='domcontentloaded') as nav:activate(q('.td-run[href="/lesson#board"]'))  # tap 1
    assert nav.value.from_service_worker and (not cold or nav.value.headers.get('server-timing')=='ul-saved')
    quick=q('#quickThree');normal=q('#timer');clock=q('#clock')
    expect(quick).to_have_text('Старт на 3 минуты' if ru else '3 минутқа бастау')
    expect(normal).to_have_text(('Старт' if ru else 'Бастау')+' · 5 мин');assert p.evaluate('clockIntervals()')==0
    expect(clock).to_have_text('05:00')
    def seconds():
        a,b=clock.inner_text().split(':');return 60*int(a)+int(b)
    def stored(page=p):
        return page.evaluate('k=>JSON.parse(ULPrivate.session.getItem(k))',CLOCK)
    def no_global(page):
        # Do not read records that belong to another scope. This checks the
        # application's isolation, not secure erasure of an old tab epoch.
        return page.evaluate('''k=>sessionStorage.getItem(k)===null && localStorage.getItem(k)===null &&
            !Object.keys(localStorage).some(x=>x.endsWith(':'+k))''',CLOCK)
    def neutral(page):
        expect(page.locator('#clock')).to_have_text('05:00')
        expect(page.locator('#timer')).to_have_text(('Старт' if ru else 'Бастау')+' · 5 мин')
        expect(page.locator('#instruction')).to_have_value('')
        expect(page.locator('#note')).to_have_value('')
        assert page.evaluate('clockIntervals()')==0 and stored(page) is None and no_global(page)
    assert no_global(p) and stored() is None
    activate(quick)  # tap 2; no new page/dialog/timer engine
    expect(normal).to_have_text('Пауза' if ru else 'Кідірту')
    expect(quick).to_have_attribute('aria-disabled','true');assert p.evaluate('clockIntervals()')==1
    assert 175<=seconds()<=180,clock.inner_text()
    assert no_global(p)
    end=stored()['end'];assert stored()['minutes']==3 and set(stored())=={'minutes','left','end'}
    quick.evaluate('b=>{b.click();b.click()}');assert stored()['end']==end and p.evaluate('clockIntervals()')==1
    def shift(ms,visible=True):
        p.evaluate("""([ms,visible])=>{sessionStorage.setItem('u05-synthetic-shift',String(Number(sessionStorage.getItem('u05-synthetic-shift'))+ms));
            if(visible)document.dispatchEvent(new Event('visibilitychange'));}""",[ms,visible])
    task='U05 · Жарық жылдамдығы';note='U05 · Teacher draft'
    activate(q('#to-memory'));q('#note').fill(note);activate(q('#to-board'));q('#instruction').fill(task)
    def switch(target,phase):
        before=stored();button=q('.lang-switch:visible').first
        expect(button).to_be_visible()
        with p.expect_navigation(wait_until='domcontentloaded'):activate(button)
        expect(q('html')).to_have_attribute('lang',target)
        expect(quick).to_have_text('Старт на 3 минуты' if target=='ru' else '3 минутқа бастау')
        if phase=='running':
            label='Пауза' if target=='ru' else 'Кідірту'
        elif phase=='paused':
            label=('Продолжить' if target=='ru' else 'Жалғастыру')+' · '+clock.inner_text()
        else:
            label=('Старт' if target=='ru' else 'Бастау')+' · 3 мин'
        expect(normal).to_have_text(label)
        assert stored()['end']==before['end'] and stored()['minutes']==before['minutes']
        if phase=='running':
            assert p.evaluate('clockIntervals()')==1
            assert abs(seconds()-p.evaluate('end=>Math.ceil((end-Date.now())/1000)',before['end']))<=1
        else:
            assert p.evaluate('clockIntervals()')==0 and stored()['left']==before['left']
        expect(q('#instruction')).to_have_value(task);expect(q('#note')).to_have_value(note)
    def roundtrip(phase):
        switch('kk' if ru else 'ru',phase);switch(lang,phase)
    roundtrip('running')
    # Freeze the running renderer for actual wall time. After thaw the UI must
    # reconcile to the original deadline, without starting a second interval.
    before_freeze=seconds();cd=c.new_cdp_session(p)
    try:
        cd.send('Page.setWebLifecycleState',{'state':'frozen'})
        time.sleep(2.2)
    finally:
        cd.send('Page.setWebLifecycleState',{'state':'active'});cd.detach()
    p.wait_for_function("""old=>{const [m,s]=document.querySelector('#clock').textContent.split(':').map(Number);
        return m*60+s<=old-2}""",arg=before_freeze,timeout=3500)
    assert abs(seconds()-p.evaluate('end=>Math.ceil((end-Date.now())/1000)',end))<=1 and p.evaluate('clockIntervals()')==1
    before_skip=seconds();shift(65000)
    assert 63<=before_skip-seconds()<=67
    assert abs(seconds()-p.evaluate('end=>Math.ceil((end-Date.now())/1000)',end))<=1
    activate(normal);rest=seconds();assert 70<=rest<=115 and p.evaluate('clockIntervals()')==0
    expect(quick).to_have_attribute('aria-disabled','false')
    roundtrip('paused');assert seconds()==rest
    another=c.new_page();another.goto(o+'/app/countdown.html?lang='+lang,wait_until='domcontentloaded')
    assert no_global(another) and stored(another) is None
    expect(another.locator('#btnMainAction')).to_be_visible()
    another.locator('.preset-pill').filter(has_text=re.compile('^3 ')).first.click()
    assert int(another.locator('#inputMinutes').input_value())==3  # original standalone presets remain usable
    # Freeze the board while the standalone tool is foregrounded. Use a
    # controllable time shift for elapsed time; this is not a hardware suspend.
    another.bring_to_front()
    cd=c.new_cdp_session(p)
    cd.send('Page.setWebLifecycleState',{'state':'frozen'})
    cd.send('Page.setWebLifecycleState',{'state':'active'})
    cd.detach();another.close();p.bring_to_front()
    shift(3600000);assert seconds()==rest
    p.reload(wait_until='domcontentloaded');expect(normal).to_have_text(('Продолжить' if ru else 'Жалғастыру')+' · '+clock.inner_text())
    assert seconds()==rest and p.evaluate('clockIntervals()')==0
    activate(normal);runningEnd=stored()['end'];shift(18000,False);p.reload(wait_until='domcontentloaded')
    expect(normal).to_have_text('Пауза' if ru else 'Кідірту')
    assert rest-21<=seconds()<=rest-17 and stored()['end']==runningEnd and p.evaluate('clockIntervals()')==1
    # No callbacks while asleep are needed: restoring visibility reconciles the wall clock.
    shift(600000);expect(clock).to_have_text('Время!' if ru else 'Уақыт!')
    assert stored()['end']==0 and p.evaluate('clockIntervals()')==0
    q('#instruction').fill(task);roundtrip('expired');expect(clock).to_have_text('Время!' if ru else 'Уақыт!')
    p.reload(wait_until='domcontentloaded');expect(clock).to_have_text('Время!' if ru else 'Уақыт!')
    assert no_global(p)
    # A distinct board tab must never inherit the previous clock or editor.
    sibling=c.new_page()
    sibling.goto(o+'/lesson/?lang='+lang+'#board',wait_until='domcontentloaded')
    neutral(sibling);sibling.close();p.bring_to_front()
    # Sign out through the application's own non-destructive confirmation,
    # while a running interval and visible task make a false pass detectable.
    q('#instruction').fill(task);activate(quick)
    expect(normal).to_have_text('Пауза' if ru else 'Кідірту')
    assert 175<=seconds()<=180 and p.evaluate('clockIntervals()')==1
    epoch=p.evaluate('ULPrivate.scopeId()');assert epoch
    activate(q('[data-profile]:visible').first);activate(q('#pfLogout'))
    confirm=q('dialog.ui-sheet[open]').get_by_role('button',name='Выйти из аккаунта' if ru else 'Аккаунттан шығу',exact=True)
    with p.expect_navigation(wait_until='domcontentloaded'):activate(confirm)
    p.wait_for_function("old=>window.ULPrivate?.mode==='temporary' && ULPrivate.scopeId()!==old && !!document.querySelector('#quickThree')",arg=epoch)
    neutral(p)
    # Close an actual *running* board (not merely a neutral post-exit page).
    q('#instruction').fill(task);activate(quick)
    expect(normal).to_have_text('Пауза' if ru else 'Кідірту')
    assert p.evaluate('clockIntervals()')==1 and stored()['end']>0
    other=c.new_page();p.close()
    other.goto(o+'/lesson/?lang='+lang+'#board',wait_until='domcontentloaded');neutral(other)
    print('PASS U05',lang,w,'physically closed cold' if cold else 'warm', '2 actions; visible time, one interval, standalone and new tab, RU/KK switches, pause/reload/elapsed, profile exit and close/reopen neutral, no shared record',flush=True)


def owner_transition(w,o,lang,width):
    # Auth is intercepted in a new local-only context: these are toy identities.
    # Offline anonymous launch is tested separately by verify() with the origin stopped.
    browser=w.chromium.launch(executable_path=os.environ.get('CHROME') or which('chromium'),
        args=['--no-sandbox','--disable-background-networking','--no-proxy-server',
              '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
    try:
        c=browser.new_context(service_workers='block',viewport={'width':width,'height':844},has_touch=width<700)
        def route(r):
            u=urlsplit(r.request.url)
            if r.request.url.startswith(o+'/'):return r.continue_()
            if u.hostname=='jsxloooowamqgmclhjos.supabase.co' and u.path in ('/auth/v1/user','/auth/v1/logout'):
                headers={'Access-Control-Allow-Origin':o,'Access-Control-Allow-Headers':'apikey, authorization','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}
                if r.request.method=='OPTIONS':return r.fulfill(status=204,headers=headers)
                uid={'Bearer fixture-R03-A':'R03-A','Bearer fixture-R03-B':'R03-B'}.get(r.request.headers.get('authorization'))
                return r.fulfill(status=200 if uid else 401,json={'id':uid},headers=headers)
            return r.abort()
        c.route('**/*',route);c.add_init_script(INSTRUMENT)
        ctl=c.new_page();ctl.goto(o+'/robots.txt')
        def identity(uid):
            ctl.evaluate("s=>localStorage.setItem('teacher-session',JSON.stringify(s))",
                {'user':{'id':uid},'access_token':'fixture-'+uid,'expires_at':int(time.time())+7200})
        identity('R03-A')
        p=c.new_page();q=p.locator;p.goto(o+'/lesson/?lang='+lang+'#board',wait_until='domcontentloaded')
        p.wait_for_function("window.ULPrivate?.verifiedId==='R03-A'")
        task='R03 · '+lang+' · A'
        q('#instruction').fill(task)
        def act(l):l.tap() if width<700 else l.press('Enter')
        act(q('#quickThree'));expect(q('#timer')).to_have_text('Пауза' if lang=='ru' else 'Кідірту')
        expect(q('#clock')).to_have_text(re.compile(r'^(03:00|02:5[0-9])$'))
        assert p.evaluate('clockIntervals()')==1
        act(q('[data-profile]:visible').first);act(q('#pfLogout'))
        confirm=q('dialog.ui-sheet[open]').get_by_role('button',name='Выйти из аккаунта' if lang=='ru' else 'Аккаунттан шығу',exact=True)
        with p.expect_navigation(wait_until='domcontentloaded'):act(confirm)
        def clean(mode,uid):
            p.wait_for_function("([m,id])=>window.ULPrivate?.mode===m && ULPrivate.verifiedId===id && !!document.querySelector('#quickThree')",arg=[mode,uid])
            expect(q('#clock')).to_have_text('05:00');expect(q('#instruction')).to_have_value('')
            expect(q('#timer')).to_have_text(('Старт' if lang=='ru' else 'Бастау')+' · 5 мин')
            assert p.evaluate("k=>clockIntervals()===0 && ULPrivate.session.getItem(k)===null && sessionStorage.getItem(k)===null && !Object.keys(localStorage).some(x=>x===k||x.endsWith(':'+k))",CLOCK)
        clean('temporary',None)
        with p.expect_navigation(wait_until='domcontentloaded'):identity('R03-B')
        clean('verified','R03-B')
        print('PASS R03 owner',lang,width,'verified A running → confirmed logout → guest → verified B, both neutral',flush=True)
    finally:browser.close()


def run(w,lang,width):
    with tempfile.TemporaryDirectory() as pf:
        srv=ThreadingHTTPServer(('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])))
        th=Thread(target=srv.serve_forever,daemon=True);th.start();o=f'http://127.0.0.1:{srv.server_port}'
        try:
            c=H['open_ctx'](w,pf,lang,width,False)
            try:verify(c,o,lang,width,False)
            finally:c.close()
            owner_transition(w,o,lang,width)
        finally:srv.shutdown();srv.server_close();th.join()
        with socket.socket() as sock:assert sock.connect_ex(('127.0.0.1',srv.server_port))!=0
        c=H['open_ctx'](w,pf,lang,width,True)
        try:verify(c,o,lang,width,True)
        finally:c.close()


if __name__=='__main__':
    with sync_playwright() as w:
        for lang in os.environ.get('TEST_LANGS','ru,kk').split(','):
            for width in map(int,os.environ.get('TEST_WIDTHS','320,390,1280').split(',')):run(w,lang,width)
