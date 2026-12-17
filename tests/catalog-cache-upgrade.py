"""Scoped U03 two-build experiment. Supply an unmodified prepared pre-U03 tree via --old.
Switch a local server from the old tree to the current tree on the same origin/profile;
then stop the server, reopen the browser and exercise the upgraded catalog.
"""
import argparse,hashlib,os,tempfile
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from runpy import run_path
from shutil import which
from threading import Thread
from urllib.error import URLError
from urllib.request import urlopen
from playwright.sync_api import expect,sync_playwright

def main(old, new):
    h=run_path(str(new/'tests/timeline-and-map-browser.py'));b=run_path(str(old/'tests/timeline-and-map-browser.py'))
    class Handler(h['Quiet']):
        def __init__(self,*a,**kw):super().__init__(*a,directory=str(a[2].tree),**kw)
    srv=ThreadingHTTPServer(('127.0.0.1',0),Handler);srv.tree=old
    thread=Thread(target=srv.serve_forever,daemon=True);thread.start()
    origin=f'http://127.0.0.1:{srv.server_port}'
    cat='/for-teachers/app/';tool='/app/countdown.html'
    old_urls=['/assets/js/brand.js?v=27','/assets/js/fav.js?v=8','/assets/css/tool-brand.css?v=1']
    new_urls=['/assets/js/brand.js?v=28','/assets/js/fav.js?v=9','/assets/css/tool-brand.css?v=2','/assets/js/catalog-return.js?v=1']
    def dig(root,url):return hashlib.sha256((root/url[1:].split('?')[0]).read_bytes()).hexdigest()
    def catalog_hash(p):
        return p.evaluate('async()=>{const r=await(await caches.open("ul-pages")).match("/for-teachers/app");return [...new Uint8Array(await crypto.subtle.digest("SHA-256",await r.arrayBuffer()))].map(x=>x.toString(16).padStart(2,"0")).join("")}')
    def hashes(p,urls):
        return p.evaluate("""async urls=>{const c=await caches.open('ul-files');return await Promise.all(urls.map(async u=>{
          const r=await c.match(u);if(!r)return null; const d=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());
          return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('');
        }))}""",urls)
    try:
        with sync_playwright() as w,tempfile.TemporaryDirectory() as profile:
            def launch():return w.chromium.launch_persistent_context(profile,executable_path=os.environ.get('CHROME') or which('chromium'),args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],viewport={'width':390,'height':844},has_touch=True,reduced_motion='reduce')
            c=launch()
            try:
                p=c.new_page();p.goto(origin+cat+'?lang=kk',wait_until='domcontentloaded')
                b['wait_for_cache'](p,[cat,tool])
                assert hashes(p,old_urls)==[dig(old,u) for u in old_urls]
                assert p.locator('.catalog-card[data-id=countdown] .catalog-card-actions a').get_attribute('target')=='_blank'
                print('PASS old prepared cache: byte-exact v27/v8/v1, old popup entry',flush=True)
                srv.tree=new
                # This is a controlled update check, not evidence for the browser's background polling cadence.
                outcome=p.evaluate("""async()=>{const r=await navigator.serviceWorker.ready,previous=navigator.serviceWorker.controller;
                    await r.update();
                    return await new Promise((resolve,reject)=>{const t=setTimeout(()=>{clearInterval(poll);reject(Error('worker never staged or activated'))},65000);
                      const poll=setInterval(()=>{const v=r.waiting?.state==='installed'?'waiting':navigator.serviceWorker.controller!==previous?'active':null;
                        if(v){clearInterval(poll);clearTimeout(t);resolve(v)}},100);});}""")
                if outcome=='waiting':
                    # skipWaiting workers can briefly appear in registration.waiting. Do not call that a deferred upgrade.
                    p.wait_for_timeout(600)
                    outcome=p.evaluate("async()=>{const r=await navigator.serviceWorker.getRegistration();return r.waiting?.state==='installed'?'waiting':'active'}")
                if outcome=='waiting':
                    # Atomic/pending upgrades must not evict an active editor. Close every old tab first.
                    assert p.locator('.catalog-card[data-id=countdown] .catalog-card-actions a').get_attribute('target')=='_blank'
                    print('PASS newly staged worker waits while old catalog remains usable',flush=True)
                # Open another route so the pre-upgrade catalog URL remains stale in the HTTP cache.
                c.close();c=launch();p=c.new_page();p.goto(origin+'/',wait_until='domcontentloaded')
                p.evaluate("async()=>{await navigator.serviceWorker.ready;navigator.serviceWorker.controller?.postMessage({type:'status'})}")
                h['wait_for_cache'](p,[cat,tool])
                assert hashes(p,new_urls)==[dig(new,u) for u in new_urls]
                assert catalog_hash(p)==dig(new,'/for-teachers/app/index.html')
                print('PASS existing profile: updated worker and byte-exact v28/v9/v2/new return helper',flush=True)
            finally:c.close()
            srv.shutdown();srv.server_close();thread.join()
            try:urlopen(origin,timeout=1)
            except (URLError,ConnectionError):pass
            else:raise AssertionError('origin still reachable')
            c=launch()
            try:
                c.set_offline(True);p=c.new_page();p.set_default_timeout(10000)
                nav=p.goto(origin+cat+'?lang=kk',wait_until='domcontentloaded')
                assert nav.from_service_worker and not p.evaluate('navigator.onLine')
                actual=hashlib.sha256(nav.body()).hexdigest();wanted=dig(new,'/for-teachers/app/index.html')
                assert actual==wanted,(actual,wanted,'cold navigation must deliver exactly the upgraded HTML')
                target=p.locator('.catalog-card[data-id=countdown] .catalog-card-actions a')
                p.locator('#catalogSearchInput').fill('  ТаЙмЕр  ')
                assert target.get_attribute('target') in ('','_self',None)
                with p.expect_response(lambda r:r.url==origin+tool and r.request.resource_type=='document') as r:target.tap()
                assert r.value.from_service_worker
                expect(p.locator('.ul-catalog-return')).to_be_visible()
                p.locator('.ul-catalog-return').tap()
                expect(target).to_be_focused();expect(p.locator('#catalogSearchInput')).to_have_value('  ТаЙмЕр  ')
                assert hashes(p,new_urls)==[dig(new,u) for u in new_urls]
                assert catalog_hash(p)==dig(new,'/for-teachers/app/index.html')
                print('PASS physically closed origin + Chromium restart: actual tool → filtered catalog, same tab and returned focus',flush=True)
            finally:c.close()
    finally:
        if thread.is_alive():srv.shutdown();srv.server_close();thread.join()
if __name__=='__main__':
    args=argparse.ArgumentParser();args.add_argument('--old',type=Path,required=True);args.add_argument('--new',type=Path,default=Path(__file__).resolve().parents[1])
    a=args.parse_args();main(a.old.resolve(),a.new.resolve())
