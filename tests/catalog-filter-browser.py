"""U01: homepage to catalog, localized group facets and state across real navigation."""
import re
from pathlib import Path
from runpy import run_path
from urllib.parse import urlsplit
from playwright.sync_api import expect
h=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))

def verify(p,lang,offline):
    other='ru' if lang=='kk' else 'kk'
    q=p.locator;mobile=p.evaluate('navigator.maxTouchPoints>0')
    lk={'ru':('Экран урока','Задания для класса'),'kk':('Сабақ экраны','Сыныпқа арналған тапсырмалар')}
    def hit(loc):
        if isinstance(loc,str):loc=q(loc)
        if mobile:loc.tap(timeout=15000)
        else:loc.press('Enter')
    def chip(g):return q('.catalog-chip[data-group="'+g+'"]')
    def ids():return q('#catalogGrid .catalog-card:not(.is-hidden)').evaluate_all('els=>els.map(c=>c.dataset.id)')
    def labels(l):
        for g,v in zip(('lesson','tasks'),lk[l]):
            expect(chip(g).locator('.lesson-'+l)).to_be_visible()
            expect(chip(g).locator('.lesson-'+l)).to_have_text(v)
            expect(q('h3.catalog-group-title[data-group="'+g+'"]')).to_have_text(v)
            expect(chip(g)).to_have_accessible_name(v+' '+chip(g).locator('.chip-count').inner_text())
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    def count(g,n):expect(chip(g).locator('.chip-count')).to_have_text('('+str(n)+')')
    def selected(g):expect(chip(g)).to_have_attribute('aria-pressed','true')
    def response_for(path):
        return p.expect_response(lambda r:r.request.resource_type=='document' and urlsplit(r.url).path.rstrip('/')==path and r.status==200)
    def switch(l):
        with response_for('/for-teachers/app') as moved,p.expect_event('domcontentloaded'):hit('.lang-switch-top')
        p.wait_for_load_state('domcontentloaded')
        if offline:assert moved.value.from_service_worker
        expect(q('html')).to_have_attribute('lang',re.compile('^'+l+'(?:-|$)'))
        labels(l)
    with response_for('/for-teachers/app') as enter,p.expect_event('domcontentloaded'):hit('.td-all a[href="/for-teachers/app"]')
    p.wait_for_load_state('domcontentloaded')
    if offline:assert enter.value.from_service_worker and not p.evaluate('navigator.onLine')
    assert urlsplit(p.url).path.rstrip('/')=='/for-teachers/app'
    inp=q('#catalogSearchInput');labels(lang);selected('all');count('all',47);count('lesson',3);count('tasks',4)
    assert q('.catalog-chip[data-group]').count()==12
    assert q('.catalog-chip').evaluate_all('a=>a.every(e=>e.getBoundingClientRect().height>=44) && parseInt(getComputedStyle(a[0].parentNode).columnGap)>=8')
    # The total refers to matches, not just the first nine shown by pagination.
    assert len(ids())==9;expect(q('#catalogFoundCount')).to_contain_text('9 / 47')
    for g,n in [('tasks',4),('lesson',3)]:
        hit(chip(g));labels(lang);selected(g);count(g,n)
        assert len(ids())==n and q('#catalogGrid .catalog-card:not(.is-hidden)').evaluate_all('(es,g)=>es.every(e=>e.dataset.group===g)',g)
    raw='  ТаЙмЕр  ';inp.fill(raw);expect(inp).to_have_value(raw)
    count('lesson',1);assert ids()==['countdown'];expect(q('#catalogFoundCount')).to_contain_text('1')
    # Count every prospective group independently under the same query, not just the active group.
    hit(chip('all'));allmatches=q('#catalogGrid .catalog-card:not(.is-hidden)').evaluate_all('es=>es.map(e=>e.dataset.group)')
    count('all',len(allmatches))
    for g in q('.catalog-chip').evaluate_all('es=>es.map(e=>e.dataset.group).filter(g=>g!=="all")'):count(g,allmatches.count(g))
    hit(chip('lesson'));selected('lesson')
    with response_for('/help') as moved,p.expect_event('domcontentloaded'):hit('.find-heading a[href="/help"]')
    p.wait_for_load_state('domcontentloaded')
    if offline:assert moved.value.from_service_worker
    assert urlsplit(p.url).path.rstrip('/')=='/help'
    back=p.go_back(wait_until='domcontentloaded')
    if offline and back is not None:assert back.from_service_worker
    expect(inp).to_have_value(raw);selected('lesson');labels(lang);count('lesson',1);assert ids()==['countdown']
    switch(other);expect(inp).to_have_value(raw);selected('lesson');count('lesson',1);assert ids()==['countdown']
    # The other group yields zero results for a distinct literal without ever rewriting the teacher's text.
    hit(chip('tasks'));special='  ӘіҢ 42  ';inp.fill(special);count('tasks',0);assert ids()==[]
    expect(q('#catalogEmptyState')).to_be_visible()
    switch(lang);expect(inp).to_have_value(special);selected('tasks');count('tasks',0);assert ids()==[]
    hit('#catalogEmptyResetBtn');selected('all');expect(inp).to_have_value(special);labels(lang);count('all',0)
    hit('#catalogResetBtn');expect(inp).to_have_value('');count('lesson',3);count('tasks',4);count('all',47)
    # Dropdown facets and the visible results also use the same prospect counts.
    hit('.catalog-more-filters>summary');q('#catalogSubjectSelect').select_option('math')
    matches=q('#catalogGrid .catalog-card:not(.is-hidden)').evaluate_all('es=>es.map(e=>e.dataset.group)')
    assert len(matches)>0;count('all',len(matches));count('math',matches.count('math'))
    hit('#catalogResetBtn');count('all',47);expect(inp).to_be_focused()
    if not offline:h['wait_for_cache'](p,['/','/for-teachers/app/','/help'])
    return 'home/catalog, RU/KK chips and headings, actual group/query/select counts, Back + 2 locale reloads retain exact user text; 44px targets'

if __name__=='__main__':raise SystemExit(h['run_checks']([('U01','/',verify)]))
