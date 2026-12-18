"""A11/T38: selected structure, complete SVG/list, current model and labels;
direct, actual catalog link and prepared offline restart. No live services."""
from pathlib import Path
from runpy import run_path
import sys
from playwright.sync_api import expect

run_checks = run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))['run_checks']
ROUTE='/app/cell-structure.html'
COMMON={'nucleus','nucleolus','nuclear_envelope','plasma_membrane','cytoplasm','mitochondria','rough_er','smooth_er','ribosome','golgi','peroxisome'}
PLANT=COMMON|{'cell_wall','chloroplast','vacuole'}
ANIMAL=COMMON|{'centrosome','lysosome'}


def explore(page,lang,offline):
    p=page.locator
    kk=lang=='kk'
    plant=p('#btnSelectPlant')
    animal=p('#btnSelectAnimal')
    select=p('#organelleList')
    panel=p('#organelleDetailsPanel')
    svg='#mainCellSvg'
    def model(expected):
        keys=PLANT if expected=='plant' else ANIMAL
        sv=p(svg+' [data-organelle]').evaluate_all('(nodes)=>Array.from(new Set(nodes.map(n=>n.dataset.organelle)))')
        assert set(sv)==keys,(expected,sv)
        opts=select.locator('option').evaluate_all('(opts)=>opts.filter(o=>o.value).map(o=>[o.value,o.textContent])')
        assert len(opts)==len(keys) and {a for a,b in opts}==keys
        for key,label in opts:
            nodes=p(f'{svg} [data-organelle="{key}"]')
            assert set(nodes.evaluate_all('(ns)=>ns.map(n=>n.getAttribute("aria-label"))'))=={label}
            expect(p(f'{svg} [data-organelle="{key}"][tabindex="0"]')).to_have_count(1)
        expect(plant).to_have_attribute('aria-pressed',str(expected=='plant').lower())
        expect(animal).to_have_attribute('aria-pressed',str(expected=='animal').lower())
        expect(p('#viewerCellTitle')).to_have_text((plant if expected=='plant' else animal).locator('span').inner_text())
    def selected(key):
        expect(select).to_have_value(key)
        expect(panel).to_have_attribute('data-organelle',key)
        nodes=p(svg+' .selected')
        assert nodes.count()>0 and set(nodes.evaluate_all('(ns)=>ns.map(n=>n.dataset.organelle)'))=={key}
        assert nodes.count()==p(f'{svg} [data-organelle="{key}"]').count()
        expect(p('#detName')).to_have_text(select.locator('option:checked').inner_text())
        assert p('#detFunction').inner_text().strip() and p('#detStructure').inner_text().strip()
        expect(p('#btnCopyOrganelleInfo')).to_be_enabled()
    def empty():
        expect(select).to_have_value('')
        expect(panel).to_have_attribute('data-organelle','')
        expect(p(svg+' .selected')).to_have_count(0)
        expect(p('#btnCopyOrganelleInfo')).to_be_disabled()
        for ident in ('detTags','detSubNames','detFunction','detFact','detLocation','detStructure'):
            assert p('#'+ident).text_content()==''

    # The offline case restarts with the animal model and its selected organelle.
    if offline:
        empty() # A closed temporary scope must not restore its prior selected organelle.
    plant.click()
    model('plant');empty()
    expect(p('#detName')).to_have_text('Жасуша құрылымын таңдаңыз' if kk else 'Выберите структуру клетки')
    select.select_option('chloroplast')
    selected('chloroplast')
    select.focus();select.press('Home');select.press('ArrowDown')
    selected('nucleus')
    if page.evaluate("matchMedia('(pointer:coarse)').matches"):
        # A touch on the actual upper SVG drawing must not land on a sticky header.
        part=p(svg+' #chloroplast_1')
        part.scroll_into_view_if_needed()
        point=part.evaluate('''el => {
            const b=el.getBoundingClientRect();
            const points=[];
            for(let y=Math.ceil(b.top+2);y<b.bottom-2;y+=2)for(let x=Math.ceil(b.left+2);x<b.right-2;x+=2){
                if([[0,0],[-2,0],[2,0],[0,-2],[0,2]].every(([dx,dy])=>el.contains(document.elementFromPoint(x+dx,y+dy))))points.push([x,y]);
            }
            const d=([x,y])=>(x-b.left-b.width/2)**2+(y-b.top-b.height/2)**2;
            return points.sort((a,b)=>d(a)-d(b))[0] || null;
        }''')
        assert point,'upper diagram drawing is obscured'
        page.touchscreen.tap(*point);selected('chloroplast')
    node=p(svg+' #nucleolus')
    if page.evaluate("matchMedia('(pointer:coarse)').matches"):node.tap()
    else:node.click()
    selected('nucleolus')
    p(svg+' #nuclear_envelope').press('Space');selected('nuclear_envelope')
    # Label changes should not change an existing selection.
    other='ru' if kk else 'kz'
    p('.lang-btn[data-lang='+other+']').click();selected('nuclear_envelope')
    expect(p('#detName')).to_have_text('Ядерная оболочка' if kk else 'Ядро қабықшасы')
    p('.lang-btn[data-lang='+('kz' if kk else 'ru')+']').click()
    model('plant');selected('nuclear_envelope')
    animal.press('Enter');model('animal');empty()
    select.select_option('lysosome');selected('lysosome')
    plant.click();model('plant');empty()
    p('.tab-btn[data-tab=library]').click()
    # Library Inspect switches model and maps the same organelle to the drawing.
    card=p('.library-card').filter(has=p('.lib-card-title',has_text='Центросома'))
    card.locator('.btn-inspect').press('Enter')
    model('animal');selected('centrosome');expect(select).to_be_focused()
    expect(p('#detName')).to_contain_text('Жасуша орталығы' if kk else 'Клеточный центр')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    origin=page.url.split('/app/')[0]
    page.context.grant_permissions(['clipboard-read','clipboard-write'],origin=origin)
    p('#btnCopyOrganelleInfo').click()
    expect(p('#copyFeedback')).to_have_text('Сипаттама көшірілді.' if kk else 'Описание скопировано.')
    text=page.evaluate('navigator.clipboard.readText()')
    assert text.startswith(p('#detName').inner_text()+'\n') and p('#detFunction').inner_text() in text
    # Same-tab reload preserves the current scope's selected organelle, including offline.
    response=page.reload()
    if offline:assert response.from_service_worker
    model('animal');selected('centrosome')
    if not offline:
        # Open through the real catalog link in an independent tab; old selection must stay private.
        origin=page.url.split('/app/')[0]
        cat=page.context.new_page()
        try:
            cat.goto(origin+'/for-teachers/app/?lang='+lang)
            cat.locator('#catalogSearchInput').fill('цитология')
            link=cat.locator('a[href="/app/cell-structure.html"]').first
            link.click()
            expect(cat.locator('#organelleList')).to_have_value('')
            cat.locator('#btnSelectAnimal').click()
            cat.locator('#organelleList').select_option('centrosome')
            expect(cat.locator('#organelleList')).to_have_value('centrosome')
            expect(page.locator('#organelleList')).to_have_value('centrosome')
            expect(cat.locator('html')).to_have_attribute('lang',lang)
        finally:cat.close()
    return 'all model parts match list, SVG/list/keyboard/touch, type clears stale common/exclusive selection, library inspect and saved model'
if __name__=='__main__':
    sys.exit(run_checks([('T38',ROUTE,explore)]))
