"""Verify the original wordmark and exact brand fills, not merely CSS variables."""
import asyncio, json, os, re
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.async_api import async_playwright

ROOT=Path(__file__).resolve().parents[1]
source=(ROOT/'images/logo.svg').read_text().lower()
brand={'#2563eb':'rgb(37, 99, 235)','#22c55e':'rgb(34, 197, 94)','#f97316':'rgb(249, 115, 22)','#8b5cf6':'rgb(139, 92, 246)'}
assert set(brand).issubset(set(re.findall(r'#[0-9a-f]{6}\b',source)))
sw=(ROOT/'sw.js').read_text()
routes={name:json.loads(re.search(r'^const '+name+r' = (.*);$',sw,re.M).group(1)) for name in ('TOOLS','PAGES')}
assert len(routes['TOOLS'])==47
assert len(routes['PAGES'])==27
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*_): pass
server=ThreadingHTTPServer(('127.0.0.1',0),lambda *a,**kw:Handler(*a,directory=str(ROOT),**kw))
Thread(target=server.serve_forever,daemon=True).start()
origin=os.environ.get('TEST_ORIGIN',f'http://127.0.0.1:{server.server_port}').rstrip('/')
exact_cards={'.td-prep':brand['#2563eb'],'.td-run':brand['#22c55e'],'.td-check':brand['#f97316']}
failures=[]
async def do_profile(browser,lang,width):
    ctx=await browser.new_context(viewport={'width':width,'height':900},has_touch=width<500,reduced_motion='reduce',service_workers='block')
    async def intercept(route):
        if route.request.url.startswith(origin+'/'): await route.continue_()
        else: await route.abort()
    await ctx.route('**/*',intercept)
    page=await ctx.new_page()
    results={'PAGES':0,'TOOLS':0}
    for kind,paths in routes.items():
        for path in paths:
            try:
                r=await page.goto(origin+path+'?lang='+lang,wait_until='domcontentloaded',timeout=30000)
                assert r and (r.ok or (path=='/404.html' and r.status==404)),path
                sel='#ulBrand img' if kind=='TOOLS' else 'img[src*="/images/logo.svg"]'
                mark=page.locator(sel).first
                await mark.wait_for(state='visible',timeout=15000)
                await page.wait_for_function('s=>{let e=document.querySelector(s); return e?.complete && e.naturalWidth>0}',arg=sel,timeout=15000)
                assert (await mark.get_attribute('src')).split('?')[0]=='/images/logo.svg'
                bbox=await mark.bounding_box()
                assert bbox and bbox['x']>=0 and bbox['x']+bbox['width']<=width+1 and 0<=bbox['y']<240 and bbox['width']>=100,bbox
                if kind=='TOOLS':
                    assert await page.locator('#ulBrand').count()==1
                    assert await page.locator('#ulBrand').get_attribute('href')=='/'
                    band=page.locator('.ul-tool-brand-strip')
                    assert await band.evaluate('e=>getComputedStyle(e).backgroundImage')=='none'
                if path=='/':
                    for which,color in exact_cards.items():
                        card=page.locator(which)
                        await card.wait_for(state='visible',timeout=15000)
                        actual=await card.evaluate('e=>{const s=getComputedStyle(e), a=getComputedStyle(e,"::before");return [s.backgroundColor,s.backgroundImage,a.backgroundColor,a.backgroundImage,a.opacity]}')
                        assert actual==['rgb(255, 255, 255)','none',color,'none','1'],(which,actual)
                if path=='/for-teachers/app/':
                    pics=page.locator('#catalogGrid .catalog-card-image-wrap')
                    assert await pics.count()==47
                    actual=await pics.evaluate_all('els=>els.map(e=>{const t=getComputedStyle(e);return [t.backgroundColor,t.backgroundImage]})')
                    assert set(tuple(x) for x in actual)=={(c,'none') for c in brand.values()},actual
                results[kind]+=1
            except Exception as e:
                failures.append((lang,width,path,str(e)))
                print('FAIL',failures[-1],flush=True)
    if lang=='kk':
        try:
            await page.goto(origin+'/app/python-trainer.html?lang=kk',wait_until='load')
            await page.evaluate("""() => ['Көшіру','Өшіру'].forEach((label,i)=>{const b=document.createElement('button'); b.id='qa-verb-'+i;b.textContent=label;document.body.appendChild(b);})""")
            await page.wait_for_selector('#qa-verb-0.an-white')
            await page.wait_for_selector('#qa-verb-1.an-white.an-danger')
            assert not await page.locator('#qa-verb-0.an-danger').count()
        except Exception as e:
            failures.append((lang,width,'copy/delete distinction',str(e)))
    print(lang,width,results,flush=True)
    await ctx.close()
async def run():
    async with async_playwright() as w:
        browser=await w.chromium.launch(executable_path=os.environ.get('CHROME'),args=['--no-sandbox','--disable-background-networking'])
        profiles=[('ru',390),('kk',390),('ru',1280),('kk',1280)]
        if os.environ.get('CROSS_DEVICE_ONLY'): profiles=[('kk',390),('ru',1280)]
        await asyncio.gather(*(do_profile(browser,lang,width) for lang,width in profiles))
        await browser.close()
try:
    asyncio.run(run())
finally:
    server.shutdown()
assert not failures,failures
