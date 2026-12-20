"""U03: two genuinely independent Chromium profiles, deep links, guide, pagination, BFCache probe and fallback without Navigation API."""
import os,tempfile
from pathlib import Path
from functools import partial
from threading import Thread
from shutil import which
from http.server import ThreadingHTTPServer
from runpy import run_path
from playwright.sync_api import expect,sync_playwright
H=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
def run():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])))
    Thread(target=server.serve_forever,daemon=True).start()
    origin=f'http://127.0.0.1:{server.server_port}'
    try:
        with sync_playwright() as w,tempfile.TemporaryDirectory() as base:
            def profile(name,legacy=False):
                c=w.chromium.launch_persistent_context(str(Path(base)/name),executable_path=os.getenv('CHROME') or which('chromium'),args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],ignore_default_args=['--disable-back-forward-cache'],reduced_motion='reduce',service_workers='block')
                c.add_init_script("window.addEventListener('pageshow',e=>window.restoredFromBF=e.persisted)")
                if legacy:c.add_init_script("Object.defineProperty(window,'navigation',{configurable:true,value:undefined})")
                return c
            a=profile('A');b=profile('B',True)
            try:
                pa=a.new_page();pb=b.new_page();catalog=origin+'/for-teachers/app/';card='.catalog-card[data-id=countdown]'
                pa.goto(catalog+'?lang=ru&q=seed',wait_until='domcontentloaded')
                pa.fill('#catalogSearchInput','  ТаЙмЕр  ')
                assert 'q=' not in pa.url
                pa.locator(card+' .fav-btn').click()
                pa.locator(card+' .catalog-card-actions a').click()
                expect(pa.locator('.ul-catalog-return')).to_be_visible()
                # No transferred storage: independent B has no A result, even via an identical tool URL.
                pb.goto(pa.url,wait_until='domcontentloaded');pb.locator('.ul-catalog-return').click()
                expect(pb.locator('#catalogSearchInput')).to_have_value('')
                expect(pb.locator(card+' .fav-btn')).to_have_attribute('aria-pressed','false')
                pa.go_back(wait_until='domcontentloaded')
                expect(pa.locator(card+' .catalog-card-actions a')).to_be_focused()
                expect(pa.locator('#catalogSearchInput')).to_have_value('  ТаЙмЕр  ')
                expect(pa.locator(card+' .fav-btn')).to_have_attribute('aria-pressed','true')
                bf=pa.evaluate('window.restoredFromBF===true')
                # Fallback needs no browser Navigation API and never reopens the tool in a loop.
                pb.goto(catalog+'?lang=kk',wait_until='domcontentloaded')
                pb.locator('.find-more').click()
                cards=pb.locator('#catalogGrid .catalog-card:not(.is-hidden)')
                assert cards.count()==18
                target=cards.nth(15);ident=target.get_attribute('data-id')
                guide=target.locator('.btn-how-it-works');guide.scroll_into_view_if_needed();guide.click()
                pb.locator('#modalAppLaunchBtn').click();pb.locator('.ul-catalog-return').click()
                restored=pb.locator('.catalog-card[data-id="'+ident+'"] .catalog-card-actions a')
                expect(restored).to_be_focused();assert cards.count()==18
                expect(pb.locator('#appGuideModal')).not_to_be_visible()
                # Forward and Back over the same entry preserve the origin in native history, including BFCache if available.
                pa.go_forward(wait_until='commit');pa.go_back(wait_until='commit')
                expect(pa.locator(card+' .catalog-card-actions a')).to_be_focused()
                print('PASS distinct profiles and favorites, no typed search in URL; fallback/guide/18 cards; native Back/Forward; BFCache pageshow.persisted='+str(bf),flush=True)
            finally:a.close();b.close()
    finally:server.shutdown();server.server_close()
if __name__=='__main__':run()
