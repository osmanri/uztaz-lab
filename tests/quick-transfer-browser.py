"""Quick transfer /send between two separate browser profiles, over the real /api/drop handler (tests/drop-server.mjs)
or over the Supabase channel, whose socket is replaced by a local fake. Nothing leaves this computer, so neither the
live Supabase project nor Vercel itself is checked.
CHROME=/path/to/chromium python tests/quick-transfer-browser.py [site copies channel common misc home broken]
"""
from pathlib import Path
import atexit,json,os,re,subprocess,sys,time,urllib.request
from playwright.sync_api import sync_playwright,expect
sys.stdout.reconfigure(encoding='utf-8')
ROOT=Path(__file__).resolve().parents[1]
SHOTS=os.environ.get('SHOTS')
FILES=[{'name':'Сабақ жоспары.txt','mimeType':'text/plain','buffer':'Әліппе · план\n'.encode()*30000},
       {'name':'тақта.png','mimeType':'image/png','buffer':(ROOT/'images/icon-192.png').read_bytes()}]

def serve(**env):
    p=subprocess.Popen(['node',str(ROOT/'tests/drop-server.mjs')],stdout=subprocess.PIPE,text=True,env={**os.environ,**env})
    atexit.register(p.kill)
    return p,'http://127.0.0.1:'+p.stdout.readline().strip()

class Realtime:
    """Phoenix channels, protocol 2: join, heartbeat, and binary user broadcasts (kind 3 in, kind 4 out) to the others in the topic."""
    def __init__(self):self.topics={};self.log=[];self.down=False
    def attach(self,ws):
        if self.down:ws.on_message(lambda m:None);return
        def reply(m):
            ws.send(json.dumps([m['join_ref'],m['ref'],m['topic'],m['event'],m['payload']] if m.pop('v2') else m))
        def binary(raw):
            assert raw[0]==3 and raw[6]==1 and len(raw)<250000,'one JSON broadcast, below the free plan limit'
            at=7;part=[]
            for n in raw[1:6]:part.append(raw[at:at+n]);at+=n
            _,_,topic,event,meta=part;body=raw[at:]
            self.log.append(body.decode())
            for key,other in list(self.topics.get(topic.decode(),{}).items()):
                if key!=id(ws):other.send(bytes([4,len(topic),len(event),0,1])+topic+event+body)
        def on(raw):
            if isinstance(raw,bytes):return binary(raw)
            d=json.loads(raw);v2=isinstance(d,list)
            m=dict(zip(('join_ref','ref','topic','event','payload'),d)) if v2 else d
            base={'join_ref':m.get('join_ref'),'topic':m['topic'],'v2':v2}
            if m['event'] in('phx_join','heartbeat','phx_leave','access_token'):
                if m['event']=='phx_join':self.topics.setdefault(m['topic'],{})[id(ws)]=ws
                if m['event']=='phx_leave':self.topics.get(m['topic'],{}).pop(id(ws),None)
                if m['event']!='access_token':
                    reply({**base,'ref':m['ref'],'event':'phx_reply','payload':{'status':'ok','response':{'postgres_changes':[]}}})
                return
            raise AssertionError('unexpected '+m['event'])
        ws.on_message(on)

def shot(p,name):
    if SHOTS:p.screenshot(path=str(Path(SHOTS)/(name+'.png')))
def fits(p):
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),'horizontal scroll'

CASES={ # name: server, direct connection allowed, fake Supabase is up, language
    'site':({},True,False,'ru'),'copies':({'COPIES':'3'},False,False,'kk'),'channel':({'NO_API':'1'},False,True,'ru'),
    # As on the real host when many come at once: several copies of the server and the memory common to them
    'common':({'COPIES':'6','COMMON':'1'},False,False,'kk')}

def main():
    rest={'misc':misc,'home':home,'broken':broken}
    wanted=sys.argv[1:] or [*CASES,*rest]
    with sync_playwright() as w:
        b=w.chromium.launch(executable_path=os.environ.get('CHROME') or None)
        for name in wanted:rest.get(name,transfer)(b,name)
        b.close()

