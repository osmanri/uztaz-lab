"""D06: exact teacher -> pupil display -> same workspace, using synthetic records only."""
from pathlib import Path
from runpy import run_path
from urllib.parse import urlsplit
import re,json,fitz
from playwright.sync_api import expect
h=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
FixtureServer=run_path(str(Path(__file__).with_name('catalog-tokens-browser.py')))['FixtureServer']
class NoHttpCache(h['Quiet']):
    def end_headers(self):
        self.send_header('Cache-Control','no-store');super().end_headers()

def tap(page,selector):
    el=page.locator(selector) if isinstance(selector,str) else selector
    if page.viewport_size['width']<=390:el.tap()
    else:el.press('Enter')
def visit(page,sel,path,cold):
    with page.expect_response(lambda r:r.request.is_navigation_request() and urlsplit(r.url).path.rstrip('/')==path.rstrip('/') and r.status==200) as res,page.expect_event('domcontentloaded'):tap(page,sel)
    if cold:assert res.value.from_service_worker and res.value.headers.get('server-timing')=='ul-saved'
def exposed(p):
    cd=p.context.new_cdp_session(p)
    try:ax=' '.join(str(n.get(k,{}).get('value','')) for n in cd.send('Accessibility.getFullAXTree')['nodes'] if not n.get('ignored') for k in ['name','value','description'])
    finally:cd.detach()
    with fitz.open(stream=p.pdf(format='A4'),filetype='pdf') as doc:pdf=' '.join(x.get_text() for x in doc)
    return (p.locator('body').inner_text(),ax,pdf)
