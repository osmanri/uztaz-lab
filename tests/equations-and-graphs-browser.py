"""A11/T19–T20: math, error/recovery, keyboard, warm and cold Chromium."""
from pathlib import Path
from runpy import run_path
import re
import sys

from playwright.sync_api import expect

run_checks = run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))['run_checks']
NUMBER = re.compile(r'-?\d+(?:\.\d+)?(?:e[+-]?\d+)?',re.I)


def equation(page, lang, offline):
    p=page.locator
    p('#modeBtnCustom').press('Enter')
    custom, step, feed = (p('#'+s) for s in ('customEqInput','stepInputField','feedbackMessageText'))
    rows=p('#stepsTimeline .step-row-item')
    xp=p('#statXpCount')
    solved=p('#statSolvedTotal')
    undo=p('#btnUndoStep')
    def enter(el,value):
        el.fill(value); el.press('Enter')
    previous=int(solved.inner_text())
    if offline:
        assert previous==3,previous
    base=int(xp.inner_text())
    enter(custom,'2x+4=10')
    expect(rows).to_have_count(1)
    expect(undo).to_be_disabled()
    enter(step,'2x=6')
    expect(rows).to_have_count(2)
    expect(xp).to_have_text(str(base+5))
    enter(step,'2x/(3-3)=6/(3-3)')
    expect(rows).to_have_count(2)
    expect(feed).to_contain_text(re.compile(r'На 0 делить нельзя|Нөлге бөлуге болмайды'))
    undo.press('Enter')
    expect(rows).to_have_count(1)
    expect(step).to_be_focused()
    expect(xp).to_have_text(str(base))
    enter(step,'2x=6')
    enter(step,'x=3')
    expect(rows).to_have_count(3)
    expect(step).to_be_disabled()
    expect(solved).to_have_text(str(previous+1))
    expect(undo).to_be_disabled()
    p('#btnShowSolution').press('Enter')
    expect(p('#modalSolutionBody')).to_contain_text(re.compile(r'x\s*=\s*3'))
    expect(p('#btnCloseModal')).to_be_focused()
    page.keyboard.press('Tab')
    expect(p('#btnCloseModal')).to_be_focused()
    page.keyboard.press('Escape')
    expect(p('#solutionModal')).to_be_hidden()
    expect(p('#btnShowSolution')).to_be_focused()
    for original, final, expected in [
        ('2x+4=2x+4','0=0',r'Бесконечно много|Шешімі шексіз'),
        ('2x+4=2x+10','0=6',r'Решений нет|Шешімі жоқ')
    ]:
        enter(custom,original); enter(step,final)
        expect(feed).to_contain_text(re.compile(expected,re.I))
        expect(step).to_be_disabled()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    return '3, /0 explicit rejection, undo and score, modal return, zero and infinitely many solutions'


def graph(page, lang, offline):
    p=page.locator
    plot, field, paths = p('#plot'),p('#equation'),p('#plot .plot-curve')
    def settled():
        page.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
    def enter(expr):
        field.fill(expr); field.press('Enter'); settled()
    def geometry():
        return paths.evaluate_all('els=>els.map(e=>e.getAttribute("d"))')
    def axes():
        return plot.evaluate("""el=>Object.fromEntries(['xMin','xMax','yMin','yMax','left','top','innerWidth','innerHeight'].map(k=>[k,+el.dataset[k]]))""")
    def coords():
        v=axes()
        def from_path(line):
            ns=[float(x) for x in NUMBER.findall(line)]
            return [(v['xMin']+(a-v['left'])*(v['xMax']-v['xMin'])/v['innerWidth'],
                     v['yMax']-(b-v['top'])*(v['yMax']-v['yMin'])/v['innerHeight']) for a,b in zip(ns[::2],ns[1::2])]
        return [from_path(path) for path in geometry()]
    if offline:
        expect(field).to_have_value('1/x')
        assert abs(axes()['xMax']-axes()['xMin']-16) < .001
    p('#resetPlot').press('Enter')
    enter('2*x+3')
    expect(paths).to_have_count(1)
    points=[(x,y) for x,y in coords()[0] if -4<x<2]
    assert len(points)>10 and max(abs(y-(2*x+3)) for x,y in points)<.04
    zoom=p('#zoomIn')
    if page.evaluate('navigator.maxTouchPoints > 0'):
        zoom.tap()
    else:
        plot.press('+')
    settled()
    saved=axes()
    assert abs(saved['xMax']-saved['xMin']-16) < .001
    enter('1/x')
    expect(paths).to_have_count(2)
    expect(p('#plotDomain')).to_contain_text('x ≠ 0')
    assert axes() == saved
    for branch in coords():
        assert max(x for x,y in branch)<0 or min(x for x,y in branch)>0
        away=[(x,y) for x,y in branch if abs(x)>0.8]
        assert len(away)>10 and max(abs(y-1/x) for x,y in away)<.04
    before=geometry()
    enter('sin(')
    expect(p('#error')).not_to_be_empty()
    assert geometry() == before and axes() == saved
    enter('1/(x-0.023)')
    expect(paths).to_have_count(2)
    assert all(max(x for x,y in branch)<.023 or min(x for x,y in branch)>.023 for branch in coords())
    p('#presetSelect').select_option('1/x')
    settled()
    expect(p('#error')).to_be_empty()
    assert axes() == saved
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    return 'numeric SVG geometry, reciprocal separation, invalid draft keeps graph, persisted zoom and reset'


if __name__ == '__main__':
    sys.exit(run_checks([
        ('T19','/app/equation-trainer.html',equation),
        ('T20','/app/function-plotter.html',graph)
    ]))