class Stand:
    def __init__(self,b,env,direct=True,channel=False):
        self.b=b;self.direct=direct;self.net=Realtime();self.net.down=not channel;self.errors=[];self.proc,self.origin=serve(**env);self.began=time.monotonic()
    def took(self):return f'{time.monotonic()-self.began:.1f}s'
    def page(self,phone=False,**extra):
        size={'viewport':{'width':390,'height':844},'screen':{'width':390,'height':844},'has_touch':True,'is_mobile':True} if phone else {'viewport':{'width':1280,'height':800}}
        c=self.b.new_context(service_workers='block',accept_downloads=True,**{**size,**extra})
        c.route(re.compile(r'supabase\.co'),lambda r:r.abort())
        c.route_web_socket(re.compile(r'supabase\.co'),self.net.attach)
        if not self.direct:c.add_init_script('delete window.RTCPeerConnection')
        p=c.new_page();p.set_default_timeout(15000)
        p.on('pageerror',lambda e:self.errors.append(str(e)))
        return p
    def end(self):
        self.proc.kill();assert not self.errors,self.errors

def qr(pc):
    """What a phone camera sees: decode the real canvas."""
    expect(pc.locator('.drop-status[data-kind=wait]')).to_be_visible(timeout=20000)
    return pc.evaluate("""async()=>{const {jsQR}=await import('/assets/js/transfer-vendor.js?v=1');const c=document.querySelector('.drop-qr');
      const d=c.getContext('2d').getImageData(0,0,c.width,c.height);return jsQR(d.data,d.width,d.height).data}""")
def pump(pages,until,ms=40000):
    end=time.monotonic()+ms/1000
    while time.monotonic()<end:
        if until():return
        pages[0].wait_for_timeout(50)
    raise AssertionError('timed out: '+' | '.join(' / '.join(p.locator('.drop-status').all_inner_texts()) for p in pages))
def kind(p):return p.locator('.drop-phone .drop-status').get_attribute('data-kind')
def send(ph,pc,files):
    ph.locator('.drop-stage input[type=file]').first.set_input_files(files)
    pump([ph,pc],lambda:ph.locator('.drop-ring[data-done]').is_visible() or kind(ph)=='bad')
    assert kind(ph)=='ok',ph.locator('.drop-status').inner_text()

def transfer(b,name):
    env,direct,channel,lang=CASES[name];s=Stand(b,env,direct,channel)
    pc=s.page();saved=[];pc.on('download',lambda d:saved.append(d))
    pc.goto(f'{s.origin}/send/?lang={lang}');url=qr(pc);shown=s.took();fits(pc);shot(pc,f'pc-code-{name}')
    assert url.startswith(s.origin+'/send') and ('?lang=kk#' in url)==(lang=='kk'),url
    assert pc.locator('.drop-link').count()==0 and pc.locator('input[type=file]').count()==0,'a computer has nothing for phones'
    ph=s.page(True);ph.goto(url);expect(ph.locator('.drop-big').first).to_be_visible();early=s.took()
    assert ph.locator('.drop-qr').count()==0 and ph.locator('.drop-link').count()==0,'a phone has nothing for computers'
    pump([ph,pc],lambda:kind(ph)=='ok');linked=s.took();fits(ph);shot(ph,f'phone-ready-{name}')
    expect(pc.locator('.drop-work .drop-status')).to_have_attribute('data-kind','ok');shot(pc,f'pc-linked-{name}')
    big=[*FILES,{'name':'урок.pdf','mimeType':'application/pdf','buffer':b'%PDF-1.4\n'+os.urandom(3_000_000)}]
    t=time.monotonic();send(ph,pc,big);sent=time.monotonic()-t;shot(ph,f'phone-done-{name}')
    pump([pc,ph],lambda:len(saved)==3)
    expect(pc.locator('.drop-files li')).to_have_count(3);fits(pc);shot(pc,f'pc-files-{name}')
    got={d.suggested_filename:d.path().read_bytes() for d in saved}
    assert got=={f['name']:f['buffer'] for f in big},'saved by themselves, byte for byte'
    with pc.expect_download() as d:pc.locator('.drop-files li',has_text=FILES[0]['name']).locator('button').click()
    assert d.value.path().read_bytes()==FILES[0]['buffer']
    assert not any('Сабақ' in x or 'жоспары' in x for x in s.net.log),'names must not reach the server in clear'
    send(ph,pc,{'name':'IMG_1.heic','mimeType':'image/heic','buffer':b'x'*5000});expect(pc.locator('.drop-files li')).to_have_count(4)
    calls=urllib.request.urlopen(s.origin+'/__calls').read().decode()
    pc.close();pump([ph],lambda:'закрыта' in ph.locator('.drop-status').first.inner_text() or 'жабылған' in ph.locator('.drop-status').first.inner_text());expect(ph.locator('.drop-rescue button')).to_be_visible()
    ph.context.close();s.end()
    print(f'PASS {name} {lang}: code {shown}, phone buttons {early}, linked {linked}, 3.4 MB in {sent:.1f}s; files save themselves, second batch, closed computer reported; server calls={calls}, direct={direct}',flush=True)

