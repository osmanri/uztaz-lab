"""D11: projected synthetic board only, measured CSS/AX/PDF; not a physical last-desk test."""
from pathlib import Path
from runpy import run_path
import json,os,re,fitz
from playwright.sync_api import expect
h=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
FixtureServer=run_path(str(Path(__file__).with_name('catalog-tokens-browser.py')))['FixtureServer']
class NoHttpCache(h['Quiet']):
    def end_headers(self):self.send_header('Cache-Control','no-store');super().end_headers()
def tap(p,sel):
    node=p.locator(sel)
    if p.evaluate('navigator.maxTouchPoints>0'):node.tap()
    else:node.press('Enter')
def boundary(p,node):
    if p.evaluate('navigator.maxTouchPoints>0'):
        node.scroll_into_view_if_needed()
        rect=node.bounding_box();point=(rect['x']+rect['width']/2,rect['y']+rect['height']/2)
        assert node.evaluate('(e,xy)=>e.contains(document.elementFromPoint(...xy))',list(point))
        p.touchscreen.tap(*point) # Real hit; Playwright correctly regards aria-disabled as unavailable.
    else:node.press('Enter')
def luminance(rgb):
    vals=[v/255. for v in map(int,re.findall(r'\d+',rgb)[:3])]
    return sum((k/12.92 if k<=.04045 else ((k+.055)/1.055)**2.4)*w for k,w in zip(vals,(.2126,.7152,.0722)))
def ax(p):
    c=p.context.new_cdp_session(p)
    try:return '\n'.join(str(n.get(k,{}).get('value','')) for n in c.send('Accessibility.getFullAXTree')['nodes'] if not n.get('ignored') for k in ['name','value','description'])
    finally:c.detach()