def board(p,lang,cold):
    visit(p,'.td-run[href="/lesson#board"]','/lesson',cold);q=p.locator
    expect(q('#board')).to_be_visible()
    marker='D06-BOARD';q('#instruction').fill(marker)
    if p.viewport_size['width']>=992:expect(q('#d06Task')).to_have_text(marker);expect(q('#d06Task')).to_be_visible()
    else:expect(q('#d06Task')).to_be_hidden()
    if not q('#names').is_visible():q('#board details summary').click()
    q('#names').fill('D06-PRIVATE-NAME')
    tap(p,'#time1');expect(q('#clock')).to_have_text('01:00');tap(p,'#timer')
    expect(q('#timer')).to_have_text('Кідірту' if lang=='kk' else 'Пауза')
    p.wait_for_function("clock.textContent.startsWith('00:') && clock.textContent!=='00:00'")
    p.evaluate("""()=>{window.d06Anchor=e=>{let r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {y:scrollY,top:r.top,hit:e.contains(hit),cover:hit&&(hit.id||hit.className)}};expand.addEventListener('click',()=>window.d06Before=d06Anchor(expand),true)}""")
    tap(p,'#expand');p.wait_for_function("document.fullscreenElement?.id==='p07Surface'")
    assert '/student-screen.html' in p.url and marker in q('#p07Surface').inner_text()
    tap(p,'#p07Timer');held=q('.p07-clock').inner_text();p.wait_for_timeout(1200)
    assert q('.p07-clock').inner_text()==held
    assert all('D06-PRIVATE' not in part and marker in part for part in exposed(p))
    tap(p,'#p07End');expect(q('#p07Neutral')).to_be_visible();tap(p,'#p07Return');expect(q('#expand')).to_be_focused()
    p.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
    before,after=p.evaluate('[d06Before,d06Anchor(expand)]')
    # Keep the same on-screen anchor, or bring it to the centre if fixed chrome obscures it.
    if p.viewport_size['width']<=390:assert after['hit'],(before,after)
    pos=abs(before['top']-after['top'])
    assert pos<=2 or abs(q('#expand').bounding_box()['height']/2+after['top']-p.viewport_size['height']/2)<3,(before,after)
    teacher_clock=q('#clock').inner_text()
    assert teacher_clock.lstrip('0')==held.lstrip('0')
    expect(q('#timer')).to_have_text(('Жалғастыру' if lang=='kk' else 'Продолжить')+' · '+teacher_clock)
    tap(p,'#expand');expect(q('.p07-clock')).to_have_text(held);tap(p,'#p07Timer')
    p.wait_for_function("s=>document.querySelector('.p07-clock').textContent!==s",arg=held)
    p.keyboard.press('Escape');tap(p,'#p07Return');expect(q('#timer')).to_have_text('Кідірту' if lang=='kk' else 'Пауза')
    tap(p,'#timer');expect(q('#instruction')).to_have_value(marker);expect(q('#names')).to_have_value('D06-PRIVATE-NAME')
    assert q('#meter').evaluate('e=>e.value')==0
    # Synthetic WebAudio stream, no physical microphone. Resolve permission only AFTER the
    # projection has ended: the old request must not silently start capture on return.
    p.evaluate('''()=>{const a=new AudioContext(),d=a.createMediaStreamDestination();window.d06Audio=a;window.d06Track=d.stream.getAudioTracks()[0];Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:()=>new Promise(ok=>{window.resolveMic=()=>ok(d.stream)})});}''')
    tap(p,'#noise');p.wait_for_function("typeof resolveMic==='function'");tap(p,'#expand');tap(p,'#p07End');tap(p,'#p07Return')
    p.evaluate('resolveMic()');p.wait_for_function("d06Track.readyState==='ended'");p.evaluate("d06Audio.close()")
    # One countdown reaching zero remains expired across both transitions.
    tap(p,'#timer');expect(q('#timer')).to_have_text('Кідірту' if lang=='kk' else 'Пауза')
    tap(p,'#expand');p.wait_for_function("document.fullscreenElement?.id==='p07Surface'")
    # Advance only the clock used in deadline comparisons. Don't virtualize native touch/RAF/fullscreen.
    p.evaluate("()=>{window.nativeD06Now=Date.now;Date.now=()=>nativeD06Now()+65000}")
    expect(q('.p07-clock')).to_have_text('0:00');p.evaluate('Date.now=nativeD06Now')
    tap(p,'#p07End');tap(p,'#p07Return');expect(q('#clock')).to_have_text('Уақыт!' if lang=='kk' else 'Время!')
    expect(q('#timer')).to_have_text(('Бастау' if lang=='kk' else 'Старт')+' · 1 мин')
