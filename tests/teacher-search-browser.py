"""U02. Query the actual joined action/app results, not a mocked index."""
from pathlib import Path
from runpy import run_path
from urllib.parse import urlsplit
import os,re
from playwright.sync_api import expect
root=Path(os.environ.get('U02_CHECKOUT',Path(__file__).resolve().parents[1]));h=run_path(str(root/'tests/timeline-and-map-browser.py'))
math='/app/math-task-generator.html';cw='/app/crossword-generator.html';timer='/lesson#board'
cases={
    'СОР':['/sor-builder','/sor-analysis'],'БЖБ':['/sor-builder','/sor-analysis'],'СОЧ':['/sor-builder','/sor-analysis'],'ТЖБ':['/sor-builder','/sor-analysis'],
    'отчёт':['/sor-analysis'],'есеп':['/sor-analysis',math],'баллы':['/sor-analysis'],
    'таймер':[timer,'/app/countdown.html'],'3 минуты':[timer,'/app/countdown.html'],'3 минут':[timer,'/app/countdown.html'],
    'жеребьёвка':['/app/randomizer.html'],'топқа бөлу':[timer,'/app/randomizer.html'],'с телефона':['/my#send'],'телефоннан':['/my#send'],
    'без интернета':['/my#guide'],'интернетсіз':['/my#guide'],'кроссворд':[cw],'сөзжұмбақ':[cw],
    'математические задачи':[math],'математикалық есептер':[math],'есеп шығару':[math],
    '  С    ТЕЛЕФОНА  ':['/my#send'],'  3   МИНУТЫ  ':[timer,'/app/countdown.html'],
    'топқа бөлу таймер':[timer],'  СӨЗЖҰМБАҚ  ':[cw]}
def verify(p,lang,offline):
    q=p.locator;touch=p.evaluate('navigator.maxTouchPoints>0');inp=q('#catalogSearchInput')
    def hit(node):
        if isinstance(node,str):node=q(node)
        if touch:node.tap()
        else:node.press('Enter')
    def visit(node,path):
        with p.expect_response(lambda r:r.request.is_navigation_request() and urlsplit(r.url).path.rstrip('/')==path and r.status==200) as resp,p.expect_event('domcontentloaded'):
            hit(node)
        if offline:assert resp.value.from_service_worker and not p.evaluate('navigator.onLine')
    def ranked():
        return p.evaluate("""()=>[...document.querySelectorAll('#catalogActions a')].map(e=>e.getAttribute('href')).concat([...document.querySelectorAll('#catalogGrid .catalog-card:not(.is-hidden)')].sort((a,b)=>Number(a.style.order)-Number(b.style.order)).map(e=>e.querySelector('.catalog-card-actions a').getAttribute('href')))""")
    visit('.td-all a[href="/for-teachers/app"]','/for-teachers/app')
    for term,want in cases.items():
        inp.fill(term);expect(inp).to_have_value(term);res=ranked()
        assert all(k in res[:3] for k in want),(term,want,res[:7]);assert len(res)==len(set(res)),(term,res)
        if term in ['математикалық есептер','есеп шығару']:assert res[0]==math and '/sor-analysis' not in res
        if q('#catalogActions a').count():expect(q('#catalogActions .catalog-actions-title')).to_have_text('Сайттағы әрекеттер' if lang=='kk' else 'Действия на сайте')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    # Filter-only recovery must preserve raw spaces, spelling, capitalization, and focus.
    raw='  СӨЗЖҰМБАҚ  ';inp.fill(raw);hit('.catalog-chip[data-group=lesson]');empty=q('#catalogEmptyState');btn=q('#catalogEmptyResetBtn')
    expect(empty).to_be_visible();expect(btn).to_have_text('Сүзгілерді алып тастау' if lang=='kk' else 'Снять фильтры');expect(inp).to_have_value(raw)
    hit(btn);expect(inp).to_have_value(raw);expect(inp).to_be_focused();expect(empty).not_to_be_visible();assert ranked()[0]==cw
    # A genuinely unknown query without filters must remain usable and must not silently strip Kazakh letters.
    special='  Ә Ғ Қ Ң Ө Ұ Ү Һ І  98765  ';inp.fill(special);expect(empty).to_be_visible();expect(inp).to_have_value(special)
    expect(btn).to_have_text('Сұрауды өзгерту' if lang=='kk' else 'Изменить запрос');hit(btn);expect(inp).to_be_focused();expect(inp).to_have_value(special)
    hit('#catalogResetBtn');expect(inp).to_have_value('');expect(q('#catalogFoundCount')).to_contain_text('9 / 47')
    # Follow a real action and an actual app card, including the cold cached destinations.
    inp.fill(' 3 минут ');visit('#catalogActions a[href="/lesson#board"]','/lesson')
    assert urlsplit(p.url).fragment=='board';expect(q('#timer')).to_be_visible()
    back=p.go_back(wait_until='domcontentloaded')
    if back is not None and offline:assert back.from_service_worker
    expect(inp).to_have_value(' 3 минут ');inp.fill('сөзжұмбақ');card=q('.catalog-card:not(.is-hidden)[data-id=crossword-generator] .catalog-card-actions a')
    with p.context.expect_page() as out:hit(card)
    tool=out.value
    try:
        tool.wait_for_url(re.compile(r'/app/crossword-generator\.html'));tool.wait_for_load_state('domcontentloaded')
        assert tool.locator('button:visible').count()>0
        if offline:assert not tool.evaluate('navigator.onLine')
    finally:tool.close()
    if not offline:h['wait_for_cache'](p,['/','/for-teachers/app/','/lesson/','/app/crossword-generator.html'])
    return str(len(cases))+' actual top-3 queries; distinct actions/apps; filter-only reset retains exact input; real board/crossword'
if __name__=='__main__':raise SystemExit(h['run_checks']([('U02','/',verify)]))
