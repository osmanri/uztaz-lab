"""U04. Real home entry, physical button hit points and isolated synthetic teacher work."""
import json
from pathlib import Path
from runpy import run_path
from urllib.parse import urlsplit
from playwright.sync_api import expect

h=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
FixtureServer=run_path(str(Path(__file__).with_name('catalog-tokens-browser.py')))['FixtureServer']

# A warm HTTP disk-cache hit would also work offline, but would not prove that the
# app's own saved-page/asset caches are sufficient. Don't store fixture responses in HTTP cache.
class NoHttpCache(h['Quiet']):
    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        super().end_headers()

def verify(p,lang,cold):
    q=p.locator;mobile=p.evaluate('navigator.maxTouchPoints>0')
    fixture=FixtureServer.active;fixture.disconnected=cold
    marker='U04 · Синтетика ӘІ'
    def tap(sel):
        el=q(sel) if isinstance(sel,str) else sel
        if mobile: el.tap()
        else: el.press('Enter')
    def visit(sel,path):
        with p.expect_response(lambda r:r.request.is_navigation_request() and urlsplit(r.url).path.rstrip('/')==path.rstrip('/') and r.status==200) as res,p.expect_event('domcontentloaded'):
            tap(sel)
        if cold: assert res.value.from_service_worker and res.value.headers.get('server-timing')=='ul-saved' and not p.evaluate('navigator.onLine'),(path,res.value.from_service_worker,res.value.headers,p.evaluate('navigator.onLine'))
    def enter():
        visit('.td-more a[href="/sor-builder"]','/sor-builder')
        p.wait_for_function('sbImport.textContent.trim()!==""')
        p.evaluate('document.fonts.ready')
    def snap():
        return p.evaluate('()=>[localStorage.ul_sor_current||null,localStorage.ul_sor_works||null]')
    def point(el):
        return el.evaluate('''e=>{let r=e.getBoundingClientRect(),n=document.querySelector('.tabbar').getBoundingClientRect(),x=r.x+r.width/2,c=r.y+r.height/2,b=r.bottom-2;return {x,center:c,bottom:r.bottom,top:r.top,h:r.height,w:r.width,nav:n.height?n.top:innerHeight,centerOK:e.contains(document.elementFromPoint(x,c)),bottomOK:e.contains(document.elementFromPoint(x,b)),scroll:scrollY}}''')
    def open_example(pos):
        e=q('#sbExample')
        if mobile:p.touchscreen.tap(pos['x'],pos['bottom']-2 if cold else pos['center'])
        else:
            # Focus via real Tab order. Programmatic focus is only the starting location for the walk.
            q('#sbNew').focus();p.keyboard.press('Tab');expect(e).to_be_focused();p.keyboard.press('Enter')
        expect(q('#sbGrade')).to_have_value('5')
    def import_review():
        template=dict(format='ustaz-assessment-v1',kind='СОР',subject='U04 import ӘІ',section='Mock section',tasks=[dict(text='3 + 5',points=[1])])
        with p.expect_file_chooser() as chooser:tap('#sbImport')
        chooser.value.set_files(dict(name='u04.ustaz.json',mimeType='application/json',buffer=json.dumps(template,ensure_ascii=False).encode()))
        expect(q('#sbExchange[open]')).to_be_visible();expect(q('#sbExchangeBody')).to_contain_text('3 + 5')
    def safe_confirm():
        tap('#sbExample');sheet=q('dialog.ui-sheet[open]');expect(sheet).to_be_visible()
        tap(sheet.locator('.ui-row').last);expect(sheet).to_be_hidden();expect(q('#sbGrade')).to_have_value('5')
        # Sample opened from a filled draft must win over the sheet's asynchronous opener restoration.
        p.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');expect(q('#sbSubj')).to_be_focused()
    try:
        if cold:
            # Prove the previous browser session's real draft is primary, then remove only our fixtures
            # in this disposable profile to test the genuine first-use layout again offline.
            enter();expect(q('#sbSubj')).to_have_value(marker)
            visit('header a.brand-logo','/')
            p.evaluate("()=>{localStorage.removeItem('ul_sor_current');localStorage.removeItem('ul_sor_works')}")
        enter();expect(q('#sbWorks')).to_be_hidden()
        labels=[q(x).inner_text().strip() for x in ('#sbNew','#sbExample','#sbImport')]
        assert labels[0]==('Начать с нуля' if lang=='ru' else 'Басынан бастау'),labels
        assert labels[1]==('Открыть пример' if lang=='ru' else 'Мысалды ашу'),labels
        assert labels[2]==('Открыть шаблон из файла' if lang=='ru' else 'Файлдан үлгіні ашу'),labels
        boxes=[point(q(x)) for x in ('#sbNew','#sbExample','#sbImport')]
        for box in boxes:
            assert box['scroll']==0 and box['centerOK'] and box['bottomOK'] and box['bottom']<=box['nav'] and min(box['w'],box['h'])>=44,(labels,boxes)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        open_example(boxes[1]);expect(q('#sbSaved')).to_contain_text('бөлек' if lang=='kk' else 'отдельная')
        assert snap()==[None,None],('opening a pristine sample wrote local data',snap())
        visit('header a.brand-logo','/');enter();tap('#sbNew');expect(q('#sbSubj')).to_be_focused()
        import_review();p.keyboard.press('Escape');assert snap()==[None,None]
        # Metadata alone is already a teacher draft. No artificial identifiers/keys are seeded.
        q('#sbSubj').fill(marker);p.wait_for_function('localStorage.ul_sor_current && JSON.parse(localStorage.ul_sor_works).length===1')
        old=snap();tap('#sbExample');expect(q('dialog.ui-sheet[open]')).to_be_visible();p.keyboard.press('Escape')
        expect(q('#sbExample')).to_be_focused();assert snap()==old
        safe_confirm();assert snap()==old
        visit('header a.brand-logo','/');enter();expect(q('#sbSubj')).to_have_value(marker);assert snap()==old
        url=p.url.split('?')[0]+'?example=1';p.goto(url);expect(q('#sbSubj')).to_have_value(marker);assert snap()==old
        # Editing the sample explicitly creates a separate draft, never mutating the teacher's record.
        safe_confirm();q('#sbGrade').fill('U04 copy');p.wait_for_function('JSON.parse(localStorage.ul_sor_works).length===2')
        rows=json.loads(snap()[1]);assert json.loads(old[1])[0]==rows[1] and rows[0]['grade']=='U04 copy' and rows[0]['id']!=old[0]
        q('#sbWorks').select_option(old[0]);expect(q('#sbSubj')).to_have_value(marker)
        import_review();tap('#sbAccept');expect(q('#sbSubj')).to_have_value('U04 import ӘІ')
        rows=json.loads(snap()[1]);assert len(rows)==3 and any(row['id']==old[0] and row['subject']==marker for row in rows)
        q('#sbWorks').select_option(old[0]);expect(q('#sbSubj')).to_have_value(marker)
        if not cold:h['wait_for_cache'](p,['/','/sor-builder/'])
        return f'{labels}; sample y={boxes[1]["top"]:.0f}..{boxes[1]["bottom"]:.0f}, nav y={boxes[1]["nav"]:.0f}; touch/Tab, import, draft + explicit copy'
    except Exception:
        import traceback;traceback.print_exc();raise
    finally: fixture.disconnected=False
if __name__=='__main__':
    h['run_checks'].__globals__.update(ThreadingHTTPServer=FixtureServer,Quiet=NoHttpCache)
    raise SystemExit(h['run_checks']([('U04','/',verify)]))
