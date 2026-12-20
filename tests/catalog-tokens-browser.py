import json,os,re,sys,hashlib
from http.server import ThreadingHTTPServer
from pathlib import Path
from runpy import run_path
from playwright.sync_api import expect
run=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))['run_checks']
def metrics(loc):
    return loc.evaluate(r'''e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return {w:r.width,h:r.height,bg:s.backgroundColor,gradient:s.backgroundImage,fg:s.color,border:s.borderTopColor,borderWidth:s.borderTopWidth,outline:s.outlineWidth,outlineColor:s.outlineColor,outlineStyle:s.outlineStyle,pad:s.padding,gap:s.gap,radius:s.borderTopLeftRadius,size:s.fontSize,line:s.lineHeight,font:s.fontFamily,tone:s.getPropertyValue('--catalog-tone').trim()}}''')
def lum(ch):
    return sum((v/255/12.92 if v/255<=.04045 else ((v/255+.055)/1.055)**2.4)*c for v,c in zip(ch,(.2126,.7152,.0722)))
def ratio(a,b):
    vals=lambda c:[float(x) for x in re.findall(r'[\d.]+',c)[:3]]
    low,high=sorted([lum(vals(a)),lum(vals(b))]);return (high+.05)/(low+.05)
def d02(page,lang,offline):
    css_w=page.viewport_size['width'];assert css_w in (1280,640)
    zoom=1 if css_w==1280 else 2
    cdp=page.context.new_cdp_session(page)
    cdp.send('Emulation.setDeviceMetricsOverride',{'width':css_w,'height':844//zoom,'deviceScaleFactor':zoom,'mobile':False})
    cdp.send('Network.enable');cdp.send('Network.setCacheDisabled',{'cacheDisabled':True})
    cdp.send('DOM.enable');cdp.send('CSS.enable')
    if offline:
        page.context.set_offline(False);page.context.set_offline(True)
    with page.expect_response(lambda r:r.url.endswith('/assets/fonts/golos-text.woff2')) as font_response:
        route=page.url.split('?')[0]+'?lang='+lang+'&d02='+str(css_w)+'-'+('cold' if offline else 'warm')
        nav=page.goto(route,wait_until='load')
    f=font_response.value;assert f.ok
    if offline:
        # Base harness has verified navigator.onLine false before CDP device emulation.
        # CDP metrics overwrite that hint; this socket gate and SW marker prove no origin response.
        assert nav.from_service_worker and nav.headers.get('server-timing')=='ul-saved' and FixtureServer.active.disconnected,(nav.from_service_worker,nav.headers)
        actual=page.evaluate("""async()=>{const c=await caches.open('ul-files'),r=await c.match('/assets/fonts/golos-text.woff2');if(!r)return null;const b=await r.arrayBuffer();return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).map(x=>x.toString(16).padStart(2,'0')).join('')}""")
        expected=hashlib.sha256((Path(__file__).resolve().parents[1]/'assets/fonts/golos-text.woff2').read_bytes()).hexdigest()
        assert actual==expected,(actual,expected)
    assert page.evaluate('devicePixelRatio')==zoom and page.evaluate('innerWidth')==css_w
    p=page.locator;heading_selector=f'.find-heading h1 .lesson-{lang}';heading=p(heading_selector)
    expect(heading).to_be_visible();expect(heading).to_have_text('Барлық құралдар' if lang=='kk' else 'Все инструменты')
    assert page.evaluate('''async txt=>{const faces=await document.fonts.load('600 16px "Golos Text"',txt);return faces.length>0&&faces.every(f=>f.status==='loaded')}''','ӘҒҚҢӨҰҮҺІ' if lang=='kk' else 'ЁёРусский')
    tree=cdp.send('DOM.getDocument')['root']['nodeId']
    node=cdp.send('DOM.querySelector',{'nodeId':tree,'selector':heading_selector})['nodeId']
    font_faces=cdp.send('CSS.getPlatformFontsForNode',{'nodeId':node})['fonts']
    assert any(x['isCustomFont'] and x['glyphCount'] and 'Golos Text' in x['familyName'] for x in font_faces),font_faces
    card=p('#catalogGrid .catalog-card[data-id=countdown]');launch=card.locator('.catalog-card-actions>a.btn-primary');guide=card.locator('.btn-how-it-works')
    assert p('#catalogGrid .catalog-card').count()==47 and p('html').evaluate('e=>e.scrollWidth<=innerWidth+1')
    box=p('#catalogSearchInput');x=p('#catalogSearchClear');initial=metrics(box)
    page.keyboard.press('Tab');box.focus();page.wait_for_timeout(280)
    focused=metrics(box);assert box.evaluate('e=>e.matches(":focus-visible")')
    box.fill('pomodoro');expect(x).to_be_visible();expect(card).to_be_visible()
    clear=metrics(x);x.press('Enter');expect(box).to_have_value('');expect(box).to_be_focused();expect(x).to_be_hidden()
    m,a,b=metrics(heading),metrics(launch),metrics(guide)
    assert a['h']>=44 and b['h']>=44 and a['gradient']=='none' and a['bg']=='rgb(37, 99, 235)'
    assert p('html').evaluate('e=>e.scrollWidth<=innerWidth+1')
    tokens=page.evaluate('''()=>Object.fromEntries(['--color-primary','--color-primary-rgb','--ul-action-primary','--color-bg','--font-sans'].map(k=>[k,getComputedStyle(document.documentElement).getPropertyValue(k).trim()]))''')
    contrasts={'searchBorder':round(ratio(initial['border'],initial['bg']),3),'guideText':round(ratio(b['fg'],b['bg']),3),'searchText':round(ratio(initial['fg'],initial['bg']),3)}
    if focused['outlineStyle']!='none':contrasts['searchFocus']=round(ratio(focused['outlineColor'],focused['bg']),3)
    print(json.dumps({'lang':lang,'zoom_equiv':zoom,'offline':offline,'font_sw':f.from_service_worker,'fonts':font_faces,'tokens':tokens,'heading':m,'search':initial,'searchFocus':focused,'clear':clear,'launch':a,'guide':b,'contrasts':contrasts},ensure_ascii=False),flush=True)
    assert contrasts['searchText']>=4.5 and contrasts['guideText']>=4.5
    if os.environ.get('D02_EXPECT_FIXED','1')=='1':
        assert contrasts['searchBorder']>=3 and contrasts.get('searchFocus',0)>=3
        assert focused['outlineStyle']=='solid' and focused['outline']=='3px'
        assert min(clear['w'],clear['h'])>=44
    return f'{zoom*100}% equivalent, actual UI/font, search+reset, no page overflow, contrast snapshot'
class FixtureServer(ThreadingHTTPServer):
    active=None
    disconnected=False
    def __init__(self,*args,**kwargs):
        super().__init__(*args,**kwargs);FixtureServer.active=self
    def process_request(self,request,client_address):
        if self.disconnected:self.shutdown_request(request)
        else:super().process_request(request,client_address)
def physical(page,lang,offline):
    fixture=FixtureServer.active;fixture.disconnected=offline
    try:return d02(page,lang,offline)
    finally:fixture.disconnected=False
if __name__=='__main__':
    # The D02 fixture compares 1280 px with its 200% (640 CSS-px) equivalent.
    os.environ.setdefault('TEST_WIDTHS','1280,640')
    run.__globals__['ThreadingHTTPServer']=FixtureServer
    sys.exit(run([('D02','/for-teachers/app/',physical)]))
