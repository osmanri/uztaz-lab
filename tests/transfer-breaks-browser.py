"""Everything that goes wrong in a classroom during /send: a frozen phone, lost internet on either side, reloaded and closed
pages, a direct line that dies, and no internet at all. Real /api/drop in six copies with the common memory, no outside network.
CHROME=/path/to/chromium python tests/transfer-breaks-browser.py [names]
"""
from pathlib import Path
import atexit,hashlib,os,re,subprocess,sys,time
from playwright.sync_api import sync_playwright,expect
sys.stdout.reconfigure(encoding='utf-8')
ROOT=Path(__file__).resolve().parents[1];SHOTS=os.environ.get('SHOTS')
srv=subprocess.Popen(['node',str(ROOT/'tests/drop-server.mjs')],stdout=subprocess.PIPE,text=True,env={**os.environ,'COPIES':'6','COMMON':'1'});atexit.register(srv.kill)
U='http://127.0.0.1:'+srv.stdout.readline().strip()
BIG={'name':'урок.pdf','mimeType':'application/pdf','buffer':b'%PDF-1.4\n'+os.urandom(6_000_000)}
CAM='''navigator.mediaDevices.enumerateDevices=async()=>[{kind:'videoinput'}];navigator.mediaDevices.getUserMedia=async()=>{const c=document.createElement('canvas');c.width=1280;c.height=720;const g=c.getContext('2d');
 const draw=()=>{g.fillStyle='#777';g.fillRect(0,0,1280,720);if(window.seen)g.drawImage(window.seen,380,100,520,520);};draw();setInterval(draw,60);return c.captureStream(15);}'''

def page(b,phone,direct=False,lang='ru',cam=False):
    c=b.new_context(service_workers='block',accept_downloads=True,**({'viewport':{'width':360,'height':740},'screen':{'width':360,'height':740},'is_mobile':True,'has_touch':True} if phone else {'viewport':{'width':1280,'height':800}}))
    if not direct:c.add_init_script('delete window.RTCPeerConnection')
    if cam:c.add_init_script(CAM)
    p=c.new_page();p.set_default_timeout(15000);p.errs=[];p.on('pageerror',lambda e:p.errs.append(str(e)));p.files=[];p.on('download',lambda d:p.files.append(d));return p
def shot(p,name):
    if SHOTS:p.screenshot(path=str(Path(SHOTS)/(name+'.png')),full_page=True)
def slow(p,kbps):
    p.net=p.context.new_cdp_session(p);p.net.send('Network.enable');p.net.send('Network.emulateNetworkConditions',{'offline':False,'latency':40,'downloadThroughput':-1,'uploadThroughput':kbps*1024/8})
def until(pages,ok,sec=45,what=''):
    end=time.monotonic()+sec
    while time.monotonic()<end:
        if ok():return
        for p in pages:p.wait_for_timeout(40)
    raise AssertionError(what+' timed out: '+' | '.join(p.locator('#sendApp').inner_text()[:160].replace('\n',' / ') for p in pages))
def status(p):return p.locator('.drop-phone .drop-status').first.inner_text() if p.locator('.drop-phone').count() else p.locator('.drop-work .drop-status').inner_text()
def percent(p):
    t=p.locator('.drop-ring b').first.text_content() or '0';return int(t.strip('%') or 0) if t.strip('%').isdigit() else 0
CODE="""async()=>{const {jsQR}=await import('/assets/js/transfer-vendor.js?v=1');const c=document.querySelector('.drop-qr');const d=c.getContext('2d').getImageData(0,0,c.width,c.height);return jsQR(d.data,d.width,d.height).data}"""
def pair(b,direct=False,lang='ru'):
    pc=page(b,False,direct);pc.goto(f'{U}/send?lang={lang}');pc.wait_for_selector('.drop-status[data-kind=wait]');url=pc.evaluate(CODE)
    ph=page(b,True,direct);ph.goto(url);ph.wait_for_selector('.drop-phone .drop-status[data-kind=ok]');return pc,ph,url
def choose(ph,files):ph.locator('.drop-stage input[type=file]').first.set_input_files(files)
def finished(pc,ph,n=1,sec=60):
    until([ph,pc],lambda:len(pc.files)>=n and ph.locator('.drop-ring[data-done]').is_visible(),sec,'finish')
    assert pc.files[-1].path().read_bytes()==BIG['buffer'],'byte for byte'
def done(name,t,*pages,note=''):
    for p in pages:
        assert not p.errs,p.errs
        p.context.close()
    print(f'PASS {name} {time.monotonic()-t:.1f}s {note}',flush=True)

def phone_offline(b,t):
    pc,ph,_=pair(b);slow(ph,9000);choose(ph,BIG);until([ph],lambda:percent(ph)>20)
    ph.context.set_offline(True);until([ph,pc],lambda:'продолжится само' in status(ph),20);shot(ph,'break-phone-offline');at=percent(ph)
    until([pc,ph],lambda:'продолжится само' in status(pc),20);shot(pc,'break-pc-stalled');ph.wait_for_timeout(6000)
    slow(ph,40000);ph.context.set_offline(False);finished(pc,ph);assert at>0
    done('phone loses internet, the rest is sent by itself',t,pc,ph,note=f'stopped at {at}%')
