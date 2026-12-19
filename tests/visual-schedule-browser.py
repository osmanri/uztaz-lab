import re,sys
from pathlib import Path
from runpy import run_path
from playwright.sync_api import expect
checks=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
def t47(page,lang,offline):
    p=page.locator
    select=p('#selectSchedule'); cards=p('#scheduleItemsContainer > .visual-card-item')
    page.once('dialog',lambda d:d.accept('T47 Үш қадам'))
    p('#btnNewSchedule').press('Enter')
    original=select.input_value();expect(cards).to_have_count(0)
    expect(p('#boardScheduleTitle')).to_have_text('T47 Үш қадам')
    expect(p('#nowThenPanel dt').first).to_have_text('Сейчас' if lang=='ru' else 'Қазір')
    names=['Математика','Чтение','Рисование'] if lang=='ru' else ['Математика','Ана тілі / Оқу','Бейнелеу өнері']
    def labels():
        return cards.locator('.card-title-text').evaluate_all('nodes=>nodes.map(x=>[...x.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join(""))')
    def now_then(a,b):expect(p('#scheduleNow')).to_have_text(a);expect(p('#scheduleThen')).to_have_text(b)
    def stats(a):expect(p('#boardStatsText')).to_have_text(re.compile(r'^'+str(a)+r'\s*/\s*3\b'))
    def snapshot():return page.evaluate("window.ULPrivate.local.getItem('ustazlab_visual_schedules')")
    for idx,card_id in enumerate(['lib_math','lib_reading','lib_art']):
        btn=p(f'button[data-lib-id={card_id}]')
        if idx==0 and page.evaluate('navigator.maxTouchPoints>0'):btn.tap()
        else:btn.press('Enter')
    expect(cards).to_have_count(3);assert labels()==names
    now_then(names[0],names[1]);stats(0)
    item=cards.nth(2).get_attribute('data-item-id'); art=p(f'[data-item-id="{item}"]')
    up=art.locator('[data-action=up]');assert up.bounding_box()['height']>=44
    up.press('Space');expect(up).to_be_focused()
    expect(cards.nth(1)).to_have_attribute('data-item-id',item)
    expect(cards.first.locator('[data-action=up]')).to_be_disabled()
    order=[names[0],names[2],names[1]];assert labels()==order;now_then(names[0],names[2]);stats(0)
    done=cards.first.locator('[data-action=done]');done.press('Space')
    expect(done).to_be_focused();expect(done).to_have_attribute('aria-pressed','true');stats(1)
    expect(cards.nth(1)).to_have_attribute('aria-current','step');now_then(names[2],names[1])
    saved=snapshot()
    def confirm(invoke,proceed):
        invoke.press('Enter');dlg=p('dialog[open]');expect(dlg).to_be_visible()
        expect(dlg.locator('[data-v="0"]')).to_be_focused()
        if proceed:dlg.locator('[data-v="1"]').press('Enter')
        else:page.keyboard.press('Escape')
        expect(dlg).to_have_count(0);expect(invoke).to_be_focused()
    confirm(cards.last.locator('[data-action=delete]'),False)
    assert snapshot()==saved and labels()==order
    start=p('#btnNewDay');confirm(start,False)
    assert snapshot()==saved and select.input_value()==original;stats(1)
    confirm(start,True)
    new=select.input_value();assert new!=original and labels()==order
    stats(0);now_then(names[0],names[2]);expect(cards.first).to_have_attribute('aria-current','step')
    assert all(btn.get_attribute('aria-pressed')=='false' for btn in cards.locator('[data-action=done]').all())
    reload=page.reload()
    if offline:assert reload.from_service_worker
    expect(select).to_have_value(new);stats(0);assert labels()==order
    select.select_option(original);stats(1);now_then(names[2],names[1]);assert labels()==order
    select.select_option(new);stats(0);now_then(names[0],names[2]);assert labels()==order
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    return 'tapped/keyboard added 3, order/focus, completed/advanced, cancel unchanged, new day clone/reset marks and original after reload'
if __name__=='__main__':sys.exit(checks['run_checks']([('T47','/app/visual-schedule.html',t47)]))
