"""U05: real Home actions, same board clock across pause, tab and reload.
Elapsed time is simulated by shifting Date.now() only (not actual OS sleep).
"""
import json,os,re,socket,tempfile
from functools import partial
from pathlib import Path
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
    expect(normal).to_have_text('Старт' if ru else 'Бастау');assert p.evaluate('clockIntervals()')==0
    activate(quick)  # tap 2; no new page/dialog/timer engine
    expect(normal).to_have_text('Пауза' if ru else 'Кідірту')
    expect(quick).to_have_attribute('aria-disabled','true');assert p.evaluate('clockIntervals()')==1
    stored=lambda:p.evaluate('k=>JSON.parse(sessionStorage.getItem(k))',CLOCK)
    end=stored()['end'];assert stored()['minutes']==3 and set(stored())=={'minutes','left','end'}
    quick.evaluate('b=>{b.click();b.click()}');assert stored()['end']==end and p.evaluate('clockIntervals()')==1
    def shift(ms,visible=True):
        p.evaluate("""([ms,visible])=>{sessionStorage.setItem('u05-synthetic-shift',String(Number(sessionStorage.getItem('u05-synthetic-shift'))+ms));
            if(visible)document.dispatchEvent(new Event('visibilitychange'));}""",[ms,visible])
    def seconds():
        a,b=clock.inner_text().split(':');return 60*int(a)+int(b)
    task='U05 · Жарық жылдамдығы';note='U05 · Teacher draft'
    activate(q('#to-memory'));q('#note').fill(note);activate(q('#to-board'));q('#instruction').fill(task)
    def switch(target,phase):
        before=stored();button=q('.lang-switch:visible').first
        expect(button).to_be_visible()
        with p.expect_navigation(wait_until='domcontentloaded'):activate(button)
        expect(q('html')).to_have_attribute('lang',target)
        expect(quick).to_have_text('Старт на 3 минуты' if target=='ru' else '3 минутқа бастау')
        expect(normal).to_have_text((('Пауза' if target=='ru' else 'Кідірту') if phase=='running' else ('Старт' if target=='ru' else 'Бастау')))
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
    shift(65000);assert abs(seconds()-p.evaluate('end=>Math.ceil((end-Date.now())/1000)',end))<=1
    activate(normal);rest=seconds();assert 70<=rest<=115 and p.evaluate('clockIntervals()')==0
    expect(quick).to_have_attribute('aria-disabled','false')
    roundtrip('paused');assert seconds()==rest
    another=c.new_page();another.goto(o+'/app/countdown.html?lang='+lang,wait_until='domcontentloaded')
    assert not another.evaluate('k=>sessionStorage.getItem(k)',CLOCK)
    expect(another.locator('#btnMainAction')).to_be_visible()
    another.locator('.preset-pill').filter(has_text=re.compile('^3 ')).first.click()
    assert int(another.locator('#inputMinutes').input_value())==3  # original standalone presets remain usable
    another.close();p.bring_to_front();shift(3600000);assert seconds()==rest
    p.reload(wait_until='domcontentloaded');expect(normal).to_have_text('Старт' if ru else 'Бастау')
    assert seconds()==rest and p.evaluate('clockIntervals()')==0
    activate(normal);runningEnd=stored()['end'];shift(18000,False);p.reload(wait_until='domcontentloaded')
    expect(normal).to_have_text('Пауза' if ru else 'Кідірту')
    assert rest-21<=seconds()<=rest-17 and stored()['end']==runningEnd and p.evaluate('clockIntervals()')==1
    # No callbacks while asleep are needed: restoring visibility reconciles the wall clock.
    shift(600000);expect(clock).to_have_text('Время!' if ru else 'Уақыт!')
    assert stored()['end']==0 and p.evaluate('clockIntervals()')==0
    q('#instruction').fill(task);roundtrip('expired');expect(clock).to_have_text('Время!' if ru else 'Уақыт!')
    p.reload(wait_until='domcontentloaded');expect(clock).to_have_text('Время!' if ru else 'Уақыт!')
    assert not p.evaluate('k=>localStorage.getItem(k)',CLOCK)
    p.evaluate("window.dispatchEvent(new Event('teacher-exit'))")
    assert stored() is None and p.evaluate('clockIntervals()')==0
    print('PASS U05',lang,w,'physically closed cold' if cold else 'warm', '2 actions, double start ignored, one interval, independent advanced preset, round-trip header language while running/paused/expired, draft, pause/reload/elapsed/accessibility',flush=True)


def run(w,lang,width):
    with tempfile.TemporaryDirectory() as pf:
        srv=ThreadingHTTPServer(('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])))
        th=Thread(target=srv.serve_forever,daemon=True);th.start();o=f'http://127.0.0.1:{srv.server_port}'
        try:
            c=H['open_ctx'](w,pf,lang,width,False)
            try:verify(c,o,lang,width,False)
            finally:c.close()
        finally:srv.shutdown();srv.server_close();th.join()
        with socket.socket() as sock:assert sock.connect_ex(('127.0.0.1',srv.server_port))!=0
        c=H['open_ctx'](w,pf,lang,width,True)
        try:verify(c,o,lang,width,True)
        finally:c.close()


if __name__=='__main__':
    with sync_playwright() as w:
        for lang in ('ru','kk'):
            for width in map(int,os.environ.get('TEST_WIDTHS','320,390,1280').split(',')):run(w,lang,width)
