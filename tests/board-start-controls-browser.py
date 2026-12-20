"""R14: preset choice, actual launch, group setup and projector return.
Synthetic draft; real Chromium UI. No physical classroom visibility claim.
"""
import os,re
from pathlib import Path
from runpy import run_path
from playwright.sync_api import expect
H=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
def check(page,lang,cold):
    q=page.locator
    width=page.viewport_size['width']
    def act(loc):
        if width<700:loc.tap()
        else:loc.press('Enter')
    with page.expect_navigation(wait_until='domcontentloaded') as response:act(q('.td-run[href="/lesson#board"]'))
    assert not cold or response.value.from_service_worker
    start='Старт' if lang=='ru' else 'Бастау'
    clock=q('#clock');timer=q('#timer');quick=q('#quickThree');groups=q('#groupSettings')
    expect(timer).to_have_text(start+' · 5 мин')
    expect(groups).not_to_have_attribute('open','')
    expect(q('#groups')).to_be_hidden()
    # Shortcut on action 2, not an automatic side-effect of the home link.
    act(quick);expect(clock).to_have_text(re.compile('^(03:00|02:5[0-9])$'))
    expect(timer).to_have_text('Пауза' if lang=='ru' else 'Кідірту')
    for n in [1,10,15,3,5]:
        act(q('#time'+str(n)));expect(timer).to_have_text(start+f' · {n} мин')
        expect(q('#time'+str(n))).to_have_attribute('aria-pressed','true')
        expect(q('#board button[aria-pressed="true"][id^="time"]')).to_have_count(1)
        expect(clock).to_have_text(f'{n:02}:00')
    # Not the quick shortcut: the active preset truly runs for 5 minutes.
    act(timer);expect(timer).to_have_text('Пауза' if lang=='ru' else 'Кідірту')
    page.wait_for_function("clock.textContent.startsWith('04:')")
    act(timer);expect(timer).to_have_text(('Продолжить' if lang=='ru' else 'Жалғастыру')+' · '+clock.inner_text())
    groupInput=q('#groups')
    act(groups.locator('summary'));expect(q('#size')).to_be_visible()
    q('#size').fill('6');groupInput.fill('2');act(q('#split'))
    expect(q('#teams h3')).to_have_count(2)
    groupInput.fill('11');act(groups.locator('summary'));expect(groupInput).to_be_hidden()
    act(q('#split'));expect(groupInput).to_be_visible();expect(groupInput).to_be_focused()
    act(groups.locator('summary'));expect(groupInput).to_be_hidden()
    q('#instruction').fill('R14 · 5А');act(q('#expand'))
    expect(q('#p07Surface')).to_be_visible();expect(q('#d11Task')).to_contain_text('R14 · 5А')
    page.keyboard.press('Escape');expect(q('#p07Neutral')).to_be_visible()
    act(q('#p07Return'));expect(q('#expand')).to_be_focused();expect(q('#instruction')).to_have_value('R14 · 5А')
    width_data=page.evaluate("""()=>[document.documentElement.scrollWidth,innerWidth,
        getComputedStyle(timer).backgroundColor,getComputedStyle(quickThree).backgroundColor,
        timer.getBoundingClientRect().height,quickThree.getBoundingClientRect().height]""")
    assert width_data[0]<=width_data[1]+1 and width_data[2]!=width_data[3] and width_data[4]>=44 and width_data[5]>=(44 if width<700 else 40),width_data
    if not cold:H['wait_for_cache'](page,['/','/lesson/','/student-screen.html'])
    return '2 actions, 5 presets, actual timer, group settings and validation, focus and geometry'
if __name__=='__main__':
    os.environ.setdefault('TEST_WIDTHS','320,390,768,1280,1366')
    raise SystemExit(H['run_checks']([('R14','/',check)]))
