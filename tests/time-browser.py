"""T29: actual SVG hand angles and numeric input, AM/PM and wrap."""
from pathlib import Path
from runpy import run_path
import math, re,sys
from playwright.sync_api import expect
run_checks=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))['run_checks']

def time_clock(page,lang,offline):
    p=page.locator
    p('.mode-btn[data-tab="explore"]').press('Enter')
    field=p('#manualClockInput')
    def readout(h,m,display=None):
        expect(p('#digitalHoursText')).to_have_text(display or f'{h:02}')
        expect(p('#digitalMinutesText')).to_have_text(f'{m:02}')
        for sel,want,radius in [('#hourHand',(h%12)*30+m*.5,75),('#minuteHand',m*6,115)]:
            a=p(sel).evaluate('el=>[+el.getAttribute("x2"),+el.getAttribute("y2")]')
            rad=math.radians(want)
            expected=[160+radius*math.sin(rad),160-radius*math.cos(rad)]
            assert max(abs(x-y) for x,y in zip(a,expected))<.01,(a,expected)
    def enter(value):
        field.fill(value);field.press('Enter')
    enter('11:55');readout(11,55)
    p('[data-delta-minutes="+10"]').press('Enter');readout(12,5)
    enter('24:00')
    expect(field).to_have_attribute('aria-invalid','true')
    readout(12,5)
    p('#btnCancelTime').press('Enter')
    expect(field).to_have_value('12:05')
    expect(field).to_be_focused()
    enter('23:55');readout(23,55)
    p('[data-delta-minutes="+10"]').press('Enter');readout(0,5)
    p('#selectFormat').select_option('12')
    readout(0,5,'12')
    expect(p('#digitalPeriodTag')).to_have_text('AM')
    p('#manualPeriodBtn').press('Enter');readout(12,5,'12')
    expect(p('#digitalPeriodTag')).to_have_text('PM')
    enter('12:05');readout(12,5,'12')
    expect(p('#digitalPeriodTag')).to_have_text('PM')
    p('#selectFormat').select_option('24')
    readout(12,5)
    p('#btnResetClock').press('Enter')
    readout(12,0)
    p('#selectPrecision').select_option('hour')
    p('#selectFormat').select_option('12')
    page.evaluate('window.__rnd=Math.random;Math.random=()=>0.13')
    p('.mode-btn[data-tab="set"]').press('Enter')
    page.evaluate('Math.random=window.__rnd;delete window.__rnd')
    expect(p('#taskPromptText')).to_contain_text('3:00 AM')
    enter('15:00')
    p('#manualPeriodBtn').press('Enter')
    expect(field).to_have_value('03:00')
    score=p('#valScore');before=int(score.inner_text())
    p('#btnCheckSetClock').press('Enter')
    expect(score).to_have_text(str(before+1))
    p('.mode-btn[data-tab="explore"]').click()
    page.wait_for_timeout(1300)
    expect(p('#manualClockForm')).to_be_visible()
    p('.mode-btn[data-tab="read"]').click()
    expect(p('#manualClockForm')).to_be_hidden()
    expect(p('#digitalClockDisplay')).to_be_hidden()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    return '11:55→12:05, 23:55→00:05, exact SVG angles, invalid/cancel, AM/PM and reset'
if __name__=='__main__':
    sys.exit(run_checks([('T29','/app/time-trainer.html',time_clock)]))