def pc_offline(b,t):
    pc,ph,_=pair(b);slow(ph,9000);choose(ph,BIG);until([ph],lambda:percent(ph)>20);pc.context.set_offline(True)
    until([ph,pc],lambda:'пропал интернет' in status(pc) and 'продолжится само' in status(ph),40);shot(pc,'break-pc-offline');slow(ph,40000);pc.context.set_offline(False);finished(pc,ph)
    done('computer loses internet',t,pc,ph)
def pc_reload(b,t):
    pc,ph,url=pair(b);slow(ph,9000);choose(ph,BIG);until([ph],lambda:percent(ph)>20);pc.reload();slow(ph,40000);finished(pc,ph,sec=70)
    done('page of the computer reloaded in the middle',t,pc,ph)
def phone_reload(b,t):
    pc,ph,_=pair(b);slow(ph,9000);choose(ph,BIG);until([ph],lambda:percent(ph)>20);ph.reload();ph.wait_for_selector('.drop-phone .drop-status[data-kind=ok]')
    choose(ph,BIG);finished(pc,ph);done('page of the phone reloaded in the middle',t,pc,ph)
def phone_closed(b,t):
    pc,ph,url=pair(b);slow(ph,9000);choose(ph,BIG);until([ph],lambda:percent(ph)>20);ph.close()
    until([pc],lambda:pc.locator('.drop-pair').is_visible(),20);assert 'отключился' in status(pc);shot(pc,'break-phone-gone')
    again=page(b,True);again.goto(url);again.wait_for_selector('.drop-phone .drop-status[data-kind=ok]');choose(again,BIG);finished(pc,again)
    done('phone closed: the computer says so, the same code works again',t,pc,again)
def pc_closed(b,t):
    pc,ph,_=pair(b);slow(ph,9000);choose(ph,BIG);until([ph],lambda:percent(ph)>20);pc.goto('about:blank')
    until([ph],lambda:'закрыта' in status(ph),20);expect(ph.locator('.drop-rescue button')).to_be_visible();shot(ph,'break-pc-closed')
    # A new page with a new code; the chosen file is still there
    new=page(b,False);new.goto(U+'/send?lang=ru');new.wait_for_selector('.drop-status[data-kind=wait]');code=new.evaluate(CODE)
    ph.locator('.drop-rescue button').first.click();expect(ph.locator('.drop-stage')).to_contain_text('урок.pdf')
    if not ph.locator('.drop-form input').is_visible():ph.locator('.drop-typed summary').click()
    ph.locator('.drop-form input').fill(re.search(r'#(\d{8})',code)[1]);slow(ph,40000);ph.locator('.drop-form button').click();finished(new,ph)
    done('computer closed: new code, the file is not chosen twice',t,pc,ph,new)
def frozen(b,t):
    pc,ph,_=pair(b);slow(ph,9000);choose(ph,BIG);until([ph],lambda:percent(ph)>20)
    s=ph.context.new_cdp_session(ph);s.send('Debugger.enable');s.send('Debugger.pause') # nothing on the phone runs any more
    pc.wait_for_timeout(14000);assert 'продолжится само' in status(pc),status(pc)
    s.send('Debugger.resume');s.send('Debugger.disable');slow(ph,40000);finished(pc,ph);done('phone frozen for 14 s',t,pc,ph)
def line_dies(b,t):
    pc,ph,_=pair(b,True);ph.evaluate("()=>0");n=[];ph.on('request',lambda r:'api/drop' in r.url and r.headers.get('content-type')=='application/octet-stream' and n.append(1))
    ph.wait_for_timeout(2500);one=time.monotonic();choose(ph,BIG);finished(pc,ph);fast=time.monotonic()-one;assert not n,'files take the direct line, not the server'
    many=[{**BIG,'name':f'{i}.pdf'} for i in range(3)];choose(ph,many);finished(pc,ph,4);done('direct line',t,pc,ph,note=f'6 MB in {fast:.1f}s, parts through the server: {len(n)}')
