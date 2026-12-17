"""T27–T28: trial numbers and theorem geometry through classroom UI."""
from pathlib import Path
from runpy import run_path
import re, math,sys
from playwright.sync_api import expect
run_checks=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))['run_checks']

def probability(page,lang,offline):
    p=page.locator
    p('.nav-link-btn[data-tab="lln"]').press('Enter')
    field=p('#llnProbabilityInput')
    theory=p('#llnTheoryValue')
    trials=p('#llnTrialsCount')
    heads=p('#llnHeadsCount')
    freq=p('#llnCurrentFreq')
    def choose(value):
        field.fill(value);p('#llnApplyProbability').press('Enter')
    add=p('button[onclick="app.stepLLN(10)"]')
    choose('0');add.press('Enter')
    expect(trials).to_have_text('10');expect(heads).to_have_text('0')
    choose('1');expect(trials).to_have_text('0')
    add.press('Enter');expect(heads).to_have_text('10')
    field.fill('0.5');p('#llnCancelProbability').press('Enter')
    expect(trials).to_have_text('10');expect(heads).to_have_text('10')
    choose('1.0000000000000001')
    expect(field).to_have_attribute('aria-invalid','true')
    choose('1.1')
    expect(field).to_have_attribute('aria-invalid','true')
    expect(trials).to_have_text('10')
    choose('0,5')
    # Real simulator calls Math.random for each Bernoulli trial; force values below 0.5; frequency must reflect these outcomes, not the theory.
    page.evaluate("window._savedRandom=Math.random;Math.random=()=>0.1")
    add.press('Enter')
    page.evaluate("Math.random=window._savedRandom;delete window._savedRandom")
    expect(trials).to_have_text('10')
    expect(heads).to_have_text('10')
    expect(freq).to_contain_text('100')
    expect(theory).to_contain_text(re.compile(r'50|0[.,]5'))
    p('#llnReset').press('Enter')
    expect(trials).to_have_text('0')
    expect(heads).to_have_text('0')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    return 'P=0,1,0.5; 10/10≠0.5 allowed, bad input/cancel keep state, trial count and reset'

def pythagoras(page,lang,offline):
    p=page.locator
    p('#btnResetLab').press('Enter')
    svg=p('#pythagorasSvg')
    expect(p('#equalityFormulaText')).to_contain_text(re.compile(r'9\D+16\D+25'))
    expect(p('#sideReadout')).to_contain_text('5')
    def sqarea(poly):
        pts=[float(x) for x in re.findall(r'-?\d+(?:\.\d+)?',poly.get_attribute('points'))]
        xy=list(zip(pts[::2],pts[1::2]))
        return abs(sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(xy,xy[1:]+xy[:1])))/2
    areas=[sqarea(svg.locator(f'polygon[data-square={x}]')) for x in ('a','b','c')]
    assert abs((areas[0]+areas[1])/areas[2]-1)<.005
    for a,b in [(1,20),(20,1)]:
        for name,v in [('sliderA',a),('sliderB',b)]:
            p('#'+name).fill(str(v))
        assert svg.evaluate('''e=>{const b=e.viewBox.baseVal;return [...e.querySelectorAll('polygon')].every(p=>{let r=p.getBBox();return r.x>=b.x-1 && r.y>=b.y-1 && r.x+r.width<=b.x+b.width+1 && r.y+r.height<=b.y+b.height+1})}''')
    p('#tabSolver').press('Enter')
    target=p('#solverTargetSelect')
    target.select_option('c')
    p('#numInput1').fill('3');p('#numInput2').fill('4');p('#numInput2').press('Enter')
    expect(p('#solverResult')).to_contain_text('5')
    p('#numInput1').fill('0');p('#numInput2').press('Enter')
    expect(p('#solverError')).not_to_be_empty()
    target.select_option('a')
    p('#numInput1').fill('3');p('#numInput2').fill('5');p('#btnCalculateSolver').click()
    expect(p('#solverError')).not_to_be_empty()
    p('#numInput1').fill('5.0001');p('#numInput2').fill('5');p('#numInput2').press('Enter')
    expect(p('#solverError')).to_have_count(0)
    expect(p('#solverResult')).to_contain_text(re.compile(r'0[.,]03'))
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    return '3-4-5 and areas9+16=25, extreme polygon within SVG, invalid legs, precise near equal hypotenuse'

if __name__=='__main__':
    sys.exit(run_checks([('T27','/app/probability-simulator.html',probability),('T28','/app/pythagorean-theorem.html',pythagoras)]))
