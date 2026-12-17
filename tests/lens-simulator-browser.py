"""T34: verify the classroom thin-lens model in actual Chromium; no equipment required."""
from pathlib import Path
import importlib.util
import os
import re
import sys
from playwright.sync_api import expect
here=Path(__file__).resolve().parent
root=Path(os.environ.get('T34_CHECKOUT', here.parent))
spec=importlib.util.spec_from_file_location("lab_harness",root/'tests/timeline-and-map-browser.py')
h=importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)
route='/app/lens-simulator.html'

def lens(page,lang,offline):
    p=page.locator
    tab=lambda name:p('button[data-tab="'+name+'"]').press('Enter')
    read=lambda name:p('#'+name).inner_text()
    def set_num(name,val):
        q=p('#'+name);q.fill(str(val));q.press('Tab')
    def fit():
        assert p('html').evaluate('e=>e.scrollWidth<=innerWidth+1'), page.evaluate("""[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,10).map(e=>[e.tagName,e.id,e.className,Math.round(e.getBoundingClientRect().right)])""")
    def state(expected):
        actual=[read(key) for key in ['resV','resM','resH','resD']]
        assert actual==expected,(actual,expected)
        assert not re.search('NaN|Infinity', p('#opticalSvg').inner_html()+p('#tab-lab').inner_text())
    reset=p('button[onclick="lensApp.resetLab()"]')
    def check_default():
        state(['+15.0 см','-0.50×','-2.0 см','+10.0 дптр'])
        for code,value in [('U','30'),('F','10'),('H','4')]:
            for prefix in ['num','slider']:
                expect(p('#'+prefix+code)).to_have_value(value)
        for key in ['Rays','Labels','Grid']:
            expect(p('#chkShow'+key)).to_be_checked()
        expect(p('#btnLensConv')).to_have_attribute('aria-pressed','true')
        expect(p('[data-preset=far]')).to_have_attribute('aria-pressed','true')
        assert p('[data-shape=object]').get_attribute('x1')=='-180'
        assert p('[data-shape=image]').get_attribute('x1')=='90'
    tab('lab')
    touch=page.evaluate('navigator.maxTouchPoints>0')
    if offline and touch and p('#ulOffline button').is_visible():p('#ulOffline button').tap()
    if touch:reset.tap()
    else:reset.press('Enter')
    fit(); check_default()
    expect(p('#labGuide')).to_contain_text('жүгірткі' if lang=='kk' else 'ползунке')
    set_num('numU',11)
    state(['+110.0 см','-10.00×','-40.0 см','+10.0 дптр'])
    expect(p('#diagramNote')).to_contain_text('оң жақ шекарасынан тыс' if lang=='kk' else 'справа за границей')
    expect(p('#imageExplanationBox')).to_contain_text('шын' if lang=='kk' else 'действительное')
    p('#sliderU').press('ArrowLeft')
    state(['∞','—','—','+10.0 дптр'])
    expect(p('#imageExplanationBox')).to_contain_text('параллель')
    expect(p('[data-shape=image]')).to_have_count(0)
    angles=p('#opticalSvg').evaluate("""svg=>['ray1','ray2'].map(id=>{const e=svg.querySelector('line[stroke="var(--color-'+id+')"][x2="380"]'); return (e.y2.baseVal.value-e.y1.baseVal.value)/(e.x2.baseVal.value-e.x1.baseVal.value);})""")
    assert abs(angles[0]-angles[1])<1e-6,angles
    p('#sliderU').press('ArrowLeft')
    state(['-90.0 см','+10.00×','+40.0 см','+10.0 дптр'])
    expect(p('#diagramNote')).to_contain_text('сол жақ шекарасынан тыс' if lang=='kk' else 'слева за границей')
    expect(p('#imageExplanationBox')).to_contain_text('жалған' if lang=='kk' else 'мнимое')
    for bad in ['','0','101','2.5']:
        set_num('numU',bad)
        expect(p('#labWarning')).to_be_visible()
        expect(p('#sliderU')).to_have_value('9')
        state(['-90.0 см','+10.00×','+40.0 см','+10.0 дптр'])
    set_num('numU',100)
    assert float(p('[data-shape=object]').get_attribute('x1'))>=-380
    expect(p('#sliderU')).to_have_value('100')
    expect(p('#labWarning')).to_be_hidden()
    for preset,v,m,H in [('mid','+30.0','-2.00','-8.0'),('lupa','-15.0','+2.50','+10.0')]:
        p(f'[data-preset={preset}]').press('Space')
        state([v+' см',m+'×',H+' см','+10.0 дптр'])
        assert p('[data-shape=image]').count()==1
    p('[data-preset=diverg]').press('Enter')
    # The virtual-image stroke and the small A′ label must both be readable on white.
    colors=p('#opticalSvg').evaluate("""s=>[getComputedStyle(s.querySelector('[data-shape=image]')).stroke,
        getComputedStyle([...s.querySelectorAll('text')].find(t=>t.textContent==="A'")).fill]""")
    for color in colors:
        rgb=[int(n)/255 for n in re.findall(r'\d+', color)]
        linear=[n/12.92 if n<=.04045 else ((n+.055)/1.055)**2.4 for n in rgb]
        luminance=sum(w*v for w,v in zip([.2126,.7152,.0722],linear))
        assert len(rgb)==3 and 1.05/(luminance+.05)>=4.5,(color,luminance)
    # The two extensions and the horizontal ray all pass through the virtual image tip.
    intercepts=p('#opticalSvg').evaluate('''s=>{
        const img=s.querySelector('[data-shape=image]'), x=+img.getAttribute('x1'), y=+img.getAttribute('y2');
        return ['ray1','ray2','ray3'].map(id=>{
          const line=s.querySelector('line[stroke="var(--color-'+id+')"][stroke-dasharray]');
          let x1=+line.getAttribute('x1'), x2=+line.getAttribute('x2'), y1=+line.getAttribute('y1'), y2=+line.getAttribute('y2');
          return (y1+(x-x1)*(y2-y1)/(x2-x1))-y;
        });}''')
    assert all(abs(d)<1e-6 for d in intercepts),intercepts
    set_num('numH',8);p('#chkShowGrid').press('Space');p('#chkShowRays').press('Space')
    def saved():
        state(['-7.1 см','+0.29×','+2.3 см','-10.0 дптр'])
        expect(p('#btnLensDiv')).to_have_attribute('aria-pressed','true')
        expect(p('[data-preset=diverg]')).to_have_attribute('aria-pressed','true')
        for sel,val in [('numH','8'),('sliderH','8'),('numU','25'),('sliderU','25')]:expect(p('#'+sel)).to_have_value(val)
        for key in ['Grid','Rays']:expect(p('#chkShow'+key)).not_to_be_checked()
    saved()
    response=page.reload()
    if offline: assert response.from_service_worker
    tab('lab');saved();reset.press('Enter');check_default()
    tab('calc');fit()
    def output():return read('calcStepByStep')
    for key,val in [('calcInp1','0'),('calcInp2','0'),('calcInp2','-1'),('calcInpH',''),('calcInpH','0')]:
        p('#calcInp1').fill('10');p('#calcInp2').fill('30');p('#calcInpH').fill('4')
        p('#'+key).fill(val)
        assert ('Шекті сандар' if lang=='kk' else 'конечные числа') in output(),output()
        assert not re.search('Infinity|NaN',output())
    p('#calcInpH').fill('4')
    for val in ['v = 15.00 см','m = −v/u = -0.50','h′ = m·h = -2.00 см','D = 100/f = 10.00 дптр']:assert val in output(),output()
    p('#calcInp2').fill('10');assert 'параллель' in output()
    p('#calcModeSelect').select_option('findU');assert 'u = 30.00 см' in output()
    p('#calcInp2').fill('10');assert 'v = f' in output()
    p('#calcInp2').fill('5');assert 'u > 0' in output()
    p('#calcModeSelect').select_option('findF');assert 'f = 10.00 см' in output()
    p('#calcInp2').fill('-30');assert 'D = 0' in output()
    for name in ['theory','trainer','quiz','lab']:tab(name);fit()
    return '11→10→9, geometric parallel rays & offscreen side, manual domain/inverses, saved state/reload, reset and layout'

if __name__=='__main__':
    # Outside the release checkout, serve just this candidate instead of changing shared files.
    candidate=os.environ.get('T34_CANDIDATE')
    if candidate:
        translate=h.Quiet.translate_path
        h.Quiet.translate_path=lambda self,path:candidate if path.partition('?')[0]==route else translate(self,path)
    sys.exit(h.run_checks([('T34',route,lens)]))

