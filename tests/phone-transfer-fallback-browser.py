"""A09 local fallback only; no real camera, hardware, accounts, LAN, STUN or TURN.
CHROME=/path/to/chromium python tests/phone-transfer-fallback-browser.py
"""
from pathlib import Path
from functools import partial
from tempfile import TemporaryDirectory
from threading import Thread
from runpy import run_path
from playwright.sync_api import sync_playwright,expect
import socket,hashlib
ROOT=Path(__file__).resolve().parents[1]
HELP=run_path(str(ROOT/'tests/file-cold-start-browser.py'))
FILE='A09-сабақ.txt'
DATA=('A09 · Тек сынаққа арналған · пример\r\n'.encode()*30000)+b'Final row\n'
LOGIN='a09-fixture'; PASS='local-a09-test-only'
P='#tfNearby .near-panel';N='#tfNearby';ST=P+' .near-stage'
def prepare(p,origin,lang):
    p.set_default_timeout(15000);p.goto(origin+'/my/?lang='+lang+'#files',wait_until='domcontentloaded');p.wait_for_selector('#tfLogin')
    st=HELP['wait_prepared'](p)
    assert p.locator('#tfList .tf-open').count()==0 and not p.evaluate("localStorage.getItem('teacher-session')||sessionStorage.getItem('teacher-session')")
    return st

# One desktop browser plays both devices here, and each device hides the other's button
def tab(p,i):p.locator(N+' .near-tabs button').nth(i).evaluate('b=>b.click()')

def transfer(p):
    p.locator('a[data-view="transfer"]').click();expect(p.locator('#matTransfer')).to_be_visible()

def creds(p,create):
    form=p.locator(P+' form')
    if create:form.locator('.near-guard summary').click()
    form.locator('input[type=text]').fill(LOGIN)
    form.locator('input[type=password]').nth(0).fill(PASS)
    if create:form.locator('input[type=password]').nth(1).fill(PASS)

def send_prep(p):
    tab(p,0);p.locator(P+' form input[type=file]').set_input_files({'name':FILE,'mimeType':'text/plain','buffer':DATA})
    creds(p,True);p.locator(P+' form button[type=submit]').click();expect(p.locator(ST+' button.tf-main')).to_be_visible()

def vault_count(p):
    return p.evaluate("""async()=>{if(!(await indexedDB.databases()).some(x=>x.name==='ustaz-offline-lockers'))return 0;return await new Promise((yes,no)=>{const r=indexedDB.open('ustaz-offline-lockers');r.onsuccess=()=>{const db=r.result;const t=db.transaction('folders');const op=t.objectStore('folders').count();op.onsuccess=()=>yes(op.result);op.onerror=()=>no(op.error);t.oncomplete=()=>db.close()}})}""")

def unlock(p,remember):
    form=p.locator(P+' form');expect(form).to_be_visible(timeout=33000);creds(p,False)
    if remember:form.locator('input[type=checkbox]').check()
    form.locator('button[type=submit]').click()
    files=p.locator(P+' .near-file');expect(files).to_have_count(1);expect(files).to_have_text(FILE)
    files.click()
    with p.expect_download() as dl:p.locator('#tfDownload').click()
    assert dl.value.suggested_filename==FILE and dl.value.path().read_bytes()==DATA
    p.locator('#tfClose').click()
    assert vault_count(p)==1

def package(p,path):
    d=p.locator(P+' .near-usb')
    if not d.evaluate('e=>e.open'):d.locator('summary').click()
    with p.expect_download() as dl:d.locator('a[download]').click()
    assert dl.value.suggested_filename.endswith('.ulpc');dl.value.save_as(path);assert path.stat().st_size>len(DATA)

def cold_page(p,origin,lang,frag):
    nav=p.goto(origin+'/my/?lang='+lang+'&a09cold='+frag+'#'+frag,wait_until='domcontentloaded');assert nav.from_service_worker and nav.headers.get('server-timing')=='ul-saved'
    assert p.evaluate("!navigator.onLine&&new URL(navigator.serviceWorker.controller.scriptURL).pathname==='/sw.js'")
