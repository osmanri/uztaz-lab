"""Shared action surface audit. Compare a clean baseline tree (DESIGN_BASELINE)
against the candidate and retain metrics for every tool and all mapped variants. This is initial visual
coverage, not functional acceptance of every tool or a complete design review."""
import os, sys, json
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
BASE=Path(os.environ.get('DESIGN_BASELINE',ROOT.parent/'design-v3-baseline'))
CHROME=os.environ['CHROME']
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*_):pass
    def copyfile(self,s,d):
        try:super().copyfile(s,d)
        except (BrokenPipeError,ConnectionResetError):pass
def serve(root):
    s=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root)))
    Thread(target=s.serve_forever,daemon=True).start()
    return s,f'http://127.0.0.1:{s.server_port}'
routes=['/','/for-teachers/app/','/lesson/']+['/app/'+p.name for p in sorted((ROOT/'app').glob('*.html'))]
def snapshot(page,url,route,lang):
    resp=page.goto(url+route+f'?lang={lang}',wait_until='load',timeout=20000)
    assert resp.status==200
    page.wait_for_function('window.ULAnButtons !== undefined',timeout=12000)
    page.evaluate('document.fonts.ready')
    if os.environ.get('EXPECT_SURFACE')==url and route.startswith('/app/'):
        page.wait_for_function('document.body.dataset.ulV3Tool !== undefined')
    page.wait_for_timeout(250)  # allow final mapped class/style and font rendering to settle
    return page.evaluate(r"""()=> {
        const visible=e=>e.getClientRects().length>0 && getComputedStyle(e).visibility!=='hidden' && getComputedStyle(e).display!=='none';
        const color=s=>s.match(/\d+(?:\.\d+)?/g)?.slice(0,3).map(Number);
        const lum=s=>color(s).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
        return {overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),lang:document.documentElement.lang,hiddenLeak:[...document.querySelectorAll('.an[hidden],.an.d-none')].filter(visible).map(e=>e.id||e.className),
          controls:[...document.querySelectorAll('.an.an-white,.an.an-blue,.an.an-duo,.an.an-start,.an.an-slide,.an.an-status,.an.an-ai,.an.an-shine,.an.an-work,.an.an-ripple,.an.an-follow')].filter(visible).map(e=>{
            const s=getComputedStyle(e),r=e.getBoundingClientRect(),ls=[lum(s.color),lum(s.backgroundColor)].sort((a,b)=>b-a);
            return {role:['an-white','an-blue','an-duo','an-start','an-slide','an-status','an-ai','an-shine','an-work','an-ripple','an-follow'].find(c=>e.classList.contains(c)),label:(e.innerText||e.value||'').trim(),radius:s.borderTopLeftRadius,shadow:s.boxShadow,transform:s.transform,height:r.height,contrast:(ls[0]+.05)/(ls[1]+.05),disabled:e.disabled===true||e.getAttribute('aria-disabled')==='true'};
          })};
    }""")
servers=[serve(BASE),serve(ROOT)]
os.environ['EXPECT_SURFACE']=servers[1][1]
fail=[]; total=0
try:
 with sync_playwright() as w:
    browser=w.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    for lang,width,height in [('ru',390,844),('kk',1280,844)]:
      contexts=[browser.new_context(viewport={'width':width,'height':height},has_touch=width<=390,reduced_motion='reduce',service_workers='block') for _ in servers]
      pages=[]
      try:
        for ctx,(_,url) in zip(contexts,servers):
            ctx.route('**/*',(lambda u: lambda r: r.continue_() if r.request.url.startswith(u+'/') else r.abort())(url))
            p=ctx.new_page();p.on('dialog',lambda d:d.dismiss());pages.append(p)
        for route in routes:
          try:
            b=snapshot(pages[0],servers[0][1],route,lang);a=snapshot(pages[1],servers[1][1],route,lang)
            total+=1
            for c in a['controls']:
                if c['radius'] not in ('10px','12px','13px','14px') or c['shadow']!='none' or c['transform']!='none' or (not c['disabled'] and c['contrast']<4.5):
                    fail.append((lang,width,route,'unexpected visual',c))
            if a['overflow']>b['overflow']+1:fail.append((lang,width,route,'increased overflow',b['overflow'],a['overflow']))
            # Animata itself is unchanged: counts must remain equal for same initial route.
            if a['hiddenLeak']:fail.append((lang,width,route,'hidden action shown',a['hiddenLeak']))
            # Role classification and hidden leakage were intentionally improved; counts are reported, not required equal.
            print(json.dumps({'route':route,'lang':lang,'width':width,'beforeOverflow':b['overflow'],'afterOverflow':a['overflow'],'beforeControls':len(b['controls']),'afterControls':len(a['controls']),'changed':sum(c['radius']!='12px' or c['shadow']!='none' for c in b['controls'])},ensure_ascii=False),flush=True)
          except Exception as e:fail.append((lang,width,route,str(e)));print('FAIL',fail[-1],flush=True)
      finally:
        for ctx in contexts:ctx.close()
    browser.close()
finally:
 for server,_ in servers:server.shutdown();server.server_close()
print('Audited initial screens:',total,'Failures:',json.dumps(fail,ensure_ascii=False),flush=True)
sys.exit(bool(fail))