def misc(b,_):
    s=Stand(b,{});o=s.origin
    pc=s.page();pc.goto(o+'/send/');url=qr(pc);pc.locator('.drop-typed summary').click();code=pc.locator('.drop-code').inner_text()
    ph=s.page(True);ph.add_init_script("navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('no','NotAllowedError')}");ph.goto(o+'/send/')
    # The camera is refused: the page says so and opens the field for the digits by itself
    expect(ph.locator('.drop-form input')).to_be_visible();expect(ph.locator('.drop-big')).to_have_count(1);fits(ph);shot(ph,'phone-start')
    assert '127.0.0.1' not in ph.locator('#sendApp').inner_text()+pc.locator('#sendApp').inner_text(),'nobody has to type an address'
    ph.locator('.drop-form input').fill('123');ph.locator('.drop-form button').click();expect(ph.locator('.drop-status')).to_have_attribute('data-kind','bad')
    ph.locator('.drop-form input').fill(code);ph.locator('.drop-form button').click()
    # A file chosen before the connection is ready leaves by itself
    ph.locator('.drop-stage input[type=file]').first.set_input_files(FILES[1])
    pump([ph,pc],lambda:ph.locator('.drop-ring[data-done]').is_visible());expect(pc.locator('.drop-files li')).to_have_count(1)
    ph.locator('.drop-stage input[type=file]').first.set_input_files({'name':'x.exe','mimeType':'application/octet-stream','buffer':b'MZ'})
    expect(ph.locator('.drop-status')).to_contain_text('не поддерживается');expect(pc.locator('.drop-files li')).to_have_count(1)
    fake=s.page(True);fake.goto(url[:-22]+'A'*22);pump([fake,pc],lambda:kind(fake)=='bad');assert fake.locator('.drop-stage input[type=file]').count()==0
    # The network drops for a few seconds and comes back
    ph.context.set_offline(True);ph.locator('.drop-stage input[type=file]').first.set_input_files(FILES[0]);ph.wait_for_timeout(4000);ph.context.set_offline(False)
    pump([ph,pc],lambda:pc.locator('.drop-files li').count()==2 and kind(ph)=='ok',70000)
    print(s.took(),'PASS typed code, file chosen early, .exe refused, impostor key refused, short network break survived',flush=True)
    s.end()

