"""T33: check the classroom electric circuit through its real controls."""
import importlib.util
from pathlib import Path
import csv, re
from playwright.sync_api import expect
spec = importlib.util.spec_from_file_location("common", Path(__file__).with_name('timeline-and-map-browser.py'))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)

def circuits(page,lang,offline):
    p=page.locator
    if offline:
        banner=p('#ul-offline-banner button,#ulOfflineBanner button,#ulOfflineNotice button')
        if banner.count() and banner.first.is_visible(): banner.first.click()
    key='ustazlab_electric_circuits_v1'
    stored=lambda: page.evaluate('(k)=>JSON.parse(window.ULPrivate.local.getItem(k))',key)
    def edit(field,v):
        el=p('#num'+field)
        el.fill(str(v))
        el.press('Tab')
    def number(id_,expected):
        t=p('#'+id_).inner_text()
        assert abs(float(t.split()[0].replace(',','.'))-expected)<.011,(id_,t,expected)
    def totals(u,r,i,w):
        number('statTotalU',u)
        assert p('#statTotalU').inner_text().endswith(' В')
        if isinstance(r,(int,float)): number('statTotalR',r)
        else: expect(p('#statTotalR')).to_have_text('∞ Ом')
        number('statTotalI',i)
        number('statTotalP',w)
        assert p('#statTotalI').inner_text().endswith(' А') and p('#statTotalP').inner_text().endswith(' Вт')
    def lab():
        p('[data-tab=lab]').press('Enter')
        assert page.evaluate('!circuitApp.frame') # reduced motion has no pending animation
        assert p('html').evaluate('e=>e.scrollWidth<=innerWidth+1')
    def reset(confirm):
        b=p('#btnLabReset'); b.press('Enter')
        d=p('dialog[open]')
        expect(d.locator('[data-v="0"]')).to_be_focused()
        if confirm:d.locator('[data-v="1"]').press('Enter')
        else:page.keyboard.press('Escape')
        expect(d).to_have_count(0)
        expect(b).to_be_focused()
    def preset(name):
        b=p('[data-preset="'+name+'"]')
        if page.evaluate('navigator.maxTouchPoints>0'):
            b.tap(timeout=2500)
        else:b.press('Enter')
        expect(b).to_have_attribute('aria-pressed','true')
    def diagram():
        return p('#circuitCanvas').evaluate("""cv=>{
          const ctx=cv.getContext('2d'), w=cv.width,h=cv.height,ratio=w/cv.clientWidth;
          const a=ctx.getImageData(0,0,w,h).data; let yellow=0;
          for(let i=0;i<a.length;i+=4){if(a[i]===250&&a[i+1]===204&&a[i+2]===21&&a[i+3]===255)yellow++;}
          const x=Math.floor(w/2),y=Math.floor(h-50*ratio),i=4*(w*y+x);
          const closed=a[i]===51&&a[i+1]===65&&a[i+2]===85;
          return {yellow,closed};
        }""")
    lab();reset(True)
    preset('single_r'); totals(12,6,2,24)
    expect(p('#circuitElementsTableBody tr')).to_have_count(1)
    name='R₁ резисторы' if lang=='kk' else 'Резистор R₁'
    row=p('#circuitElementsTableBody tr').first
    assert row.locator('td').all_text_contents()==[name,'6.00 Ом','2.00 А','12.00 В','24.0 Вт'],row.inner_text()
    edit('R1','8');totals(12,8,1.5,18)
    expect(p('#sliderR1')).to_have_value('8')
    expect(p('#labelR1Val')).to_have_text('8.0 Ом')
    expect(p('#numR1')).to_have_accessible_name(re.compile('R₁.*Ом'))
    snapshot=stored()
    for val in ['0','','1001','4.5']:
        edit('R1',val);totals(12,8,1.5,18)
        assert stored()==snapshot
        expect(p('#numR1')).to_have_attribute('aria-invalid','true')
        expect(p('#hintR1')).to_contain_text('1–1000 Ом')
    edit('R1','8');expect(p('#hintR1')).to_be_empty()
    reset(False);totals(12,8,1.5,18);assert stored()==snapshot
    closed=diagram();assert closed['yellow']>0,closed
    p('#btnSwitchToggle').press('Space');totals(12,None,0,0)
    expect(p('#circuitState')).to_contain_text('ток жүрмейді' if lang=='kk' else 'ток не течёт')
    assert diagram()=={'yellow':0,'closed':False},diagram()
    assert p('#circuitElementsTableBody td').all_text_contents()==[name,'8.00 Ом','0.00 А','0.00 В','0.0 Вт']
    assert not stored()['switchClosed']
    page.reload();lab();totals(12,None,0,0)
    expect(p('[data-preset=single_r]')).to_have_attribute('aria-pressed','true')
    expect(p('#numR1')).to_have_value('8')
    expect(p('#btnSwitchToggle')).to_have_text('Тізбекті тұйықтау' if lang=='kk' else 'Замкнуть цепь')
    p('#btnSwitchToggle').press('Space');totals(12,8,1.5,18)
    expect(p('#circuitState')).to_contain_text('Тізбек тұйық' if lang=='kk' else 'Цепь замкнута')
    reset(True);totals(12,6,2,24)
    p('[data-preset=single_r]').press('Enter')
    p('#sliderR1').press('ArrowRight');p('#sliderR1').press('ArrowRight');totals(12,8,1.5,18)
    edit('U','25');totals(12,8,1.5,18);expect(p('#hintU')).to_contain_text('1–24 В')
    edit('U','12')
    preset('parallel2');totals(12,2.18,5.5,66);page.reload();lab()
    expect(p('[data-preset=parallel2]')).to_have_attribute('aria-pressed','true')
    expect(p('#rowR2')).to_be_visible();expect(p('#rowR3')).to_be_hidden()
    edit('R1','6');totals(12,2,6,72)
    assert [r.locator('td').nth(2).inner_text() for r in p('#circuitElementsTableBody tr').all()]==['2.00 А','4.00 А']
    preset('series2');totals(12,9,1.33,16)
    assert [r.locator('td').nth(3).inner_text() for r in p('#circuitElementsTableBody tr').all()]==['8.00 В','4.00 В']
    # A legacy or malformed field cannot invalidate its valid siblings.
    page.evaluate("k=>window.ULPrivate.local.setItem(k,JSON.stringify({U:18,R1:9,R2:0,preset:'invalid',lang:'unknown'}))",key)
    page.reload(); lab();totals(18,9,2,36)
    expect(p('[data-preset=simple]')).to_have_attribute('aria-pressed','true')
    expect(p('#numR2')).to_have_value('3')
    page.evaluate("k=>window.ULPrivate.local.setItem(k,JSON.stringify({U:12,R1:600,R2:1000,preset:'single_r'}))",key)
    page.reload();lab();totals(12,600,.02,.2)
    expect(p('#sliderR1')).to_have_value('600')
    expect(p('#numR1')).to_have_value('600')
    reset(True)
    p('[data-tab=ohm]').press('Enter')
    edit('OhmR','100');number('statOhmI',.12)
    edit('OhmR','1001');number('statOhmI',.12);expect(p('#hintOhmR')).to_contain_text('1–1000 Ом')
    edit('OhmR','800');edit('OhmU','20')
    assert stored()['ohmR']==800 and stored()['ohmU']==20
    current=p('#statOhmI').inner_text()
    other='ru' if lang=='kk' else 'kk'
    p('[data-lang="'+('ru' if lang=='kk' else 'kz')+'"]').press('Enter')
    page.wait_for_url('**/app/electric-circuits.html?lang='+other+'&view=ohm')
    expect(p('#numOhmR')).to_have_value('800')
    expect(p('#sliderOhmR')).to_have_value('800')
    expect(p('#numOhmU')).to_have_value('20')
    expect(p('#statOhmI')).to_have_text(current)
    p('[data-lang="'+('kz' if lang=='kk' else 'ru')+'"]').press('Enter')
    page.wait_for_url('**/app/electric-circuits.html?lang='+lang+'&view=ohm')
    expect(p('#numOhmR')).to_have_value('800');expect(p('#statOhmI')).to_have_text(current)
    # A driven circuit is not an open circuit: smallest permitted U / largest R.
    edit('OhmU','1');edit('OhmR','1000')
    expect(p('#statOhmI')).to_have_text('0.001 А')
    expect(p('#statOhmP')).to_have_text('0.001 Вт')
    lab();reset(True);preset('single_r');edit('U','1');edit('R1','1000')
    expect(p('#statTotalI')).to_have_text('0.001 А')
    expect(p('#statTotalP')).to_have_text('0.001 Вт')
    expect(p('#circuitState')).to_contain_text('= 0.001 А')
    row=p('#circuitElementsTableBody tr').first
    assert row.locator('td').all_text_contents()[1:]==['1000.00 Ом','0.001 А','1.00 В','0.001 Вт']
    with page.expect_download() as download:
        p('button[onclick="circuitApp.exportCSV()"]').press('Enter')
    with download.value.path().open(encoding='utf-8-sig',newline='') as saved_csv:
        headers,values=list(csv.reader(saved_csv,delimiter=';'))
    assert headers[1:]==['Сопротивление_Ом','Ток_А','Напряжение_В','Мощность_Вт']
    assert values[1:]==['1000','0,001','1,00','0,001'], values
    # Keep true zero, and don't label a rounded, non-exact fraction with an equality sign.
    p('#btnSwitchToggle').press('Space');expect(p('#statTotalI')).to_have_text('0.00 А')
    expect(p('#statTotalP')).to_have_text('0.0 Вт')
    p('#btnSwitchToggle').press('Space');edit('R1','999')
    expect(p('#circuitState')).to_contain_text('≈ 0.001 А')
    reset(True)
    p('[data-tab=mixed]').press('Enter')
    steps=p('#mixedStepsList li')
    expect(steps).to_have_count(6)
    assert steps.nth(0).inner_text().startswith('Параллель бөлік:' if lang=='kk' else 'Параллельный блок:')
    assert steps.nth(1).inner_text().endswith('R = R₁ + R₂₃ = 7.50 Ом')
    assert steps.nth(2).inner_text().endswith('I = U / R = 1.60 А')
    assert steps.nth(3).inner_text().endswith('U₁ = I × R₁ = 9.60 В')
    assert steps.nth(4).inner_text().endswith('U₂₃ = U − U₁ = 2.40 В')
    assert steps.nth(5).inner_text().endswith('I₂ = U₂₃ / R₂ = 0.80 А; I₃ = U₂₃ / R₃ = 0.80 А')
    assert not re.search(r'[$\\]', p('#tab-mixed').inner_text())
    lab();edit('U','10')
    p('[data-tab=mixed]').press('Enter')
    assert steps.nth(2).inner_text().endswith('I = U / R ≈ 1.33 А')
    lab();reset(True)
    assert p('html').evaluate('e=>e.scrollWidth<=innerWidth+1')
    return 'verified nonzero low readings vs true zero, Ohm units, one edit, rejected drafts, cancel/focus, open/closed canvas+results, hydration, reset, series+parallel'

if __name__=='__main__':
    raise SystemExit(common.run_checks([('electric circuits','/app/electric-circuits.html',circuits)]))
