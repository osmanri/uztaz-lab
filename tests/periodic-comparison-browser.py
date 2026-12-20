"""Check that comparison follows selection order, language and the actual exported table."""
import csv, io, re
from pathlib import Path
from runpy import run_path
from playwright.sync_api import expect

run = run_path(str(Path(__file__).with_name("timeline-and-map-browser.py")))["run_checks"]

def compare(page, lang, offline):
    p = page.locator
    def press(selector):
        target = p(selector)
        if page.evaluate('navigator.maxTouchPoints>0'):
            target.tap()
        else:
            target.press('Enter')
    if offline and p('#ulOffline button').is_visible():
        press('#ulOffline button')
    press('[data-tab="tab-compare"]')
    selectors = [p('#compareSelect'+str(n)) for n in (1,2,3)]
    def choose(*ids):
        for sel, ident in zip(selectors, ids):
            sel.select_option(str(ident))
    def numbers(left, right, shells):
        text = p('#compareInsights').inner_text()
        assert left in text and right in text and shells in text, text
    choose(8, 6, 0)
    numbers('O (8) > C (6)', 'O (6)', 'C (4)')
    choose(6, 8)
    numbers('C (6) < O (8)', 'C (4)', 'O (6)')
    choose(2, 10)
    numbers('He (2) < Ne (10)', 'He (2)', 'Ne (8)')
    rows = p('#compareTable tbody tr')
    assert rows.count()==13
    assert rows.last.locator('td').all_text_contents()==['2', '8']
    assert rows.last.locator('.same-highlight').count()==0
    press('.lang-btn[data-lang=' + ('kz' if lang=='ru' else 'ru') + ']')
    assert [s.input_value() for s in selectors]==['2','10','0']
    expect(p('#compareTable thead th').first).to_have_text('Қасиет' if lang=='ru' else 'Свойство')
    press('.lang-btn[data-lang=' + ('ru' if lang=='ru' else 'kz') + ']')
    for n, sel in enumerate(selectors,1):
        expect(sel).to_have_accessible_name(re.compile(str(n)))
    choose(8, 8)
    expect(p('#compareInsights')).to_contain_text('один и тот же элемент' if lang=='ru' else 'бірдей элемент')
    assert p('#compareTable td.same-highlight').count()==0
    choose(2, 10, 8)
    unknown = 'неизвестно' if lang=='ru' else 'белгісіз'
    en_field = rows.nth(7)
    assert en_field.locator('td').all_text_contents()==[unknown,unknown,'3.44']
    assert en_field.locator('.same-highlight').count()==0
    with page.expect_download() as action:
        press('#btnExportCompareCsv')
    download = action.value
    assert download.suggested_filename=='elements_comparison.csv'
    raw = download.path().read_bytes()
    assert raw.startswith(b'\xef\xbb\xbf') and b'\r\n' in raw
    content = list(csv.reader(io.StringIO(raw.decode('utf-8-sig')), delimiter=';'))
    assert len(content)==14 and all(len(row)==4 for row in content)
    assert content[0]==(['Свойство','Гелий (He)','Неон (Ne)','Кислород (O)'] if lang=='ru' else ['Қасиет','Гелий (He)','Неон (Ne)','Оттек (O)']),content[0]
    assert content[1][1:]==['2','10','8'] and content[8][1:]==[unknown,unknown,'3,44']
    for cells, tr_row in zip(content[1:],rows.all()):
        html=tr_row.locator('th,td').all_inner_texts()
        assert cells==[re.sub(r'^(-?\d+)\.(\d+)$',r'\1,\2',value) for value in html], (cells, html)
    assert p('html').evaluate('e=>e.scrollWidth<=innerWidth+1')
    return 'O/C in both orders, He/Ne outer shell, repeated element, live language switch and 13 CSV rows'

if __name__=='__main__':
    raise SystemExit(run([('R23 chemistry comparison', '/app/periodic-table.html', compare)]))
