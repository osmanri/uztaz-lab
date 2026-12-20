"""A11/T03: real spinner UI, in-flight cancel and optional unique round."""
from pathlib import Path
from runpy import run_path
import re,sys
from playwright.sync_api import expect
run=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))['run_checks']
def spinner(page, lang, offline):
    p = page.locator
    if lang == 'kk' and p('html').get_attribute('lang') != 'kk':
        p('.lang-switcher [data-language=kz]').click()
    participant = ('Жанар', 'Дана', 'Аян')
    text = '\n'.join(participant)
    names=p('#namesInput'); wheel=p('#wheelCanvas'); spin=p('#spinBtnWrap')
    cancel=p('#cancelSpinBtn'); no_repeat=p('#noRepeat'); new_round=p('#newRoundBtn')
    status=p('#roundStatus'); modal=p('#winnerModal'); winner=p('#winnerName'); close=p('#closeWinner')
    touch=page.evaluate('navigator.maxTouchPoints > 0')
    page.clock.install()
    page.emulate_media(reduced_motion='no-preference')
    page.evaluate('''() => {window.t03Opens=0;const e=document.getElementById('winnerModal');new MutationObserver(()=>{if(e.open)window.t03Opens++}).observe(e,{attributes:true,attributeFilter:['open']})}''')
    def press(loc): loc.tap() if touch else loc.press('Enter')
    def count(left): expect(status).to_have_text(f'Қалды: {left} / 3' if lang=='kk' else f'Осталось: {left} из 3')
    assert p('html').evaluate('el=>el.scrollWidth<=innerWidth+1')
    expect(no_repeat).not_to_be_checked()
    expect(status).to_be_hidden();expect(cancel).to_be_hidden();expect(new_round).to_be_hidden()
    alerted=[]
    page.once('dialog', lambda d: (alerted.append(d.message), d.dismiss()))
    spin.press('Enter')
    assert alerted and re.search('Кемінде|минимум', alerted[0], re.I), alerted
    expect(names).to_be_focused()
    names.fill(text)
    spin.scroll_into_view_if_needed()
    b=spin.bounding_box();x,y=b['x']+b['width']/2,b['y']+b['height']/2
    if touch:
        page.touchscreen.tap(x,y);page.touchscreen.tap(x,y)
    else:page.mouse.dblclick(x,y)
    expect(cancel).to_be_visible();expect(spin).to_be_disabled()
    page.clock.run_for(3300)
    expect(modal).to_be_visible();assert winner.inner_text() in participant
    assert page.evaluate('window.t03Opens')==1
    expect(close).to_be_focused()
    page.keyboard.press('Escape');expect(modal).to_be_hidden();expect(spin).to_be_focused()
    press(spin);page.clock.run_for(3300);expect(modal).to_be_visible()
    assert page.evaluate('window.t03Opens')==2
    press(close);expect(modal).to_be_hidden()
    no_repeat.press('Space');expect(no_repeat).to_be_checked()
    expect(p('#noRepeatLabel')).to_have_text('Қайталамай таңдау' if lang=='kk' else 'Без повторов')
    count(3);expect(new_round).to_be_disabled()
    before=wheel.evaluate('e=>e.toDataURL()')
    press(spin);expect(cancel).to_be_visible();expect(no_repeat).to_be_disabled();expect(names).not_to_be_editable()
    page.clock.run_for(300);assert wheel.evaluate('e=>e.toDataURL()')!=before
    press(cancel);expect(cancel).to_be_hidden();expect(spin).to_be_focused()
    assert wheel.evaluate('e=>e.toDataURL()')==before
    expect(names).to_be_editable();count(3)
    press(spin);expect(cancel).to_be_visible();page.keyboard.press('Escape');page.clock.run_for(3300)
    expect(modal).to_be_hidden();count(3);assert page.evaluate('window.t03Opens')==2
    page.emulate_media(reduced_motion='reduce')
    page.clock.pause_at(page.evaluate('Date.now()') + 200)
    before=wheel.evaluate('e=>e.toDataURL()')
    press(spin);expect(cancel).to_be_visible()
    page.clock.run_for(80)
    assert wheel.evaluate('e=>e.toDataURL()')==before
    page.keyboard.press('Escape');page.clock.run_for(450)
    expect(modal).to_be_hidden();count(3)
    assert page.evaluate('window.t03Opens')==2
    found=[]
    for idx in range(3):
        if idx == 0:
            spin.scroll_into_view_if_needed()
            b=spin.bounding_box(); x=b['x']+b['width']/2; y=b['y']+b['height']/2
            physical_tap=page.touchscreen.tap if touch else page.mouse.click
            physical_tap(x,y)
            page.clock.run_for(180)
            expect(modal).to_be_hidden();count(3)
            assert wheel.evaluate('e=>e.toDataURL()')==before
            physical_tap(x,y)
        else:
            press(spin)
        page.clock.run_for(450)
        expect(modal).to_be_visible();found.append(winner.inner_text());expect(close).to_be_focused()
        assert page.evaluate('window.t03Opens')==3+idx
        if idx in (0,1):
            if idx==1:page.clock.run_for(600)
            target=close.bounding_box()
            (page.touchscreen.tap if touch else page.mouse.click)(target['x']+target['width']/2,target['y']+target['height']/2)
            if idx==0:
                expect(modal).to_be_visible()
                assert page.evaluate('window.t03Opens')==3
                expect(close).to_be_focused()
                close.press('Enter')
        else:page.keyboard.press('Escape')
        expect(modal).to_be_hidden()
        if idx<2:count(2-idx);expect(spin).to_be_focused()
    assert set(found)==set(participant),found
    expect(status).to_contain_text('Айналым аяқталды' if lang=='kk' else 'Круг завершён')
    expect(spin).to_be_disabled();expect(new_round).to_be_focused()
    wheel.click();page.clock.run_for(3300);expect(modal).to_be_hidden();assert page.evaluate('window.t03Opens')==5
    press(new_round);count(3);expect(spin).to_be_focused();expect(names).to_have_value(text)
    names.fill(text+'\n'+participant[0]);expect(status).to_contain_text('Бірдей есімдер' if lang=='kk' else 'Одинаковые имена')
    reset=p('#resetBtn').locator('..')
    page.once('dialog',lambda d:d.dismiss());reset.press('Enter');expect(names).to_have_value(text+'\n'+participant[0])
    page.once('dialog',lambda d:d.accept());reset.press('Enter');expect(names).to_have_value('')
    expect(status).to_have_text('Кемінде екі түрлі есім енгізіңіз.' if lang=='kk' else 'Введите минимум два разных имени.')
    assert p('html').evaluate('el=>el.scrollWidth<=innerWidth+1')
    return 'rapid 2=>1, cancel and Escape preserve round, three distinct winners and explicit replay; normal/reduced'
if __name__=='__main__':sys.exit(run([('T03','/app/spinner.html',spinner)]))
