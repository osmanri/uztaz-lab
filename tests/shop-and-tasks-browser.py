"""T23–T24: tender/cents, tasks with units, independent numeric answers."""
from pathlib import Path
from runpy import run_path
import re,sys
from subprocess import run
from playwright.sync_api import expect
run_checks=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))['run_checks']

def shop(page,lang,offline):
    p=page.locator
    money=p('#checkoutPaid');notice=p('#checkoutStatus');total=p('#cartTotalSummary');pay=p('#btnCheckout')
    def basket():
        p('#btnAdd_ball').click();p('#btnAdd_pen').click();p('#btnAdd_pen').click()
        expect(total).to_contain_text('740')
    basket()
    before=p('#cartItemsList').inner_text()
    pay.press('Enter')
    expect(notice).to_have_attribute('data-kind','missing')
    expect(money).to_be_focused()
    for value,short in [('0','740'),('700','40')]:
        money.fill(value);money.press('Enter')
        expect(notice).to_have_attribute('data-kind','short')
        expect(notice).to_contain_text(short+' ₸')
        expect(money).to_have_value(value)
        assert p('#cartItemsList').inner_text()==before
    money.fill('1000');money.press('Enter')
    expect(notice).to_have_attribute('data-kind','paid')
    expect(notice).to_contain_text('260 ₸')
    expect(total).to_have_text('0 ₸')
    expect(money).to_have_value('')
    basket()
    money.fill('740');money.press('Enter')
    expect(notice).to_have_attribute('data-kind','paid')
    expect(notice).to_contain_text(re.compile(r'(Сдача|Қайтарым): 0 ₸'))
    basket()
    money.fill('1000')
    p('#btnClearCart').press('Enter')
    expect(money).to_have_value('')
    expect(notice).to_be_hidden()
    expect(total).to_have_text('0 ₸')
    return '1000−740=260, exact zero change, missing vs zero, insufficient and clear keep cart correct'


def tasks(page,lang,offline):
    p=page.locator
    p('#selectTopic').select_option('word_problems')
    p('#selectDifficulty').select_option('medium')
    p('#selectCount').select_option('2')
    page.evaluate('window.__rnd=Math.random;Math.random=()=>0.35')
    p('#btnGenerate').click()
    page.evaluate('Math.random=window.__rnd;delete window.__rnd')
    p('#tabBtnKeys').press('Enter')
    keys=p('#keysTableBody .key-answer')
    expect(keys).to_have_count(2)
    first=keys.first
    expect(first).to_have_text('135 км')
    expect(keys.nth(1)).to_have_text('7 шт.' if lang=='ru' else '7 дана')
    field=p('#parameter_0')
    expect(field).to_have_value('3')
    field.fill('4'); field.press('Enter')
    expect(first).to_have_text('180 км')
    expect(field).to_be_focused()
    field.fill('0');field.press('Enter')
    expect(field).to_have_attribute('aria-invalid','true')
    expect(first).to_have_text('180 км')
    page.evaluate('window.print=()=>{}')
    p('#btnPrintKeys').press('Enter')
    def print_text():
        return run(['pdftotext','-layout','-','-'],input=page.pdf(prefer_css_page_size=True),capture_output=True,check=True).stdout.decode()
    key=print_text()
    assert '180' in key and 'км' in key
    page.evaluate("window.dispatchEvent(new Event('afterprint'))")
    p('#tabBtnPrint').press('Enter')
    pupil=print_text()
    assert '180' not in pupil and '135' not in pupil
    assert not re.search(r'^\s*(РУС|ҚАЗ|Нет интернета|Интернет жоқ)\s*$',pupil,re.M | re.I),pupil
    expect(p('#sheetTasksGrid .sheet-task-row')).to_have_count(2)
    expect(p('#sheetTaskTitle_0')).to_contain_text('4')
    expect(keys).to_have_count(0)
    assert '180' not in p('#sheetTaskTitle_0').inner_text()
    p('#tabBtnTest').press('Enter')
    expect(p('#tasksContainer .task-solution-drawer')).to_have_count(0)
    p('#userAns_0').fill('180 км')
    p('#userAns_1').fill('7/9')
    p('#btnCheckAnswers').click()
    expect(p('#scoreSummaryText')).to_contain_text('1 / 2')
    p('#tabBtnKeys').press('Enter')
    expect(keys).to_have_count(2)
    expect(first).to_have_text('180 км')
    return 'two solvable word tasks, units, edit time 3→4 gives 135→180, invalid preserved, pupil without key, strict scoring'

if __name__=='__main__':
    sys.exit(run_checks([('T23','/app/math-shop.html',shop),('T24','/app/math-task-generator.html',tasks)]))
