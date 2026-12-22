"""The livelier motion layer: pages keep their size, work and stay readable with it, and it can be switched off.
CHROME=/path/to/chromium python tests/animata-plus-browser.py [wide phone switch offline]"""
from pathlib import Path
import atexit,os,subprocess,sys
from playwright.sync_api import sync_playwright,expect
sys.stdout.reconfigure(encoding='utf-8')
ROOT=Path(__file__).resolve().parents[1];SHOTS=os.environ.get('SHOTS')
server=subprocess.Popen(['node',str(ROOT/'tests/drop-server.mjs')],stdout=subprocess.PIPE,text=True);atexit.register(server.kill)
URL='http://127.0.0.1:'+server.stdout.readline().strip()
PAGES=['/','/send','/poll','/quarter','/parents','/two-classes','/homework','/ai','/lesson','/my','/sor-analysis','/sor-builder','/constructor','/for-teachers/app','/help','/contacts','/pricing','/schools','/app/countdown.html','/app/randomizer.html']
RUNNING="document.getAnimations().filter(a=>a.playState==='running'&&a.effect.getTiming().iterations===Infinity).length"
def ctx(b,w=1280,h=800,**k):
    c=b.new_context(viewport={'width':w,'height':h},service_workers=k.pop('sw','block'),**k)
    c.route(lambda u:not u.startswith(URL),lambda r:r.abort());return c
def pages(b,widths=(1280,390)):
    for w in widths:
        for path in PAGES:
            p=ctx(b,w).new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
            p.goto(URL+path);p.wait_for_function("document.documentElement.classList.contains('ax-on')");p.wait_for_timeout(500)
            assert not errors,(path,errors)
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(path,w,'horizontal scroll')
            p.evaluate('scrollTo(0,document.body.scrollHeight)');p.wait_for_timeout(200)
            # Every entrance ends: nothing stays half transparent
            p.wait_for_function("document.getAnimations().every(a=>a.playState!=='running'||a.animationName||a.transitionProperty||a.effect.getTiming().iterations===Infinity)",timeout=6000)
            p.evaluate('scrollTo(0,0)');p.wait_for_timeout(100)
            if SHOTS:p.screenshot(path=f"{SHOTS}/ax-{w}-{path.strip('/').replace('/','_') or 'home'}.png")
            p.context.close()
def wide(b):pages(b,(1280,))
def phone(b):pages(b,(390,))
def switch(b):
    c=ctx(b);p=c.new_page();p.goto(URL+'/');p.wait_for_selector('.ax-bg',state='attached');assert p.evaluate(RUNNING)>2
    p.locator('[data-profile]').first.click();t=p.locator('[data-motion-toggle]');expect(t).to_have_text('Выключить анимации');t.click();expect(t).to_have_text('Включить анимации')
    assert p.evaluate(RUNNING)==0;p.reload();p.wait_for_function("document.documentElement.dataset.ax==='off'");assert p.evaluate(RUNNING)==0;c.close()
    c=ctx(b,reduced_motion='reduce');p=c.new_page();p.goto(URL+'/');p.wait_for_timeout(600);assert p.evaluate(RUNNING)==0;c.close()
def offline(b):
    c=ctx(b);p=c.new_page();p.goto(URL+'/send');p.locator('.drop-frame:not([data-wait])').wait_for();expect(p.locator('.drop-offline ol')).to_be_hidden()
    p.add_init_script("Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>!window.cut});window.cut=!sessionStorage.back");p.route('**/api/drop*',lambda r:r.abort())
    p.reload();expect(p.locator('.drop-offline')).to_contain_text('Точку доступа',timeout=20000);expect(p.locator('.drop-offline ol')).to_be_visible();expect(p.get_by_text('Нет интернета на этом компьютере')).to_be_visible(timeout=30000)
    if SHOTS:p.screenshot(path=SHOTS+'/ax-offline.png',full_page=True)
    p.unroute('**/api/drop*');p.evaluate("cut=false;dispatchEvent(new Event('online'))");p.locator('.drop-frame:not([data-wait])').wait_for(timeout=15000);expect(p.get_by_text('Ждём телефон')).to_be_visible();c.close()
with sync_playwright() as w:
    b=w.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    for n in sys.argv[1:] or ['wide','phone','switch','offline']:globals()[n](b);print('PASS',n,flush=True)
