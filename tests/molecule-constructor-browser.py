"""T37: local classroom water model, independent formula, graph and stale-state checks."""
import os
import re
import sys
from pathlib import Path
from runpy import run_path
from playwright.sync_api import expect

run = run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))['run_checks']


def water_model(page, lang, offline):
    p = page.locator
    kk = lang == 'kk'
    status = p('#moleculeWaterStatus')
    touch = page.evaluate('navigator.maxTouchPoints > 0')
    h = p('#elementsPalette button[data-element=H]')
    o = p('#elementsPalette button[data-element=O]')
    add = p('#btnAddAtom')
    atoms = p('#moleculeAtomButtons button')
    svg = p('#moleculeCanvas')
    band = p('#moleculeComposition')
    name = p('#substanceName')

    def act(selector, action='Enter'):
        p(selector).press(action)

    def species(symbol):
        return p(f'#moleculeAtomButtons button[data-element="{symbol}"]')

    def totals(a, b):
        expect(p('#metricTotalAtoms')).to_have_text(str(a))
        expect(p('#metricTotalBonds')).to_have_text(str(b))
        expect(p('#atomsGroup .atom-node')).to_have_count(a)
        expect(p('#bondsGroup .bond-line')).to_have_count(b)

    def graph():
        return svg.evaluate("""svg=>{
             const atoms=Object.fromEntries([...svg.querySelectorAll('.atom-node')].map(a=>[a.dataset.id,
               [a.querySelector('text').textContent,a.transform.baseVal.getItem(0).matrix]]));
             return [...svg.querySelectorAll('.bond-line')].map(b=>{
               const hit=b.querySelector('line[stroke=transparent]');
               const symbol=(x,y)=>Object.values(atoms).find(a=>a[1].e===Number(x)&&a[1].f===Number(y))?.[0];
               return [symbol(hit.getAttribute('x1'),hit.getAttribute('y1')),
                       symbol(hit.getAttribute('x2'),hit.getAttribute('y2')),b.querySelectorAll('line').length-1];
             });
           }""")

    def initial_atoms():
        act('#btnClear')
        expect(p('#valenceOverallStatus')).to_have_attribute('data-state','empty')
        expect(status).to_have_attribute('data-state','empty')
        expect(status).to_be_hidden()
        o.press('Enter')
        page.keyboard.press('Shift+Tab')
        assert p('#elementsPalette').evaluate('e=>e.contains(document.activeElement)'), 'native palette tab order'
        o.press('Enter')
        add.press('Enter')
        h.press('Space')
        expect(h).to_have_attribute('aria-pressed','true')
        add.press('Enter'); add.press('Space')
        totals(3,0)
        expect(band).to_have_text('H — 2, O — 1')
        expect(p('#formulaDisplay sub')).to_have_text('2')
        expect(name).not_to_have_text('Су' if kk else 'Вода')
        expect(status).to_have_attribute('data-state','incomplete')

    if kk:
        # Works for first use via the site locale and for existing independent app settings.
        p('.lang-btn[data-lang=kz]').press('Enter')
    else:
        p('.lang-btn[data-lang=ru]').press('Enter')
    expect(p('#tab-constructor')).to_have_attribute('lang',lang)
    expect(p('#moleculeCompositionTitle')).to_have_text('Модельдің құрамы' if kk else 'Состав модели')
    expect(h).to_have_accessible_name('H: Сутек' if kk else 'H: Водород')
    expect(p('#ulBrand img')).to_have_attribute('src','/images/logo.svg?v=7')

    initial_atoms()
    act('#toolBond1')
    expect(p('#toolBond1')).to_have_attribute('aria-pressed','true')
    species('H').first.press('Enter')
    expect(species('H').first).to_be_focused()
    page.keyboard.press('Escape')
    expect(p('#ghostBondLine')).to_be_hidden()
    species('H').first.press('Enter'); species('H').last.press('Enter')
    species('O').first.press('Enter'); species('H').first.press('Enter')
    totals(3,2)
    assert sorted([sorted([a,b]) for a,b,_ in graph()]) == [['H','H'],['H','O']]
    expect(status).to_have_attribute('data-state','incomplete')
    expect(p('#valenceOverallStatus')).to_have_attribute('data-state','check')

    # Two actual oxygen-hydrogen links, but with the wrong order, must also fail.
    act('#btnUndo'); act('#btnUndo')
    act('#toolBond2')
    species('O').first.press('Enter'); species('H').first.press('Enter')
    act('#toolBond1')
    species('O').first.press('Enter'); species('H').last.press('Enter')
    assert sorted(order for _,_,order in graph()) == [1,2]
    expect(status).to_have_attribute('data-state','incomplete')
    species('O').first.press('Enter'); species('H').first.press('Enter')

    def complete():
        totals(3,2)
        assert sorted([sorted([a,b])+[n] for a,b,n in graph()]) == [['H','O',1],['H','O',1]]
        expect(status).to_have_attribute('data-state','complete')
        expect(status).to_contain_text('екі дара O–H' if kk else 'две одинарные связи O–H')
        expect(name).to_have_text('Су' if kk else 'Вода')
        expect(p('#valenceOverallStatus')).to_have_attribute('data-state','valid')
        expect(band).to_have_text('H — 2, O — 1')

    complete()
    act('#toolDelete')
    species('H').last.press('Enter')
    totals(2,1)
    expect(band).to_have_text('H — 1, O — 1')
    expect(status).to_have_attribute('data-state','incomplete')
    expect(name).not_to_have_text('Су' if kk else 'Вода')
    expect(p('#valenceOverallStatus')).to_have_attribute('data-state','check')
    assert atoms.evaluate_all('xs=>xs.includes(document.activeElement)'), 'focus returns to surviving atom'
    act('#btnUndo')
    complete()
    act('#btnRedo')
    totals(2,1)
    page.reload()
    totals(2,1)
    expect(status).to_have_attribute('data-state','incomplete')
    act('#btnClear')
    page.reload()
    totals(0,0)
    expect(p('#valenceOverallStatus')).to_have_attribute('data-state','empty')

    # Independently exercise SVG pointer/touch, verifying no duplicated synthetic mouse edits.
    def canvas_point(x, y):
        svg.scroll_into_view_if_needed()
        point=svg.evaluate("""(svg,[x,y])=>{
          const q=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());
          const hit=document.elementFromPoint(q.x,q.y);
          return [q.x,q.y,hit?.closest('#moleculeCanvas')===svg,[hit?.localName,hit?.id,hit?.getAttribute('class'),svg.getBoundingClientRect().toJSON(),innerWidth,innerHeight]];
        }""",[x,y])
        assert point[2],point
        if touch: page.touchscreen.tap(*point[:2])
        else: page.mouse.click(*point[:2])

    act('#toolSelect'); o.press('Enter')
    canvas_point(450,200)
    h.press('Enter'); canvas_point(320,320); canvas_point(580,320)
    totals(3,0)
    act('#toolBond1')
    canvas_point(450,200); canvas_point(320,320)
    canvas_point(450,200); canvas_point(580,320)
    complete()
    act('#toolDelete'); canvas_point(580,320)
    expect(status).to_have_attribute('data-state','incomplete')
    totals(2,1); act('#btnUndo'); complete()
    original_lang = 'kz' if kk else 'ru'
    act('.lang-btn[data-lang="'+('ru' if kk else 'kz')+'"]')
    expect(name).to_have_text('Вода' if kk else 'Су')
    expect(status).to_have_attribute('data-state','complete')
    act('.lang-btn[data-lang="'+original_lang+'"]')
    complete()
    # Select a deterministic existing water build exercise, then invalidate its
    # already rendered success by editing the real shared constructor.
    page.evaluate('window.t37Random=Math.random; Math.random=()=>0')
    act('[data-tab=tab-trainer]')
    act('#btnCheckCanvasTask')
    expect(p('#trainerFeedback')).to_have_class(re.compile(r'\bcorrect\b'))
    act('#btnGoToConstructor')
    act('#toolDelete'); species('H').last.press('Enter')
    expect(p('#trainerFeedback')).to_have_text('')
    act('[data-tab=tab-trainer]')
    act('#btnCheckCanvasTask')
    expect(p('#trainerFeedback')).to_have_class(re.compile(r'\bwrong\b'))
    act('#btnGoToConstructor')
    page.evaluate('Math.random=window.t37Random; delete window.t37Random')
    act('#btnUndo'); complete()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    # The tab's 200ms fade includes a pure translation. Measure its final layout,
    # not two independently rounded screen coordinates mid-animation.
    page.wait_for_function('''() => !document.querySelector('#tab-constructor').getAnimations()
      .some(a => a.animationName === 'fadeIn' && a.playState !== 'finished')''', timeout=3000)
    box = add.bounding_box()
    assert box and min(box['width'], box['height']) >= 44, ('add target', box)
    assert add.evaluate('e=>e.offsetHeight') >= 44
    if touch:
        # Genuine presses at opposite ends of the visible touch target, without force.
        for y in (2, box['height'] - 2):
            add.tap(position={'x': box['width'] / 2, 'y': y})
            totals(4, 2)
            act('#btnUndo')
            complete()
    screenshot_dir=os.environ.get('T37_SCREENSHOTS')
    if screenshot_dir:
        Path(screenshot_dir).mkdir(parents=True,exist_ok=True)
        p('.molecule-composition').scroll_into_view_if_needed()
        page.screenshot(path=str(Path(screenshot_dir)/f'{lang}-{page.viewport_size["width"]}-{int(offline)}.png'))
    return 'real H₂O diagram + text, wrong topology/order, keyboard edit + focus, touch/pointer, undo/redo and blank reload, local language'


if __name__ == '__main__':
    sys.exit(run([('T37','/app/molecule-constructor.html',water_model)]))