def crossword(home,lang,cold):
    visit(home,'.td-all a[href="/for-teachers/app"]','/for-teachers/app',cold)
    home.locator('#catalogSearchInput').fill('сөзжұмбақ' if lang=='kk' else 'кроссворд')
    launch=home.locator('.catalog-card[data-id=crossword-generator] .catalog-card-actions a')
    if launch.get_attribute('target')=='_blank':
        with home.context.expect_page() as win:tap(home,launch)
        p=win.value
    else:
        visit(home,launch,'/app/crossword-generator.html',cold);p=home
    q=p.locator
    try:
        p.wait_for_url(re.compile('crossword-generator'));expect(q('#editorGridContainer .active-cell').first).to_be_visible()
        assert not cold or not p.evaluate('navigator.onLine')
        p.on('dialog',lambda d:d.accept())
        hidden=['ЁЖ','ЖУК','УКОЛ','ФАФА','D06-SECRET-TITLE','D06-SECRET-SUBJECT','D06-SECRET-TOPIC','D06-UNPLACED-CLUE']
        clues=['Shared D06 one','Shared D06 two','Shared D06 three',hidden[-1]]
        data=dict(title=hidden[4],subject=hidden[5],topic=hidden[6],words=[dict(word=w,clue=c) for w,c in zip(hidden,clues)])
        q('#inputImportJson').set_input_files(dict(name='d06.json',mimeType='application/json',buffer=json.dumps(data,ensure_ascii=False).encode()))
        expect(q('#unplacedWordsTags')).to_have_text('ФАФА');expect(q('#editorGridContainer .cw-letter-static')).to_have_count(0)
        if p.viewport_size['width']>=992:
            l=q('.d06-editor-layout>div').first.bounding_box();r=q('.d06-editor-layout>div').last.bounding_box()
            assert r['x']>=l['x']+l['width']-1 and abs(r['y']-l['y'])<4,(l,r)
        tap(p,'#tabStudent');q('#studentGridContainer input').first.fill('Ы')
        tap(p,'#tabPrint');q('#printTypeSelect').select_option('teacher');tap(p,'#tabTeacher')
        expect(q('#teacherGridContainer .cw-letter-static').first).to_be_visible()
        layout=q('#teacherGridContainer td').evaluate_all("cells=>cells.map(c=>[c.className,c.textContent,c.dataset.row,c.dataset.col])")
        btn=q('#btnProjectFromKey');btn.scroll_into_view_if_needed();sy=p.evaluate('scrollY')
        tap(p,'#btnProjectFromKey');p.wait_for_function("document.fullscreenElement?.id==='p07Surface'")
        assert '/student-screen.html' in p.url
        surface=q('#p07Surface');expect(surface.locator('.p07-crossword td:not(.block)')).to_have_count(sum('active-cell' in x[0] for x in layout))
        assert surface.locator('.p07-crossword td').evaluate_all("cells=>cells.every(c=>/^\\d*$/.test(c.textContent))")
        for part in exposed(p):
            assert all(w not in part for w in hidden+['Ы']),part
            assert all(c in part for c in clues[:3]),part
        tap(p,'#p07End');expect(q('#p07Neutral')).to_be_visible();assert 'Shared D06 one' not in q('body').inner_text()
        tap(p,'#p07Return');expect(btn).to_be_focused();expect(q('#viewTeacher')).to_be_visible()
        assert abs(p.evaluate('scrollY')-sy)<=2
        assert q('#teacherGridContainer td').evaluate_all("cells=>cells.map(c=>[c.className,c.textContent,c.dataset.row,c.dataset.col])")==layout
        tap(p,'#tabStudent');expect(q('#studentGridContainer input').first).to_have_value('Ы')
        tap(p,'#btnFullscreenStudent');expect(q('#p07Surface .p07-crossword')).to_be_visible();tap(p,'#p07End');tap(p,'#p07Return')
        expect(q('#studentGridContainer input').first).to_have_value('Ы')
        tap(p,'#tabEditor');tap(p,'#btnFullscreenPreview');expect(q('#p07Surface')).to_be_visible();p.reload();expect(q('#p07Surface')).to_have_count(0);assert hidden[4] not in q('body').inner_text()
    finally:
        if p!=home:p.close()
def verify(p,lang,cold):
    server=FixtureServer.active;server.disconnected=cold
    try:
        # Distinct pages share this isolated profile; no private teacher DOM is copied into the projector.
        board(p,lang,cold)
        home=p.context.new_page()
        try:
            res=home.goto(p.url.split('/lesson')[0]+'/?lang='+lang+'&d06=home')
            if cold:assert res.from_service_worker and res.headers.get('server-timing')=='ul-saved'
            crossword(home,lang,cold)
        finally:home.close()
        if not cold:h['wait_for_cache'](p,['/','/lesson/','/for-teachers/app/','/app/crossword-generator.html','/student-screen.html'])
        return 'same clock both ways, expiration once; blank numbered crossword + clues, exact teacher/solver return, AX + PDF, actual fullscreen'
    except Exception:
        import traceback;traceback.print_exc();raise
    finally:server.disconnected=False
if __name__=='__main__':
    h['run_checks'].__globals__.update(Quiet=NoHttpCache,ThreadingHTTPServer=FixtureServer)
    raise SystemExit(h['run_checks']([('D06','/',verify)]))