def check(p,lang,cold):
    q=p.locator;f=FixtureServer.active;f.disconnected=cold
    try:
        with p.expect_response(lambda r:r.request.is_navigation_request() and '/lesson/' in r.url and r.status==200 or r.request.is_navigation_request() and r.url.endswith('/lesson') and r.status==200) as res,p.expect_event('domcontentloaded'):
            tap(p,'.td-run[href="/lesson#board"]')
        if cold:assert res.value.from_service_worker and res.value.headers.get('server-timing')=='ul-saved'
        expect(q('#instruction')).to_be_visible()
        full=(('Сравните две строки и объясните выбор. ' if lang=='ru' else 'Екі жолды салыстырып, таңдауды түсіндіріңіз. ')*6+'\n\nA17'+('Ә\u0301'*65)+'\n\nD11-END').strip()
        assert len(full)<500
        if not q('#names').is_visible():tap(p,'#board details summary')
        q('#names').fill('D11-PRIVATE-ROSTER');q('#instruction').fill(full);tap(p,'#time3');tap(p,'#expand')
        host=q('#p07Surface.p07-lesson');expect(host).to_be_visible();p.wait_for_function("document.fullscreenElement?.id==='p07Surface'")
        text=q('#d11Task');status=q('#d11Part');prev=q('#d11Prev');nxt=q('#d11Next')
        expect(q('.p07-clock')).to_have_text('3:00');expect(status).to_contain_text('1 / ')
        def data():
            return p.evaluate("""()=>{let h=p07Surface,t=d11Task,c=h.querySelector('.p07-clock'),s=getComputedStyle(t),v=getComputedStyle(c),b=c.getBoundingClientRect();return {w:innerWidth,h:innerHeight,scrollW:h.scrollWidth,clientW:h.clientWidth,docW:document.documentElement.scrollWidth,textSW:t.scrollWidth,textW:t.clientWidth,textSH:t.scrollHeight,textH:t.clientHeight,textTop:t.getBoundingClientRect().top,bottom:b.bottom,font:parseFloat(s.fontSize),clockFont:parseFloat(v.fontSize),fg:s.color,clockColor:v.color,bg:getComputedStyle(h).backgroundColor,controls:[...h.querySelectorAll('button:not([hidden]), input')].filter(e=>e.getClientRects().length).every(e=>{let r=e.getBoundingClientRect();return r.x>=-1&&r.right<=innerWidth+1&&r.height>=44&&(innerWidth<1024||(r.top>=-1&&r.bottom<=innerHeight+1))})}}""")
        init=data();contrast=lambda fg:(luminance(fg)+.05)/(luminance(init['bg'])+.05)
        assert contrast(init['fg'])>=7 and contrast(init['clockColor'])>=7,init
        if init['w']>=1024:assert init['font']>=36 and init['clockFont']>=72,init
        parts=[];total=int(status.inner_text().rsplit('/',1)[1].strip());assert total>=2
        for i in range(total):
            expect(status).to_have_text(('Часть ' if lang=='ru' else 'Бөлік ')+str(i+1)+' / '+str(total))
            part=text.text_content();parts.append(part);d=data()
            assert d['scrollW']<=d['clientW']+1 and d['docW']<=d['w']+1 and d['textSW']<=d['textW']+1 and d['textSH']<=d['textH']+1 and d['textTop']>=-1 and d['bottom']<=d['h'] and d['controls'],d
            assert not part.startswith('\u0301') and 'D11-PRIVATE-' not in ax(p)
            if i==0:
                expect(prev).to_have_attribute('aria-disabled','true');boundary(p,prev);assert text.text_content()==part
                if os.getenv('D11_SHOTS'):p.screenshot(path=str(Path(os.environ['D11_SHOTS'])/f'{lang}-{init["w"]}-{int(cold)}.png'))
            if i+1<total:tap(p,'#d11Next')
        assert ''.join(parts)==full and parts[-1].endswith('D11-END')
        expect(nxt).to_have_attribute('aria-disabled','true');boundary(p,nxt);assert text.text_content()==parts[-1]
        tap(p,'#d11Toggle');expect(q('#d11Controls')).to_be_hidden();expect(q('#d11Toggle')).to_have_attribute('aria-expanded','false')
        p.keyboard.press('ArrowLeft');expect(text).to_have_text(parts[-2],use_inner_text=False);p.keyboard.press('ArrowRight');assert text.text_content()==parts[-1]
        # Printing the approved task stays complete regardless of which projection part is shown.
        with fitz.open(stream=p.pdf(format='A4'),filetype='pdf') as doc:paper=' '.join(page.get_text() for page in doc)
        assert full[:18] in paper and 'D11-END' in paper and 'D11-PRIVATE-' not in paper and 'd11Controls' not in paper,paper
        tap(p,'#d11Toggle');tap(p,'#p07Timer');p.wait_for_function("document.querySelector('.p07-clock').textContent!=='3:00'")
        tap(p,'#p07Timer');held=q('.p07-clock').inner_text();tap(p,'#d11Prev');assert q('.p07-clock').inner_text()==held
        tap(p,'#d11Toggle');p.keyboard.press('Escape');expect(q('#p07Neutral')).to_be_visible()
        assert not q('#d11Task').count() and not q('#d11Toggle').count() and full[:12] not in ax(p)
        tap(p,'#p07Return');expect(q('#instruction')).to_have_value(full);expect(q('#expand')).to_be_focused()
        assert q('#clock').inner_text().lstrip('0')==held.lstrip('0')
        if not cold:h['wait_for_cache'](p,['/','/lesson/','/student-screen.html'])
        return f'{total} parts; exact content, stable timer + both keys, text {init["font"]:.1f}px {contrast(init["fg"]):.2f}:1, clock {init["clockFont"]:.1f}px {contrast(init["clockColor"]):.2f}:1, actual fullscreen/AX/PDF'
    except Exception:
        import traceback;traceback.print_exc();raise
    finally:f.disconnected=False
if __name__=='__main__':
    os.environ.setdefault('TEST_VIEWPORTS','1024x768,1366x768,1920x1080,390x844');h['run_checks'].__globals__.update(Quiet=NoHttpCache,ThreadingHTTPServer=FixtureServer)
    raise SystemExit(h['run_checks']([('D11','/',check)]))
