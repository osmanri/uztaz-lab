import sys
from pathlib import Path
from runpy import run_path
from playwright.sync_api import expect
run=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))['run_checks']
def t01(page,lang,offline):
    p=page.locator
    def mode(x):p('#btnMode'+x).press('Enter')
    skip,add=p('#btnSkipStage'),p('#btnAddMinute')
    expect(skip).to_be_hidden();expect(add).to_be_visible()
    assert skip.evaluate("e=>e.hidden&&getComputedStyle(e).display==='none'")
    mode('Pomodoro');expect(skip).to_be_visible();expect(add).to_be_hidden()
    skip.press('Enter');expect(skip).to_be_visible()
    mode('Stopwatch');expect(skip).to_be_hidden();expect(add).to_be_hidden()
    mode('Countdown');expect(skip).to_be_hidden();expect(add).to_be_visible()
    p('[onclick="applyPreset(5)"]').press('Enter');expect(p('#timerDigits')).to_have_text('05:00')
    page.clock.install()
    p('#btnMainAction').press('Enter');page.clock.run_for(2100);p('#btnMainAction').press('Enter')
    expect(p('#timerDigits')).to_have_text('04:58')
    other=page.context.new_page();other.bring_to_front();page.clock.run_for(2500)
    page.bring_to_front();other.close();expect(p('#timerDigits')).to_have_text('04:58')
    p('#btnReset').press('Enter');expect(p('#timerDigits')).to_have_text('05:00')
    if page.evaluate('document.fullscreenEnabled'):
        p('#fsBtn').press('Enter');expect(p('#fsExit')).to_be_visible()
        p('#fsExit').press('Enter');expect(p('#fsExit')).to_be_hidden()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    return 'Pomodoro-only skip, countdown-only add, 5min/pause/tab/reset (simulated clock), fullscreen where available'
if __name__=='__main__':sys.exit(run([('T01','/app/countdown.html',t01)]))