def line_lost(b,t):
    # The direct line is cut while files travel: the rest goes through the server
    pc=page(b,False,True);pc.add_init_script('const R=RTCPeerConnection;window.RTCPeerConnection=class extends R{constructor(...a){super(...a);(window.lines=window.lines||[]).push(this)}}')
    pc.goto(U+'/send?lang=ru');pc.wait_for_selector('.drop-status[data-kind=wait]');ph=page(b,True,True);n=[];ph.on('request',lambda r:'api/drop' in r.url and r.headers.get('content-type')=='application/octet-stream' and n.append(1));ph.goto(pc.evaluate(CODE))
    until([ph,pc],lambda:pc.evaluate("(window.lines||[]).some(x=>x.connectionState==='connected')"),20)
    # Made inside the page: handing 20 MB over from here would take longer than the transfer
    want=ph.evaluate("""async()=>{const u=new Uint8Array(20e6);for(let i=0;i<u.length;i+=65536)crypto.getRandomValues(u.subarray(i,i+65536));const d=new DataTransfer();d.items.add(new File([u],'видео.mp4'));
      const h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',u)),x=>x.toString(16).padStart(2,'0')).join('');const i=document.querySelector('.drop-stage input[type=file]');i.files=d.files;i.dispatchEvent(new Event('change'));return h}""")
    until([ph],lambda:percent(ph)>5);pc.evaluate("lines.forEach(x=>x.close());window.RTCPeerConnection=undefined")
    until([ph,pc],lambda:pc.files and ph.locator('.drop-ring[data-done]').is_visible(),70);assert hashlib.sha256(pc.files[-1].path().read_bytes()).hexdigest()==want,'byte for byte';done('direct line cut in the middle',t,pc,ph,note=f'parts through the server: {len(n)}')
def offline(b,t):
    """No internet on both: the saved page, two codes and two cameras. No request may reach the server."""
    pc=page(b,False,True,cam=True);ph=page(b,True,True,cam=True)
    pc.goto(U+'/send?lang=ru');pc.wait_for_selector('.drop-status[data-kind=wait]');ph.goto(U+'/send?lang=ru');ph.wait_for_selector('.drop-view video')
    for p in(pc,ph):p.context.route('**/api/**',lambda r:r.abort())
    pc.locator('.drop-nonet').click();expect(pc.locator('.drop-way')).to_have_count(3);shot(pc,'offline-ways')
    pc.locator('.drop-way',has_text='Без провода').click();shot(pc,'offline-wifi');pc.locator('.drop-main:visible').click()
    until([pc],lambda:'Ждём телефон' in pc.locator('.drop-meet .drop-status').inner_text(),20);shot(pc,'offline-pc-code')
    show="async src=>{const i=new Image();i.src=src;await i.decode();window.seen=i}"
    url=pc.evaluate("()=>{const c=document.querySelector('.drop-meet .drop-qr');return c.toDataURL()}");ph.evaluate(show,url)
    ph.wait_for_selector('.drop-phone .drop-qr',timeout=20000);until([ph],lambda:'покажите этот код' in status(ph));shot(ph,'offline-phone-code')
    pc.evaluate(show,ph.evaluate("document.querySelector('.drop-qr').toDataURL()"))
    until([ph,pc],lambda:ph.locator('.drop-stage input[type=file]').count()>0,20);shot(ph,'offline-linked');expect(pc.locator('.drop-work .drop-status')).to_have_attribute('data-kind','ok')
    one=time.monotonic();choose(ph,BIG);finished(pc,ph);sec=time.monotonic()-one;ph.close();until([pc],lambda:pc.get_by_text('Соединить снова').is_visible(),20)
    done('no internet on both',t,pc,note=f'6 MB in {sec:.1f}s')
def help_screens(b,t):
    for lang in('ru','kk'):
        for phone in(False,True):
            p=page(b,phone,True,cam=not phone);p.goto(f'{U}/send?lang={lang}#offline');expect(p.locator('.drop-way').first).to_be_visible();who='phone' if phone else 'pc'
            ways=p.locator('.drop-way').count();shot(p,f'help-{who}-{lang}')
            for w in((0,2) if ways==3 else (0,)):
                p.locator('.drop-way').nth(w).click();n=0
                while True:
                    n+=1;assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');expect(p.locator('.drop-art svg')).to_be_visible();shot(p,f'help-{who}-{lang}-{w}-{n}')
                    if p.locator('.drop-wizard .drop-main .fa-check').count():break
                    p.locator('.drop-wizard .drop-main').click()
                for _ in range(n):p.locator('.drop-wizard .fa-arrow-left').click()
                expect(p.locator('.drop-way').first).to_be_visible()
            assert not p.errs,p.errs;p.context.close()
    print(f'PASS help screens {time.monotonic()-t:.1f}s',flush=True)
CASES={f.__name__:f for f in(phone_offline,pc_offline,pc_reload,phone_reload,phone_closed,pc_closed,frozen,line_dies,line_lost,offline,help_screens)}
if __name__=='__main__':
    bad=0
    with sync_playwright() as w:
        # Not page.route: it holds back the last request of a closing page
        b=w.chromium.launch(executable_path=os.environ.get('CHROME') or None,args=['--host-resolver-rules=MAP *.supabase.co ~NOTFOUND, MAP *.googleapis.com ~NOTFOUND, MAP stun.* ~NOTFOUND'])
        for n in sys.argv[1:] or CASES:
            try:CASES[n](b,time.monotonic())
            except Exception as e:bad+=1;print('FAIL',n,str(e)[:500],flush=True)
            for c in b.contexts:c.close()
        b.close()
    sys.exit(bad>0)
