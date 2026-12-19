"""Finite, local Animata adaptations. Exercise the real teacher interfaces, not fixtures.
CHROME=… TEST_WIDTHS=390,1280 MOTION_EVIDENCE=/tmp/frames python tests/tools-animata-browser.py
"""
from pathlib import Path
from runpy import run_path
import os,sys,re
from playwright.sync_api import expect
sibling=lambda n: run_path(str(Path(__file__).with_name(n)))
runner=sibling('timeline-and-map-browser.py')
t47=sibling('visual-schedule-browser.py')['t47']
t01=sibling('countdown-visibility-browser.py')['t01']
output=os.getenv('MOTION_EVIDENCE')
if output:Path(output).mkdir(parents=True,exist_ok=True)

def init(page):
    page.emulate_media(media='screen',reduced_motion='no-preference')
    page.evaluate("""() => {
      window.observedStudio=[];
      document.addEventListener('animationstart',e=>{
        if(!e.animationName.startsWith('studio-')) return;
        const a=e.target.getAnimations().find(a=>a.animationName===e.animationName);
        if(a){ window.observedStudio.push(e.animationName);a.pause(); }
      },true);
    }""")

def frames(page,element,name,lang,offline):
    anim=element.evaluate_handle('(e,n)=>e.getAnimations().find(a=>a.animationName===n)',name)
    assert anim.evaluate("a=>a.effect.getTiming().iterations===1")
    parent=element.locator('..')
    parent.scroll_into_view_if_needed()
    # Compare exact static target rectangles, not screenshots captured after an arbitrary sleep.
    before=parent.bounding_box()
    samples=[]
    for fraction in (.02,.52,1):
        anim.evaluate('(a,f)=>a.currentTime=a.effect.getTiming().duration*f',fraction)
        samples.append(element.evaluate("e=>getComputedStyle(e).transform"))
        assert parent.bounding_box()==before
        if output and lang=='ru' and not offline and page.viewport_size['width']>=768:
            parent.screenshot(path=str(Path(output)/f'{name}-{fraction}.png'),animations='allow')
    assert len(set(samples))>1,samples
    anim.evaluate('a=>a.finish()')

def arrow(page,lang,offline):
    link=page.locator('.ul-catalog-return')
    mark=link.locator('.ul-return-arrow')
    expected='Каталогқа' if lang=='kk' else 'В каталог'
    expect(link).to_have_accessible_name(expected)
    expect(link).to_have_attribute('href',re.compile(r'/for-teachers/app/\?lang='+lang))
    assert link.bounding_box()['height']>=44
    assert mark.get_attribute('aria-hidden')=='true'
    name='studio-return-point'
    assert not page.evaluate("window.observedStudio.includes('studio-return-point')")
    page.keyboard.press('Tab')
    link.focus()
    expect(link).to_be_focused()
    page.wait_for_function('n=>window.observedStudio.includes(n)',arg=name)
    assert link.evaluate('e=>e.matches(":focus-visible") && getComputedStyle(e).outlineStyle==="solid"')
    frames(page,mark,name,lang,offline)
    if page.viewport_size['width']>=768:
        page.evaluate("document.activeElement.blur();window.observedStudio.length=0")
        page.mouse.move(0,0); link.hover()
        page.wait_for_function('n=>window.observedStudio.includes(n)',arg=name)
        frames(page,mark,name,lang,offline)
    page.emulate_media(reduced_motion='reduce')
    assert mark.evaluate('e=>getComputedStyle(e).animationName')=='none'
    page.emulate_media(media='print')
    expect(link).to_be_hidden()
    page.emulate_media(media='screen',reduced_motion='no-preference')
    return link

def schedule(page,lang,offline):
    init(page)
    arrow(page,lang,offline)
    # Re-use the original end-to-end T47 assertions, including persisted completion, new day, undo/cancel, focus and language.
    page.emulate_media(reduced_motion='reduce')
    t47(page,lang,offline)
    page.emulate_media(reduced_motion='no-preference')
    # T47 reloads; attach the observation hook to the current document.
    init(page)
    target=page.locator('#scheduleItemsContainer .card-check-btn').first
    mark=target.locator('.schedule-completion-mark')
    assert target.get_attribute('aria-pressed')=='false'
    expect(mark).to_have_text('✓');assert mark.get_attribute('aria-hidden')=='true'
    expect(page.locator('.step-just-completed')).to_have_count(0)
    tap=page.evaluate('navigator.maxTouchPoints>0')
    if tap:target.tap()
    else:target.press('Space')
    expect(target).to_have_attribute('aria-pressed','true')
    expect(target).to_be_focused()
    page.wait_for_function("window.observedStudio.includes('studio-step-check')")
    frames(page,mark,'studio-step-check',lang,offline)
    expect(page.locator('.step-just-completed')).to_have_count(0)
    # Undo is accurate without success feedback; reduced-motion completion stays static.
    target.press('Space');expect(target).to_have_attribute('aria-pressed','false')
    page.emulate_media(reduced_motion='reduce')
    target.press('Space');expect(target).to_have_attribute('aria-pressed','true')
    assert mark.evaluate('e=>getComputedStyle(e).animationName')=='none'
    assert page.evaluate("window.observedStudio.filter(n=>n==='studio-step-check').length") == 1
    page.emulate_media(reduced_motion='no-preference')
    page.evaluate("document.documentElement.requestFullscreen()")
    expect(page.locator('.ul-catalog-return')).to_be_hidden()
    target.press('Space');target.press('Space')
    expect(target).to_have_attribute('aria-pressed','true')
    assert mark.evaluate('e=>getComputedStyle(e).animationName')=='none'
    page.evaluate('document.exitFullscreen()')
    return 'T47 regression; actual completion only; precise frames, disabled motion, projector, print, touch and keyboard'

def countdown(page,lang,offline):
    init(page);link=arrow(page,lang,offline)
    page.emulate_media(reduced_motion='reduce')
    t01(page,lang,offline)
    if page.evaluate('navigator.maxTouchPoints>0'):link.tap()
    else:link.press('Enter')
    page.wait_for_url(re.compile('/for-teachers/app/'))
    return 'T01 regression; physical return to catalog; 44px stationary target, bilingual label, frames'
if __name__=='__main__':sys.exit(runner['run_checks']([
    ('tool-motion/T47','/app/visual-schedule.html',schedule),
    ('tool-motion/T01','/app/countdown.html',countdown)]))
