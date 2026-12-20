"""All 47 classroom start pages, with remote hosts blocked; exercise actions are separate."""
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.async_api import async_playwright
import os, asyncio, json, sys
root=Path(os.getenv('TOOL_ROOT',Path(__file__).resolve().parents[1]))
out=Path(os.environ['TOOL_AUDIT_OUT']);out.mkdir(exist_ok=True,parents=True)
baseline='BASELINE' in os.environ
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start(); origin=f'http://127.0.0.1:{server.server_port}'
js="""() => {
 const visible=e=>e && e.getClientRects().length && getComputedStyle(e).visibility!=='hidden';
 const strip=document.querySelector('.ul-tool-brand-strip'), row=strip?.firstElementChild, brand=strip?.querySelector('#ulBrand'), nav=strip?.querySelector('.ul-catalog-return'), h=[...document.querySelectorAll('h1')].find(visible);
 const header=[...document.querySelectorAll('header')].find(visible);
 const r=e=>e?.getBoundingClientRect()||{};
 const inViewport=e=>r(e).x>=-.5&&r(e).right<=innerWidth+.5&&r(e).height>=27;
 const overflow=Math.max(0,document.documentElement.scrollWidth-innerWidth);
 let low=[];
 if(header){
 const rgb=v=>v?.match(/[.\\d]+/g)?.map(Number);
 const lum=([r,g,b])=>[r,g,b].map(i=>i/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+[.2126,.7152,.0722][i]*x,0);
 for(const e of header.querySelectorAll('*')){
 if(!visible(e)||!Array.from(e.childNodes).some(n=>n.nodeType===3&&n.textContent.trim())||!e.innerText?.trim()||getComputedStyle(e).opacity<.5)continue;
 let f=rgb(getComputedStyle(e).color),a=e, bg;
 while(a && !(bg=rgb(getComputedStyle(a).backgroundColor))?.slice(3).some(x=>x>0) && bg?.length!==3)a=a.parentElement;
 if(f&&bg){const x=lum(f),y=lum(bg);const ratio=(Math.max(x,y)+.05)/(Math.min(x,y)+.05); if(ratio<3)low.push([e.tagName+'.'+e.className,e.innerText?.slice(0,40),ratio.toFixed(2)])}
 }
 }
 return {brand:visible(brand)&&r(brand).height>=44&&inViewport(brand)&&brand.querySelector('img')?.naturalWidth>0,
 nav:visible(nav)&&inViewport(nav), gap:Math.round(r(nav).left-r(brand).right),sl:document.body.dataset.ulSlideTool,
 fam:document.body.dataset.ulV3Family,lang:document.documentElement.lang,overflow,
 art:row&&getComputedStyle(row,'::after').backgroundImage, header:header&&getComputedStyle(header).backgroundColor.replace(/^rgba[(]([0-9]+, [0-9]+, [0-9]+), 1[)]$/,'rgb($1)'),
 title:h?.innerText?.slice(0,55),low};
}"""
cases=[('ru',320),('kk',390),('ru',1280),('kk',1280)]
shot={'qr-generator','equation-trainer','adaptive-reader','board-game','economic-simulator','cell-structure','python-trainer','function-plotter','word-cloud'}
async def profile(ch,lg,wd):
 c=await ch.new_context(viewport={'width':wd,'height':850},has_touch=wd<=390,reduced_motion='reduce',service_workers='block')
 async def restrict(r):
  if r.request.url.startswith(origin+'/'):await r.continue_()
  else:await r.abort()
 await c.route('**/*',restrict);p=await c.new_page()
 results=[]
 for path in sorted((root/'app').glob('*.html')):
  rec={'slug':path.stem,'lang':lg,'width':wd}
  try:
   res=await p.goto(origin+'/app/'+path.name+'?lang='+lg,wait_until='load',timeout=20000)
   await p.locator('.ul-tool-brand-strip').wait_for(timeout=3500)
   await p.evaluate('document.fonts.ready')
   # Legacy controls transition while their JS-injected CSS is attached. Measure their
   # resting state; an infinite classroom animation must never block the audit.
   await p.evaluate("""() => Promise.allSettled(document.getAnimations().filter(a => a instanceof CSSTransition && a.playState==='running' && a.effect?.getComputedTiming().endTime<1800).map(a=>a.finished))""")
   rec.update(await p.evaluate(js))
   assert res.ok and rec['brand'] and rec['nav'] and rec['gap']>=0 and rec['lang']==lg,rec
   if not baseline:
    assert rec.get('sl') and ('/app/images/slide-tools/'+rec['sl']+'.svg?v=1') in rec['art'],rec
    if rec['header']:assert rec['header'] in ('rgb(255, 255, 255)','rgb(234, 241, 255)','rgb(230, 249, 237)','rgb(255, 240, 229)','rgb(242, 237, 255)'),rec
    if path.stem in shot and (lg,wd) in [('kk',390),('ru',1280)]:
     await p.screenshot(path=str(out/f'{path.stem}-{lg}-{wd}.png'),timeout=10000)
  except Exception as e:rec['fail']=str(e)[:500]
  results.append(rec)
 (out/f'{lg}-{wd}.json').write_text(json.dumps(results,ensure_ascii=False,indent=1));await c.close()
 print(lg,wd,'done',len(results),'fail',sum('fail' in x for x in results),flush=True)
 return results
async def main():
 async with async_playwright() as w:
  ch=await w.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-background-networking'])
  try:
   res=await asyncio.gather(*(profile(ch,*c) for c in cases))
   return any('fail' in r for group in res for r in group)
  finally:await ch.close()
try:sys.exit(asyncio.run(main()))
finally:server.shutdown();server.server_close()
