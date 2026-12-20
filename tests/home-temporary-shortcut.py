"""D03 explicit temporary session hides the shortcut, including DOM href; records stay byte-identical."""
import json,os,socket,tempfile
from pathlib import Path
from threading import Thread
from runpy import run_path
from functools import partial
from playwright.sync_api import sync_playwright,expect
H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')));T=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
STORE=['ul_planner','ul_context','ul_recent_lessons_synthetic-personal']
def exercise(c,o,lang,cold):
    p=c.pages[0];q=p.locator;p.goto(o+'/?lang='+lang+'&phase='+('cold' if cold else 'warm'))
    if not cold:T['wait_for_cache'](p,['/'])
    p.evaluate("""()=>{const old={id:'old-synthetic-record',parts:{only:'SYNTHETIC-PRIVATE'},task:'bridge',date:'2026-01-20',grade:'7 Л',topic:'OLD-SYNTHETIC'};
    const mine={...old,id:'confirmed-synthetic-record',topic:'KNOWN-PERSONAL-SYNTHETIC',personalShortcut:true};
    localStorage.setItem('ul_planner',JSON.stringify([old,mine]));
    localStorage.setItem('ul_context',JSON.stringify({topic:'SYNTHETIC-DRAFT'}));
    localStorage.setItem('teacher-session',JSON.stringify({user:{id:'synthetic-personal'}}));
    localStorage.setItem('ul_recent_lessons_synthetic-personal',JSON.stringify([{id:mine.id,updated:1234567890123}]));
    sessionStorage.setItem('teacher-session',JSON.stringify({user:{id:'synthetic-temporary'}}));}""")
    snap=lambda:p.evaluate("keys=>keys.map(k=>localStorage.getItem(k))",STORE);original=snap();hint=q('#tdContinue')
    def hidden():
        expect(hint).to_be_hidden();assert hint.get_attribute('href') is None
        expect(q('#tdSample')).to_be_visible();expect(q('a[href*="#resume="]')).to_have_count(0)
        for token in ('SYNTHETIC-PRIVATE','old-synthetic-record','confirmed-synthetic-record','KNOWN-PERSONAL-SYNTHETIC','OLD-SYNTHETIC','SYNTHETIC-DRAFT'):
            assert token not in q('body').inner_text() and token not in q('main').aria_snapshot()
    r=p.goto(o+'/?lang='+lang+'&case=temporary-'+str(cold),wait_until='domcontentloaded')
    if cold:assert r.from_service_worker and r.headers.get('server-timing')=='ul-saved'
    hidden();assert snap()==original
    # Same displayed tab can return to a confirmed personal session or be restored from BFCache.
    p.evaluate("()=>{sessionStorage.removeItem('teacher-session');dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));}")
    expect(hint).to_be_visible();expect(hint).to_contain_text('KNOWN-PERSONAL-SYNTHETIC');expect(hint).to_have_attribute('href','/lesson#resume=confirmed-synthetic-record')
    assert snap()==original
    p.evaluate("()=>{sessionStorage.setItem('teacher-session','temporary-fixture');dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));}")
    hidden();assert snap()==original
    print('PASS D03',lang,'closed origin' if cold else 'warm','explicit temporary overrides personal+legacy+draft, no resume href/AX; confirmed personal returns, bytes unchanged',flush=True)
def run(w,l):
    with tempfile.TemporaryDirectory() as pf:
        s=H['Server'](('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])));th=Thread(target=s.serve_forever,daemon=True);th.start();o=f'http://127.0.0.1:{s.server_port}'
        try:
            c=H['open_ctx'](w,pf,l,390,False)
            try:exercise(c,o,l,False)
            finally:c.close()
        finally:s.shutdown();s.server_close();th.join()
        with socket.socket() as sk:assert sk.connect_ex(('127.0.0.1',s.server_port))!=0
        c=H['open_ctx'](w,pf,l,390,True)
        try:exercise(c,o,l,True)
        finally:c.close()
if __name__=='__main__':
    with sync_playwright() as w:
        for l in ('ru','kk'):run(w,l)
