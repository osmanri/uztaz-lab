"""One submitted answer per chemistry question, including keyboard use and tab changes."""
from pathlib import Path
from runpy import run_path
from playwright.sync_api import expect
import re

run = run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))['run_checks']

def exercise(page,lang,offline):
    p = page.locator
    def tab(name):p('[data-tab="tab-'+name+'"]').press('Enter')
    def answer(group, index):
        buttons = p('#'+group+'Options button')
        btn = buttons.nth(index)
        btn.focus()
        # Two real Enter events, just like a repeated key or a second activation.
        page.keyboard.press('Enter');page.keyboard.press('Enter')
        assert buttons.count()==4
        assert all(b.is_disabled() for b in buttons.all()),group
    if offline and p('#ulOffline button').is_visible():p('#ulOffline button').press('Enter')
    tab('trainer')
    counter = p('#trainerTotal')
    base = int(counter.inner_text())
    answer('trainer',0)
    expect(counter).to_have_text(str(base+1))
    p('#btnNextTrainer').press('Space')
    assert p('#trainerOptions button').first.is_enabled()
    answer('trainer',2)
    expect(counter).to_have_text(str(base+2))
    tab('quiz')
    progress=p('#quizProgress')
    expect(progress).to_contain_text(re.compile(r'\b1 / 15$'))
    # First deliberately wrong (H, not He); later check score remains 14/15.
    answer('quiz',0)
    assert p('#quizOptions button').nth(0).evaluate("b=>b.classList.contains('wrong')")
    tab('compare');tab('quiz')
    assert p('#quizOptions button:disabled').count()==4
    expect(p('#quizFeedback')).to_be_visible()
    assert p('#quizOptions button').nth(1).evaluate("b=>b.classList.contains('correct')")
    p('#btnNextQuiz').press('Space')
    for pos,correct in enumerate((0,2,1,1,1,1,3,1,1,2,1,2,3,1),2):
        expect(progress).to_contain_text(re.compile(r'\b'+str(pos)+r' / 15$'))
        answer('quiz',correct)
        if pos==15:
            tab('table');tab('quiz');assert p('#quizOptions button:disabled').count()==4
        p('#btnNextQuiz').press('Enter')
    expect(p('#quizResultScore')).to_contain_text('14 / 15 (93%)')
    tab('table');tab('quiz');expect(p('#quizResultScore')).to_be_visible()
    p('#btnRestartQuiz').press('Enter')
    expect(p('#quizContainer')).to_be_visible();expect(progress).to_contain_text(re.compile(r'\b1 / 15$'))
    assert p('#quizOptions button:enabled').count()==4
    return 'two separate trainer attempts; repeated Enter and returning preserve first quiz answer; 14/15 = 93%; restart'

if __name__=='__main__':
    raise SystemExit(run([('R23 chemistry scoring','/app/periodic-table.html',exercise)]))
