"""T25–T26: deterministic visible math, skipped/zero distinction, and stable composition."""
from pathlib import Path
from runpy import run_path
import re, sys
from playwright.sync_api import expect
run_checks=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))['run_checks']

def mental(page,lang,offline):
    p=page.locator
    p('#selectCount').select_option('5')
    p('#selectRange').select_option('10')
    for op in ('+','*','/'):
        option=p(f'.op-toggle-btn[data-op="{op}"].active')
        if option.count():option.click()
    page.evaluate('window.__originalRandom=Math.random;Math.random=()=>0.999999')
    p('#btnRestart').click()
    page.evaluate('Math.random=window.__originalRandom;delete window.__originalRandom')
    q=p('#equationQuestionText')
    answer=p('#answerSlot')
    def solution():
        a,b=map(int,re.findall(r'\d+',q.inner_text()))
        return a-b
    assert solution()==0
    p('#btnSubmitAnswer').click()
    expect(answer).to_have_text('?')
    expect(p('#valScore')).to_have_text('0')
    p('[data-key="0"].numpad-key').click()
    expect(answer).to_have_text('0')
    p('#btnSubmitAnswer').click()
    p('#btnSubmitAnswer').click()
    expect(p('#valScore')).to_have_text('1')
    expect(answer).to_have_text('?')
    p('#btnSkipTask').press('Enter')
    expect(p('#btnSubmitAnswer')).to_be_focused()
    wrong=q.inner_text()
    for ch in str(solution()+1):p(f'.numpad-key[data-key="{ch}"]').click()
    p('#btnSubmitAnswer').click()
    expect(answer).to_have_text('?')
    for _ in range(2):
        for ch in str(solution()):p(f'.numpad-key[data-key="{ch}"]').click()
        p('#btnSubmitAnswer').click()
        expect(answer).to_have_text('?') if _==0 else expect(p('#summaryCard')).to_be_visible()
    assert [p('#'+k).inner_text() for k in ('sumTotal','sumCorrect','sumErrors','sumSkipped')]==['5','3','1','1']
    p('#btnRetryMistakes').press('Enter')
    expect(q).to_have_text(wrong)
    expect(p('#metricTimer')).to_be_hidden()
    for ch in str(solution()):p(f'.numpad-key[data-key="{ch}"]').click()
    p('#btnSubmitAnswer').click()
    expect(p('#summaryCard')).to_be_visible()
    expect(p('#sumTotal')).to_have_text('1')
    expect(p('#sumCorrect')).to_have_text('1')
    p('#btnSummaryRestart').press('Enter')
    expect(p('#valScore')).to_have_text('0')
    expect(answer).to_have_text('?')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    return 'blank ignored, zero correct, skipped counted, one wrong retry only, duplicate Enter and restart'

def composition(page,lang,offline):
    p=page.locator
    p('#selectRange').select_option('5-10')
    p('#quickNumbersGrid button').filter(has_text=re.compile(r'^10$')).click()
    p('.mode-btn[data-tab="chips"]').press('Enter')
    slider=p('#splitRange'); formula=p('#bondFormulaText')
    def check(a):
        expect(formula).to_have_text(f'{a} + {10-a} = 10')
        expect(p('#chipsShelf .chip-group-a')).to_have_count(a)
        expect(p('#chipsShelf .chip-group-b')).to_have_count(10-a)
    slider.press('Home')
    check(0)
    for _ in range(3):slider.press('ArrowRight')
    check(3)
    p('#swapParts').press('Enter')
    check(7)
    slider.press('End')
    check(10)
    p('#chipsShelf .math-chip').nth(4).press('Enter')
    check(5)
    expect(p('#chipsShelf .math-chip').nth(4)).to_be_focused()
    p('#chipsShelf .math-chip').last.press('Enter')
    check(10)
    p('#swapParts').press('Enter')
    check(0)
    p('.mode-btn[data-tab="house"]').press('Enter')
    expect(p('#houseRoofNumber')).to_have_text('10')
    expect(p('#houseFloorsBody .house-floor')).to_have_count(11)
    for row in p('#houseFloorsBody .house-floor').all():
        assert sum(map(int,re.findall(r'\d+',row.inner_text())))==10
    p('.mode-btn[data-tab="practice"]').press('Enter')
    for row in p('#houseFloorsBody .house-floor').all():
        miss=row.locator('[data-expected]')
        fixed=sum(int(v) for v in row.locator('.window-cell:not([data-expected])').all_text_contents())
        miss.click()
        for digit in str(10-fixed):
            p(f'.key-btn[data-key="{digit}"]').click()
    p('#keypadBtnCheck').click()
    score=p('#valScore')
    expect(score).to_have_text('1')
    p('.mode-btn[data-tab="chips"]').click()
    page.evaluate('document.activeElement.blur()')
    page.keyboard.press('Enter')
    expect(score).to_have_text('1')
    page.wait_for_timeout(1100)
    expect(p('#bondTargetNum')).to_have_text('10')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    return '3+7, 7+3, zero and all ten; live chip counts, keyboard, focus, house sums'

if __name__=='__main__':
    sys.exit(run_checks([('T25','/app/mental-math.html',mental),('T26','/app/number-composition.html',composition)]))