# Explicitly model denial and disposal. Never open a real camera. The second
# attempt returns a native MediaStream generated from a local test canvas.
CAMERA="""()=>{window.a09Tracks=[];window.a09Allow=false;navigator.mediaDevices.getUserMedia=async()=>{
 if(!window.a09Allow)throw new DOMException('test denial','NotAllowedError');
 const canvas=document.createElement('canvas');canvas.width=96;canvas.height=72;
 const g=canvas.getContext('2d'),stream=canvas.captureStream(5);window.a09Canvas=canvas;
 const timer=setInterval(()=>{if(stream.getVideoTracks()[0].readyState==='ended')return clearInterval(timer);g.fillStyle='#ccc';g.fillRect(0,0,96,72)},100);
 a09Tracks.push(...stream.getTracks());return stream;
}}"""
def main():
 with TemporaryDirectory() as tmp,sync_playwright() as w:
  tmp=Path(tmp);fn=tmp/'fixture.ulpc';s=HELP['Server'](('127.0.0.1',0),partial(HELP['Quiet'],directory=str(ROOT)))
  t=Thread(target=s.serve_forever,daemon=True);t.start();addr=s.server_address;origin='http://127.0.0.1:'+str(addr[1]);alive=True
  opened=[]
  def take(name,width,offline=False):
   c=HELP['open_ctx'](w,tmp/name,'ru' if name=='phone' else 'kk',width,offline)
   opened.append(c);return c,c.pages[0]
  try:
   c,p=take('phone',390);prepare(p,origin,'ru');p.evaluate(CAMERA);transfer(p);send_prep(p)
   camera=p.locator(ST+' button.tf-main');camera.click()
   expect(p.locator(ST+' details textarea')).to_be_visible();assert p.evaluate("a09Tracks.length===0 && !document.querySelector('#tfNearby video')")
   p.evaluate('window.a09Allow=true');camera.click()
   p.wait_for_function("a09Tracks[0]?.readyState==='live' && !!document.querySelector('#tfNearby video')")
   p.locator(N+' .near-close').click()
   assert p.evaluate("a09Tracks.length===1 && a09Tracks[0].readyState==='ended' && !document.querySelector('#tfNearby video')")
   print('PASS synthetic camera denial → manual code input; granted canvas stream stopped; no real camera used.',flush=True)
   send_prep(p);package(p,fn);assert vault_count(p)==0;c.close()
   c,p=take('pc',1280);prepare(p,origin,'kk');assert vault_count(p)==0;c.close()
   s.shutdown();s.server_close();t.join();alive=False
   with socket.socket() as probe:assert probe.connect_ex(addr)!=0
   c,p=take('pc',1280,True);cold_page(p,origin,'kk','receive');assert vault_count(p)==0
   usb=p.locator(P+' .near-usb')
   if not usb.evaluate('e=>e.open'):usb.locator('summary').click()
   # A partially copied file is a separate, deterministic interruption fixture;
   # it does not represent an interrupted native WebRTC session.
   usb.locator('input[type=file]').set_input_files({'name':'partial.ulpc','mimeType':'application/octet-stream','buffer':fn.read_bytes()[:-777]})
   expect(p.locator(P+' form')).to_be_visible();creds(p,False)
   p.locator(P+' form input[type=checkbox]').check();p.locator(P+' form button[type=submit]').click()
   expect(p.locator(P+' .near-status')).to_contain_text('тексеріңіз')
   assert vault_count(p)==0 and p.locator(P+' .near-file').count()==0
   response=p.goto(origin+'/my/?lang=kk&a09cold=retry#receive',wait_until='domcontentloaded');assert response.from_service_worker and response.headers.get('server-timing')=='ul-saved'
   usb=p.locator(P+' .near-usb')
   if not usb.evaluate('e=>e.open'):usb.locator('summary').click()
   print('PASS truncated .ulpc rejected, zero partial folder or file; retry uses the intact package.',flush=True)
   usb.locator('input[type=file]').set_input_files(fn);unlock(p,True);assert p.locator(N+' video').count()==0;c.close()
   c,p=take('pc',1280,True);cold_page(p,origin,'kk','offline-login');unlock(p,False);c.close()
   print('PASS isolated prepared desktop profile, TCP origin refused: exactly one stored folder and one byte-identical original after restart.',len(DATA),hashlib.sha256(DATA).hexdigest(),flush=True)
  finally:
   for c in opened:
    try:c.close()
    except Exception:pass
   if alive:s.shutdown();s.server_close();t.join()
if __name__=='__main__':main()
