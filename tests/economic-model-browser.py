import re,sys
from pathlib import Path
from runpy import run_path
from playwright.sync_api import expect
run=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))['run_checks']
def t32(page,lang,offline):
    p=page.locator
    page.evaluate('Math.random=()=>.99')
    def action(js): return p(f'button[onclick="{js}"]')
    def number(selector,expected):
        val=re.sub(r'[^0-9+−-]','',p(selector).inner_text()).replace('−','-')
        assert int(val)==expected,(selector,val,expected)
    def edit(value):
        p('#econExpenseInput').fill(value);p('#econExpenseInput').press('Enter')
    action('startNewGame()').click()
    expect(p('#econModelTitle')).to_contain_text('Оқу моделі' if lang=='kk' else 'Учебная модель')
    expect(p('label[for=econExpenseInput]')).to_contain_text('₸/ай' if lang=='kk' else '₸/месяц')
    number('#balance',3000);number('#econBaselineBalance',500);number('#econComparedBalance',500)
    action('nextMonth()').click();number('#econReportBase',-2500);number('#econReportClosing',500)
    p('button[onclick="showMainMenu()"]:visible').click();action('startNewGame()').click()
    edit('');expect(p('#econExpenseInput')).to_have_attribute('aria-invalid','true')
    expect(p('#econExpenseFeedback')).to_contain_text('шығынды' if lang=='kk' else 'Укажите')
    edit('2000abc');expect(p('#econExpenseInput')).to_have_attribute('aria-invalid','true')
    number('#econComparedBalance',500);number('#balance',3000)
    p('#econExpenseCancel').press('Enter');expect(p('#econExpenseInput')).to_have_value('2500');expect(p('#econExpenseInput')).to_be_focused()
    expect(p('#econExpenseFeedback')).to_have_text('')
    edit('-1');expect(p('#econExpenseInput')).to_have_attribute('aria-invalid','true')
    p('#econExpenseInput').press('Escape');expect(p('#econExpenseInput')).to_have_value('2500')
    edit('0');number('#econComparedBalance',3000)
    edit('2000');number('#econBaselineBalance',500);number('#econComparedBalance',1000);number('#econDifference',500)
    action('nextMonth()').click();number('#econReportBase',-2000);number('#econReportClosing',1000)
    if lang=='kk':
        for title in ('Кірістер','Шығыстар','Ілгерілеу'):
            expect(p('.monthly-report')).to_contain_text(title)
    expect(p('#current-month')).to_have_text('Ақпан' if lang=='kk' else 'Февраль')
    action('saveGame()').click()
    expect(p('#notifications-list')).not_to_have_text('')
    action("switchTab('shop-tab')").click()
    p('button[onclick="showMainMenu()"]:visible').click();action('startNewGame()').click()
    number('#balance',3000);expect(p('#current-month')).to_have_text('Қаңтар' if lang=='kk' else 'Январь')
    expect(p('#bank-tab')).to_have_class(re.compile(r'\bactive\b'))
    expect(p('.monthly-report')).to_have_count(0);expect(p('#notifications-list .notification-item')).to_have_count(1)
    expect(p('#econExpenseInput')).to_have_value('2500');number('#econComparedBalance',500)
    p('button[onclick="showMainMenu()"]:visible').click();action('loadGame()').click()
    number('#balance',1000);expect(p('#econExpenseInput')).to_have_value('2000');number('#econComparedBalance',1000)
    assert p('#econExpenseCancel').bounding_box()['height']>=44
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1 && document.getElementById("game-screen").scrollWidth<=innerWidth+1')
    return 'controlled +500; actual report uses basis once; invalid/blank/cancel, zero, localized RU/KK, reset and prior save'
if __name__=='__main__':sys.exit(run([('T32','/app/economic-simulator.html',t32)]))
