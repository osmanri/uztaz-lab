"""A11/T17–T18: exact fractions and keyboard coordinate plotting in Chromium."""
from pathlib import Path
from runpy import run_path
import re
import sys

from playwright.sync_api import expect

run_checks = run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))['run_checks']


def fractions(page, lang, offline):
    p = page.locator
    names = ('numerator','denominator','secondNumerator','secondDenominator')
    controls = [p('#'+s) for s in names]
    draw = p('#fractionForm button[type=submit]')
    result = p('#fractionResult')
    source = p('#svgContainer')
    p('#compareToggle').check()
    def enter(a,b,c,d):
        for control, value in zip(controls, (a,b,c,d)):
            control.fill(str(value))
        controls[-1].press('Enter')
    def marks(fill):
        return source.locator('.fraction-group').evaluate_all('''(groups,fill)=>groups.map(g=>g.querySelectorAll('[fill="'+fill+'"]').length)''', fill)
    enter(1,2,2,4)
    expect(result).to_have_text('1/2 = 2/4')
    assert marks('#0d6efd') == [1,2] and marks('#dee2e6') == [1,2]
    widths = source.locator('svg').evaluate_all('(rows)=>rows.map(x=>x.getBoundingClientRect().width)')
    assert len(widths)==2 and abs(widths[0]-widths[1]) <= 1, widths
    p('#modeToggle').check()
    expect(source.locator('svg rect')).to_have_count(6)
    controls[-2].fill('3')
    expect(result).to_be_empty()
    expect(source.locator('svg')).to_have_count(0)
    draw.click()
    expect(result).to_have_text('1/2 < 3/4')
    enter(1,2,3,6)
    expect(result).to_have_text('1/2 = 3/6')
    # Floating-point cross-products round these adjacent Farey fractions to the same value.
    enter(9007199254740989,9007199254740990,9007199254740990,9007199254740991)
    expect(result).to_have_text('9007199254740989/9007199254740990 < 9007199254740990/9007199254740991')
    controls[0].fill('9007199254740990.1')
    draw.click()
    expect(result).to_be_empty()
    expect(controls[0]).to_have_attribute('aria-invalid','true')
    enter(1,2,3,0)
    expect(result).to_be_empty()
    expect(controls[-1]).to_have_attribute('aria-invalid','true')
    expect(controls[-1]).to_be_focused()
    expect(p('#fractionHint')).not_to_be_empty()
    expect(source.locator('svg')).to_have_count(0)
    p('#btnClearFractions').press('Enter')
    expect(controls[0]).to_be_focused()
    for field in controls:
        expect(field).to_have_value('')
    expect(p('#fractionHint')).to_be_empty()
    p('#compareToggle').uncheck()
    controls[0].fill('7')
    controls[1].fill('4')
    controls[1].press('Enter')
    expect(result).to_have_text('7/4 = 1 3/4')
    return 'equal parts, exact comparison (BigInt), change/reset, 0 rejected, improper fraction'


def coordinates(page, lang, offline):
    p = page.locator
    xy = (p('#inputExploreX'), p('#inputExploreY'))
    status = p('#explorePointStatus')
    plot = p('#coordinateSvg')
    listing = p('#explorePointsList')
    if offline:
        expect(listing).to_contain_text('(-3; 2)')
        expect(listing).to_contain_text('(0; 0)')
    else:
        def enter(x,y):
            xy[0].fill(str(x))
            xy[1].fill(str(y))
            xy[1].press('Enter')
        enter(-3,2)
        expect(status).to_contain_text(re.compile(r'\(-3;\s*2\)'))
        expect(status).to_contain_text('II')
        enter(0,0)
        expect(status).to_contain_text(re.compile(r'\(0;\s*0\)'))
        assert ('басы' if lang == 'kk' else 'начало координат') in status.inner_text().lower()
        count = listing.locator('.point-item-row').count()
        enter('2.00000000000000001',0)
        expect(xy[0]).to_have_attribute('aria-invalid','true')
        expect(listing.locator('.point-item-row')).to_have_count(count)
        enter(100,0)
        expect(xy[0]).to_have_attribute('aria-invalid','true')
        expect(xy[0]).to_be_focused()
        assert '(100; 0)' not in listing.inner_text()
    before = listing.inner_text()
    grid = plot.inner_html()
    choose = p('#rangeSelect')
    choose.select_option('5' if choose.input_value() != '5' else '10')
    assert plot.inner_html() != grid
    assert listing.inner_text() == before
    p('#tabPlot').press('Enter')
    challenge = p('#plotTargetPrompt')
    target_match = re.search(r'\((-?\d+);\s*(-?\d+)\)', challenge.inner_text())
    assert target_match
    x, y = target_match.groups()
    p('#inputPlotX').fill(x)
    p('#inputPlotY').fill(y)
    p('#inputPlotY').press('Enter')
    expect(p('#plotStatusHint')).to_contain_text(re.compile(rf'\({x};\s*{y}\)'))
    prior = challenge.inner_text()
    choose.select_option('15')  # Expanding range should keep the reachable target.
    expect(challenge).to_have_text(prior)
    p('#btnCheckPlot').press('Enter')
    expect(p('#plotStatusHint')).to_have_class(re.compile(r'\btext-success\b'))
    return 'keyboard negative + origin, localized quadrant, invalid X, scale and graded Plot'


if __name__ == '__main__':
    sys.exit(run_checks([
        ('T17','/app/fraction-simulator.html',fractions),
        ('T18','/app/coordinate-trainer.html',coordinates),
    ]))