def home(b,_):
    s=Stand(b,{});o=s.origin
    pc=s.page();pc.goto(o+'/send/');qr(pc)
    # The whole way of a teacher who starts from the home page of the phone. A picture of the real code stands in for the camera.
    cam=s.page(True);picture=pc.evaluate("document.querySelector('.drop-qr').toDataURL()")
    cam.add_init_script('''navigator.mediaDevices.getUserMedia=async()=>{const c=document.createElement('canvas');c.width=640;c.height=480;const g=c.getContext('2d');
      const draw=()=>{g.fillStyle='#999';g.fillRect(0,0,640,480);if(window.seen)g.drawImage(window.seen,140,60,360,360);};draw();setInterval(draw,60);
      const stream=c.captureStream(15);window.track=stream.getTracks()[0];return stream;}''')
    cam.goto(o+'/?lang=ru');shot(cam,'home-phone');fits(cam);cam.locator('.td-send').tap() # tap 1
    expect(cam.locator('.drop-view video')).to_be_visible();cam.wait_for_timeout(500);shot(cam,'phone-scan')
    cam.evaluate("async src=>{const i=new Image();i.src=src;await i.decode();window.seen=i}",picture)
    pump([cam,pc],lambda:kind(cam)=='ok');assert cam.evaluate("track.readyState")=='ended' and cam.locator('.drop-view').count()==0
    before=pc.locator('.drop-files li').count()
    with cam.expect_file_chooser() as fc:cam.locator('.drop-big').first.tap() # tap 2
    fc.value.set_files(FILES[1]);pump([cam,pc],lambda:pc.locator('.drop-files li').count()==before+1)
    print(s.took(),'PASS phone from the home page: 2 taps and a file, the camera opens and closes by itself',flush=True)
    home=s.page();home.goto(o+'/?lang=ru');shot(home,'home-pc');fits(home);home.locator('.td-send').click();qr(home) # one click to the code
    tab=s.page(has_touch=True,is_mobile=True,viewport={'width':1024,'height':768},screen={'width':1024,'height':768});tab.goto(o+'/send/');expect(tab.locator('.drop-link')).to_be_visible()
    for phone,shown,hidden in((True,0,1),(False,1,0)):
        p=s.page(phone);p.goto(o+'/my/?lang=ru#transfer');t=p.locator('#tfNearby .near-tabs button')
        # One way for files on the first screen; the folder with a password is folded away
        expect(p.locator('#matTransfer .mat-nonet')).to_have_attribute('href','/send#offline');expect(p.locator('#matTransfer canvas')).to_have_count(0);expect(t.nth(shown)).to_be_hidden();p.locator('.mat-locker>summary').click()
        expect(t.nth(shown)).to_be_visible();expect(t.nth(hidden)).to_be_hidden();expect(p.locator('.mat-quick .for-phone:visible')).to_have_count(2 if phone else 0);fits(p);shot(p,'my-'+('phone' if phone else 'pc'))
    print(s.took(),'PASS each device sees only its own buttons; a tablet keeps the switch',flush=True)
    s.end()

def broken(b,_):
    s=Stand(b,{'NO_API':'1'});off=s.page();off.goto(s.origin+'/send/');expect(off.locator('.drop-pair .drop-main')).to_be_visible(timeout=20000);expect(off.locator('.drop-nonet')).to_be_visible();expect(off.locator('a[href*="/my"]')).to_have_count(0);shot(off,'pc-down');s.end()
    # The computer went to sleep: the scanned code offers one button, and the chosen file leaves when the computer is back
    s=Stand(b,{});pc=s.page();pc.goto(s.origin+'/send/');url=qr(pc);pc.context.set_offline(True)
    ph=s.page(True);ph.goto(url);ph.locator('.drop-stage input[type=file]').first.set_input_files(FILES[1])
    pump([ph],lambda:'не отвечает' in ph.locator('.drop-status').inner_text(),35000);expect(ph.locator('.drop-rescue button')).to_be_visible();fits(ph);shot(ph,'phone-no-answer')
    pc.context.set_offline(False);pump([ph,pc],lambda:pc.locator('.drop-files li').count()==1);s.end()
    print('PASS sleeping computer: the chosen file leaves by itself when it wakes up',flush=True)
    print('PASS no server at all: plain message, retry and the way without internet',flush=True)
if __name__=='__main__':main()
