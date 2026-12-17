"""T36: open the actual catalog card, then search, inspect, switch languages and navigate in Chromium."""
import importlib.util
import re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect
sp=importlib.util.spec_from_file_location('common',Path(__file__).with_name('timeline-and-map-browser.py'))
common=importlib.util.module_from_spec(sp);sp.loader.exec_module(common)

def periodic(initial,lang,offline):
    origin=urlsplit(initial.url)
    cat=initial.context.new_page()
    cat.goto(f'{origin.scheme}://{origin.netloc}/for-teachers/app/?lang={lang}')
    link=cat.locator('[data-id="periodic-table"] a[href="/app/periodic-table.html"]')
    cat.locator('#catalogSearchInput').fill('Менделеева')
    navs=[]
    def record(response):
        if response.request.resource_type=='document' and urlsplit(response.url).path=='/app/periodic-table.html':navs.append(response.from_service_worker)
    initial.context.on('response',record)
    with cat.expect_popup() as popup:
        link.press('Enter')
    page=popup.value
    errors=[]
    page.on('pageerror',lambda exc:errors.append(str(exc)))
    try:
        page.wait_for_load_state()
        page.set_default_timeout(4500)
        p=page.locator
        def press(sel):
            b=p(sel)
            if page.evaluate('navigator.maxTouchPoints>0'): b.tap(timeout=3500)
            else:b.press('Enter')
        def status(n):
            expect(p('#matchStatus')).to_have_text(re.compile(r': '+str(n)+'$'))
            assert p('#tableGrid .element-cell:not(:disabled)').count()==n
        def verify(symbol,num,name):
            d=p('dialog[open]')
            expect(d).to_have_accessible_name(name);expect(p('#modalName')).to_have_text(name)
            expect(p('#modalNumber')).to_have_text('#'+str(num));expect(p('#modalSymbol')).to_have_text(symbol)
            expect(p('#modalClose')).to_be_focused()
            expect(p('#modalPropBlock')).not_to_contain_text('d-орбитали')
            assert d.evaluate('d=>d.matches(":modal")')
        def close(target):
            page.keyboard.press('Escape')
            expect(p('#elementModal')).to_be_hidden()
            expect(p(target)).to_be_focused()
        def fill(v):
            p('#searchInput').fill(v)
        if offline: assert navs and navs[-1] and not page.evaluate('navigator.onLine')
        expect(p('html')).to_have_attribute('lang',lang)
        expect(p('#txt-app-title')).to_contain_text('кестесі' if lang=='kk' else 'таблица')
        press('#viewGrid');status(118)
        # Search uniquely by symbol despite many substrings, and regardless of case.
        names={'ru':('Водород','Кислород','Железо'),'kk':('Сутек','Оттек','Темір')}
        for sym,num,name in zip(('H','O','Fe'),(1,8,26),names[lang]):
            fill(' '+sym.lower()+' ');status(1)
            p('#searchInput').press('Enter');verify(sym,num,name)
            for _ in range(10):
                page.keyboard.press('Tab')
                assert p('#elementModal').evaluate('d=>d.contains(document.activeElement)') or page.evaluate('document.activeElement===document.body')
            close('#searchInput')
            fill(name);status(1);press('#openMatch');verify(sym,num,name);close('#openMatch')
        fill('no-such-element!');expect(p('#matchStatus')).to_contain_text('табылмады' if lang=='kk' else 'не найдено')
        expect(p('#openMatch')).to_be_hidden()
        press('#searchClear');expect(p('#searchInput')).to_be_focused();status(118)
        # Grid is a single tab stop: spatial arrow, boundaries and opening.
        h=p('#cell-1');h.focus();h.press('ArrowRight');expect(p('#cell-2')).to_be_focused()
        p('#cell-2').press('End');expect(p('#cell-118')).to_be_focused()
        p('#cell-118').press('Home');expect(h).to_be_focused()
        h.press('Enter');verify('H',1,names[lang][0]);expect(p('#modalBtnPrev')).to_be_disabled()
        page.keyboard.press('ArrowRight');expect(p('#modalSymbol')).to_have_text('He')
        p('#modalBtnPrev').press('Enter');expect(p('#modalClose')).to_be_focused()
        close('#cell-1')
        # Alternative large list is complete; filters constrain both presentations.
        press('#viewList');allrows=p('#elementList .element-result')
        expect(allrows).to_have_count(118)
        assert allrows.evaluate_all('bs=>bs.every((b,i)=>Number(b.dataset.num)===i+1 && b.getBoundingClientRect().height>=44)')
        p('#filterState').select_option('gas');fill('Fe');expect(allrows).to_have_count(0)
        press('#btnResetFilters');status(118)
        fill('оттегі');status(1);expect(allrows).to_have_count(1)
        press('#elementList [data-num="8"]');verify('O',8,names[lang][1]);close('#elementList [data-num="8"]')
        fill('26');status(1);press('#elementList [data-num="26"]');verify('Fe',26,names[lang][2]);close('#elementList [data-num="26"]')
        other='ru' if lang=='kk' else 'kk'
        press('.lang-btn[data-lang="'+('ru' if lang=='kk' else 'kz')+'"]')
        expect(p('html')).to_have_attribute('lang',other)
        expect(p('dialog')).to_be_hidden();expect(p('#searchInput')).to_have_value('26')
        expect(p('#viewList')).to_have_attribute('aria-pressed','true');status(1)
        press('#elementList [data-num="26"]');verify('Fe',26,names[other][2]);close('#elementList [data-num="26"]')
        press('.lang-btn[data-lang="'+('kz' if lang=='kk' else 'ru')+'"]');expect(p('html')).to_have_attribute('lang',lang)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        assert not errors, errors
        return 'catalog→app, H/O/Fe, exact symbols and names, 118 list options, focus/Esc, arrows, filters, locale'
    finally:
        initial.context.remove_listener('response',record)
        page.close();cat.close()

if __name__=='__main__':raise SystemExit(common.run_checks([('T36','/app/periodic-table.html',periodic)]))
