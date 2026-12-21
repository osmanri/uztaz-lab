"""R09: normal transfer UI between independent phone- and PC-sized browser profiles.
No camera, real identity, school LAN, third-party endpoints, or device pairing needed.
If the native UI offers a QR, pass an image of that QR through the official screenshot
import on the other profile. If the native UI offers Retry instead, do not fabricate a
channel: report the reason displayed and hand over its supported .ulpc file instead.
This never writes QR images, credentials or addresses to the report.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
from runpy import run_path
from functools import partial
from threading import Thread
import json
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
H = run_path(str(ROOT / 'tests/file-cold-start-browser.py'))
A = run_path(str(ROOT / 'tests/phone-transfer-fallback-browser.py'))
P, N = A['P'], A['N']
FILES = {
    'R09-чеклист.txt': 'Отметка 1\nОтметка 2\n'.encode(),
    'R09-сабақ.txt': ('Әдіс: шағын қадам.\n' * 1800).encode(),
}
ST = P + ' .near-stage'
USB = P + ' .near-usb'
def show_details(det):
    if not det.evaluate('el => el.open'):
        det.locator('summary').click()

def qr_or_fallback(page):
    # Wait only for state explicitly rendered by the application, not RTC internals.
    stage = page.locator(ST)
    page.wait_for_function("""() => {
      const root=document.querySelector('#tfNearby .near-stage');
      return root && (root.querySelector('canvas.near-qr') ||
        (root.querySelector('button') && !root.querySelector('textarea') &&
         document.querySelector('#tfNearby .near-usb')?.open));
    }""", timeout=18000)
    if stage.locator('canvas.near-qr').count():
        qr = stage.locator('canvas.near-qr')
        expect(qr).to_be_visible()
        return qr.screenshot(type='png')
    expect(page.locator(USB)).to_have_js_property('open', True)
    expect(stage.locator('button')).to_have_count(1)
    return None

def send_qr(page, png):
    more = page.locator(ST + ' details')
    show_details(more)
    more.locator('input[type=file]').set_input_files({'name':'code.png','mimeType':'image/png','buffer':png})

def run(w, base, lang_send, lang_recv, remember):
    # Real browser implementation with the app's own no-STUN path; ordinary QR UI.
    server=H['Server'](('127.0.0.1',0),partial(H['Quiet'],directory=str(ROOT)))
    thread=Thread(target=server.serve_forever,daemon=True)
    thread.start()
    origin='http://127.0.0.1:'+str(server.server_port)
    pc=phone=None
    try:
        phone=H['open_ctx'](w,base/'phone',lang_send,390,False)
        pc=H['open_ctx'](w,base/'pc',lang_recv,1280,False)
        p, r=phone.pages[0],pc.pages[0]
        A['prepare'](p,origin,lang_send); A['prepare'](r,origin,lang_recv)
        A['transfer'](p); A['tab'](p,0)
        A['transfer'](r); A['tab'](r,1)
        p.locator(P+' form input[type=file]').set_input_files([{'name':k,'mimeType':'text/plain','buffer':v} for k,v in FILES.items()])
        A['creds'](p,True); p.locator(P+' form button[type=submit]').click()
        p.locator(P+' .near-direct summary').first.click();r.locator(P+' .near-direct summary').first.click()
        expect(p.locator(ST+' button.tf-main')).to_be_visible()
        route='file'; direct='receiver UI offered fallback before pairing'
        offer=qr_or_fallback(r)
        if offer:
            send_qr(p,offer)
            answer=qr_or_fallback(p)
            if answer:
                send_qr(r,answer)
                r.wait_for_function("""() => !!document.querySelector('#tfNearby .near-panel form') ||
                  (document.querySelector('#tfNearby .near-usb')?.open &&
                   /Повторить|Қайталау/.test(document.querySelector('#tfNearby .near-stage')?.innerText||''))""",timeout=135000)
                if r.locator(P+' form').is_visible():
                    route='direct'; direct='native QR/data channel reached receive form'
                else:
                    direct='receiver UI offered fallback after answer'
            else:
                direct='sender UI offered fallback before answer'
        if route=='file':
            # Standard export and import without changing the byte stream.
            bundle=base/'transfer.ulpc'
            show_details(p.locator(USB))
            with p.expect_download() as ticket: p.locator(USB+' a[download]').click()
            ticket.value.save_as(bundle)
            assert ticket.value.suggested_filename.endswith('.ulpc')
            # Receiver can read this package entirely offline on its prepared site.
            pc.set_offline(True)
            show_details(r.locator(USB))
            r.locator(USB+' input[type=file]').set_input_files(bundle)
        expect(r.locator(P+' form')).to_be_visible()
        A['creds'](r,False)
        checkbox=r.locator(P+' form input[type=checkbox]')
        expect(checkbox).not_to_be_checked()
        if remember: checkbox.check()
        r.locator(P+' form button[type=submit]').click()
        expect(r.locator(P+' .near-file')).to_have_count(len(FILES))
        assert set(r.locator(P+' .near-file').all_text_contents())==set(FILES)
        for filename,expected in FILES.items():
            r.get_by_role('button',name=filename,exact=True).click()
            with r.expect_download() as dl:r.locator('#tfDownload').click()
            assert dl.value.suggested_filename==filename
            assert dl.value.path().read_bytes()==expected
            r.locator('#tfClose').click()
        expect(r.locator(P+' button.tf-main').last).to_be_visible()
        r.get_by_role('button',name='Закрыть папку' if lang_recv=='ru' else 'Папканы жабу',exact=True).click()
        expect(r.locator(P+' .near-file')).to_have_count(0)
        assert A['vault_count'](r)==int(remember) and A['vault_count'](p)==0
        pc.close();pc=None
        pc=H['open_ctx'](w,base/'pc',lang_recv,1280,True)
        r=pc.pages[0];A['cold_page'](r,origin,lang_recv,'offline-login')
        assert A['vault_count'](r)==int(remember)
        if remember:
            A['creds'](r,False);r.locator(P+' form button[type=submit]').click()
            expect(r.locator(P+' .near-file')).to_have_count(len(FILES))
        else:
            expect(r.locator(P+' .near-file')).to_have_count(0)
        print('PASS R09',json.dumps({'phone':lang_send,'pc':lang_recv,'direct':direct,'used':route,
            'remember':remember,'files':len(FILES),'bytes':[len(v) for v in FILES.values()],
            'sender_stored':0,'receiver_stored_after_restart':int(remember),'offline_restart':True},ensure_ascii=False),flush=True)
    finally:
        if pc:pc.close()
        if phone:phone.close()
        server.shutdown();server.server_close();thread.join()
if __name__=='__main__':
    with TemporaryDirectory() as tmp,sync_playwright() as w:
        for send,recv,remember in [('ru','kk',False),('kk','ru',True)]:
            place=Path(tmp)/send;place.mkdir();run(w,place,send,recv,remember)
