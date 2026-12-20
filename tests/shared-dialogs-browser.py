"""D08: real guide, profile, invalid code and stacked signout sheet. No credentials or external requests."""
import os,sys,tempfile
from pathlib import Path
from shutil import which
from runpy import run_path
from threading import Thread
from functools import partial
from http.server import ThreadingHTTPServer
from urllib.request import urlopen
from urllib.error import URLError
from playwright.sync_api import expect,sync_playwright
H=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))

def check(p,lang,offline):
    q=p.locator
    mobile=p.evaluate('navigator.maxTouchPoints>0')
    def hit(x):
        if mobile:x.tap()
        else:x.press('Enter')
    def outside(x,y):
        if mobile:p.touchscreen.tap(x,y)
        else:p.mouse.click(x,y)
    query=q('#catalogSearchInput');query.fill('таймер')
    guide=q('.catalog-card[data-id=countdown] .btn-how-it-works');guide.scroll_into_view_if_needed()
    hit(guide);panel=q('#appGuideModal')
    expect(panel).to_be_visible();expect(panel.locator('.app-guide-close')).to_be_focused()
    assert panel.evaluate("d=>d.matches(':modal') && d.contains(document.activeElement)")
    assert p.evaluate("getComputedStyle(document.documentElement).overflowY==='hidden'")
    for key in ['Tab','Tab','Shift+Tab','Shift+Tab']:
        p.keyboard.press(key)
        assert p.evaluate("!document.activeElement.closest('.catalog-card,.site-header')")
    p.keyboard.press('Escape');expect(panel).not_to_be_visible();expect(guide).to_be_focused()
    old_y=p.evaluate('scrollY');p.evaluate("""window.dialogUnderClicks=0; document.addEventListener('click',e=>{
      if(!e.target.closest('dialog') && !e.target.closest('.btn-how-it-works,[data-profile]'))window.dialogUnderClicks++;
    });""")
    hit(guide)
    box=panel.locator('.app-guide-dialog').bounding_box()
    assert box and box['x']>2
    outside(2,max(5,box['y']+8));expect(panel).not_to_be_visible();expect(guide).to_be_focused()
    assert abs(p.evaluate('scrollY')-old_y)<3 and p.evaluate('dialogUnderClicks')==0
    profile=q('[data-profile]:visible').first;hit(profile)
    d=q('dialog.profile:not(.ui-sheet)');expect(d).to_be_visible()
    expect(d.locator('.profile-close')).to_be_focused()
    hit(q('details:has(#pfCode) > summary'))
    code=q('#pfCode');code.fill('mock-d08-not-a-real-code')
    original=p.viewport_size
    p.set_viewport_size({'width':original['width'],'height':430});code.focus()
    code.scroll_into_view_if_needed()
    rect=code.bounding_box();assert rect and rect['y']>=0 and rect['y']+rect['height']<=431
    hit(q('#pfCheck'))
    expect(q('#pfStatus')).to_have_class(__import__('re').compile(r'\b(err|warn)\b'))
    expect(q('#pfStatus')).to_have_attribute('role','status')
    expect(q('#pfStatus')).not_to_be_empty();expect(code).to_have_value('mock-d08-not-a-real-code')
    expect(code).to_have_attribute('aria-describedby','pfStatus')
    p.set_viewport_size(original)
    signout=q('#pfLogout');hit(signout)
    sheet=q('dialog.ui-sheet');expect(sheet).to_be_visible()
    expect(sheet.locator('.ui-rows button').first).to_be_focused()
    assert not sheet.locator('.ui-rows button').first.evaluate("b=>b.hasAttribute('data-danger')")
    hit(sheet.locator('.ui-rows button').first);expect(sheet).not_to_be_visible();expect(signout).to_be_focused()
    expect(d).to_be_visible();expect(code).to_have_value('mock-d08-not-a-real-code')
    hit(signout);p.keyboard.press('Escape');expect(sheet).not_to_be_visible();expect(signout).to_be_focused()
    # Close the outer profile via its actual backdrop; nothing behind it should activate.
    outside(2,2);expect(d).not_to_be_visible();expect(profile).to_be_focused()
    assert p.evaluate('dialogUnderClicks')==0
    return 'guide modal focus/Esc/outside, no click-through or scroll jump; reduced viewport input retained and announced status; stacked Cancel/Esc focus restored'

def main():
    failures=[]
    with sync_playwright() as w,tempfile.TemporaryDirectory() as tmp:
        for lang in ('ru','kk'):
            for width in map(int,os.environ.get('TEST_WIDTHS','390,1280').split(',')):
                srv=ThreadingHTTPServer(('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])))
                t=Thread(target=srv.serve_forever,daemon=True);t.start();origin=f'http://127.0.0.1:{srv.server_port}'
                try:
                    for offline in (False,True):
                        if offline:
                            srv.shutdown();srv.server_close();t.join()
                            try:urlopen(origin,timeout=1)
                            except (URLError,ConnectionError):pass
                            else:raise AssertionError('origin reachable')
                        c=w.chromium.launch_persistent_context(Path(tmp)/f'{lang}{width}',executable_path=os.getenv('CHROME') or which('chromium'),args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],viewport={'width':width,'height':844},has_touch=width<=390,reduced_motion='reduce')
                        try:
                            if not offline:c.route('**/api/verify',lambda r:r.fulfill(json={'valid':False}))
                            c.set_offline(offline);p=c.new_page();p.set_default_timeout(9000);errs=[];p.on('pageerror',lambda e:errs.append(str(e)))
                            r=p.goto(origin+'/for-teachers/app/?lang='+lang,wait_until='domcontentloaded')
                            if offline:assert r.from_service_worker and not p.evaluate('navigator.onLine')
                            if not offline:H['wait_for_cache'](p,['/for-teachers/app/'])
                            result=check(p,lang,offline)
                            assert not errs,errs
                            print('PASS D08',lang,width,'cold origin CLOSED' if offline else 'online',result,flush=True)
                        except Exception as e:
                            failures.append((lang,width,offline));print('FAIL D08',lang,width,offline,str(e).split('Aria snapshot:')[0][:1300],flush=True)
                        finally:c.close()
                finally:
                    if t.is_alive():srv.shutdown();srv.server_close();t.join()
    return bool(failures)
if __name__=='__main__':sys.exit(main())
