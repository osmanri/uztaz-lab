"""U03: ordinary same-tab opens; filtered Back and native page return, tabs, profiles and prepared offline."""
import os,re,tempfile,sys
from functools import partial
from http.server import ThreadingHTTPServer
from threading import Thread
from shutil import which
from urllib.request import urlopen
from urllib.error import URLError
from pathlib import Path
from runpy import run_path
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright
h=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))

def check(p,lang,offline):
    origin=p.url.split('/for-teachers/')[0];ctx=p.context; q=p.locator
    raw='  ТаЙмЕр  '; app='/app/countdown.html';catalog='/for-teachers/app/'
    card='.catalog-card[data-id="countdown"]'; open_card=card+' .catalog-card-actions a'
    def account(value):
        p.evaluate("uid=>localStorage.setItem('teacher-session',JSON.stringify({user:{id:uid},expires_at:Date.now()/1000+3600}))",value)
    def hit(el):
        if isinstance(el,str):el=q(el)
        if p.evaluate('navigator.maxTouchPoints>0'):el.tap()
        else:el.press('Enter')
    def filled():
        expect(q('#catalogSearchInput')).to_have_value(raw)
        expect(q('.catalog-chip[data-group=lesson]')).to_have_attribute('aria-pressed','true')
        expect(q('#catalogFormatSelect')).to_have_value('timer')
    def setup():
        hit('.catalog-chip[data-group=lesson]')
        q('#catalogMoreFilters, .catalog-more-filters').first.locator('summary').click()
        q('#catalogFormatSelect').select_option('timer')
        q('#catalogSearchInput').fill(raw)
    def launch(el=open_card):
        q(el).evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
        before=p.evaluate('scrollY'); assert before>30
        with p.expect_response(lambda r:r.request.resource_type=='document' and urlsplit(r.url).path==app) as res:hit(el)
        p.wait_for_url(re.compile(r'/app/countdown\.html$'));p.wait_for_load_state('domcontentloaded')
        if offline:assert res.value.from_service_worker
        expect(q('.ul-catalog-return')).to_be_visible()
        return before
    def returned(before):
        p.wait_for_url(re.compile('/for-teachers/app/?(?:[?#].*)?$'));filled()
        expect(q(open_card)).to_be_focused()
        p.wait_for_function('y=>Math.abs(scrollY-y)<=3',arg=before,timeout=4000)
        assert 'Таймер' not in p.url and 'q=' not in p.url
    if not offline:h['wait_for_cache'](p,[catalog,app])
    account('mock-u03-A')
    p.reload(wait_until='domcontentloaded')
    setup()
    if q(card+' .fav-btn').get_attribute('aria-pressed')=='true':hit(card+' .fav-btn')
    before=launch()
    resp=p.go_back(wait_until='domcontentloaded')
    if offline and resp is not None:assert resp.from_service_worker
    returned(before)
    # Another tab edits the real bookmark, not synthetic state injected into the result set.
    before=launch()
    other=ctx.new_page();other.goto(origin+catalog+'?lang='+lang,wait_until='domcontentloaded')
    expect(other.locator('#catalogSearchInput')).to_have_value('')
    other.locator('#catalogSearchInput').fill('таймер')
    other.locator(card+' .fav-btn').click();other.close()
    p.bring_to_front()
    hit('.ul-catalog-return');returned(before)
    expect(q(card+' .fav-btn')).to_have_attribute('aria-pressed','true')
    # Use favorites as an active filter; removing the target elsewhere must not re-display it.
    hit('.fav-filter');before=launch()
    other=ctx.new_page();other.goto(origin+catalog+'?lang='+lang,wait_until='domcontentloaded')
    other.locator('#catalogSearchInput').fill('таймер')
    other.locator(card+' .fav-btn').click();other.close();p.bring_to_front()
    hit('.ul-catalog-return')
    p.wait_for_url(re.compile('/for-teachers/app/?(?:[?#].*)?$')); filled()
    expect(q('.fav-filter')).to_have_attribute('aria-pressed','true')
    expect(q(open_card)).not_to_be_visible();expect(q('#catalogSearchInput')).to_be_focused()
    # New profile in the same tab may not inherit the first profile's entry/typed text.
    hit('#catalogResetBtn')
    if q('#catalogSearchInput').input_value()!=raw:
        hit('.catalog-chip[data-group=lesson]')
        if not q('.catalog-more-filters').evaluate('e=>e.open'):hit('.catalog-more-filters summary')
        q('#catalogFormatSelect').select_option('timer');q('#catalogSearchInput').fill(raw)
    launch()
    account('mock-u03-B');p.go_back(wait_until='domcontentloaded')
    expect(q('#catalogSearchInput')).to_have_value('');expect(q('.catalog-chip[data-group=all]')).to_have_attribute('aria-pressed','true')
    expect(q('#catalogFormatSelect')).to_have_value('all')
    # Source-independent deep link, including in a tab with previous catalog visits: fallback replaces the tool.
    p.goto(origin+app+'?lang='+lang,wait_until='domcontentloaded');expect(q('.ul-catalog-return')).to_be_visible()
    hit('.ul-catalog-return');p.wait_for_url(re.compile('/for-teachers/app/?(?:[?#].*)?$'))
    expect(q('#catalogSearchInput')).to_have_value('')
    assert not p.evaluate("navigation.entries().slice(-2).some(e=>new URL(e.url).pathname==='/app/countdown.html')") if p.evaluate('!!window.navigation') else True
    return 'same-tab Back/page return, exact query/filter/scroll/focus, live changed favorites, same-browser account switch, direct fallback; source='+('SW' if offline else 'online')

def main():
    chrome=os.getenv('CHROME') or which('chromium')
    failures=0
    with sync_playwright() as w,tempfile.TemporaryDirectory() as tmp:
        for lang in ('ru','kk'):
            for width in map(int,os.environ.get('TEST_WIDTHS','390,1280').split(',')):
                server=ThreadingHTTPServer(('127.0.0.1',0),partial(h['Quiet'],directory=str(h['ROOT'])))
                thread=Thread(target=server.serve_forever,daemon=True);thread.start()
                origin=f'http://127.0.0.1:{server.server_port}';profile=Path(tmp)/f'{lang}-{width}'
                try:
                    for offline in (False,True):
                        if offline:
                            server.shutdown();server.server_close();thread.join()
                            try:urlopen(origin+'/',timeout=1)
                            except (URLError,ConnectionError):pass
                            else:raise AssertionError('origin reachable before cold restart')
                        c=w.chromium.launch_persistent_context(profile,executable_path=chrome,args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],viewport={'width':width,'height':844},has_touch=width<=390,reduced_motion='reduce')
                        try:
                            c.set_offline(offline)
                            p=c.new_page();p.set_default_timeout(12000)
                            touched=[];p.on('pageerror',lambda e:touched.append(str(e)))
                            r=p.goto(origin+'/for-teachers/app/?lang='+lang,wait_until='domcontentloaded')
                            if offline:assert r.from_service_worker and not p.evaluate('navigator.onLine')
                            summary=check(p,lang,offline)
                            assert not touched,touched
                            print('PASS U03',lang,width,'cold origin CLOSED' if offline else 'online',summary,flush=True)
                        except Exception as exc:
                            failures+=1;print('FAIL U03',lang,width,offline,str(exc).split('Aria snapshot:')[0][:1200],flush=True)
                        finally:c.close()
                finally:
                    if thread.is_alive():server.shutdown();server.server_close();thread.join()
    return bool(failures)
if __name__=='__main__':sys.exit(main())
