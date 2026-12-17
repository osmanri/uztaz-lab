"""T06: real catalog, builder, duplicate identity, separate punctuation grading, undo."""
import os,re,sys
from pathlib import Path
from runpy import run_path
from urllib.parse import urlsplit
from playwright.sync_api import expect
root=Path(os.environ.get('T06_ROOT',Path(__file__).resolve().parents[1]))
base=run_path(str(root/'tests/timeline-and-map-browser.py'));checks=base['run_checks']
if candidate:=os.environ.get('T06_CANDIDATE'):
    class Candidate(base['Quiet']):
        def translate_path(self,path):
            if urlsplit(path).path=='/app/sentence-builder.html':return str(Path(candidate).resolve())
            return super().translate_path(path)
    checks.__globals__['Quiet']=Candidate
def check(page,lang,offline):
    origin=page.url.split('/app/')[0]
    c=page.context;cat=c.new_page(); res=cat.goto(origin+'/for-teachers/app/?lang='+lang);touch=cat.evaluate('navigator.maxTouchPoints>0')
    if offline:assert res.from_service_worker
    cat.locator('#catalogSearchInput').fill('Sentence Builder')
    launch=cat.locator('.catalog-card[data-id=sentence-builder] a[href="/app/sentence-builder.html"]')
    expect(launch).to_be_visible()
    with cat.expect_popup() as op:launch.press('Enter')
    app=op.value;app.set_default_timeout(4000);p=app.locator
    errors=[];app.on('pageerror',lambda e:errors.append(str(e)));app.on('dialog',lambda d:d.accept())
    def run(btn):
        if touch:
            btn.scroll_into_view_if_needed()
            x,y,height,ok=btn.evaluate("""e=>{const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return [x,y,r.height,e.contains(document.elementFromPoint(x,y))]}""")
            assert height>=43.9 and ok,(btn.inner_text(),height,x,y,ok)
            app.touchscreen.tap(x,y)
        else:btn.press('Enter')
    def choose(word):
        target=p('#wordsPool .word-tile:not(:disabled)').filter(has_text=re.compile('^'+re.escape(word)+'$')).first
        run(target)
    def ids():return p('#targetSlot .placed').evaluate_all('xs=>xs.map(e=>e.dataset.id)')
    def words():return p('#targetSlot .placed').all_text_contents()
    def assessment(order,punct):
        run(p('#btnCheckAnswer'))
        expect(p('#orderGrade')).to_have_attribute('data-ok',str(order).lower())
        expect(p('#punctGrade')).to_have_attribute('data-ok',str(punct).lower())
    try:
        expect(p('#wordsPool button').first).to_be_visible()
        expect(p('.lang-btn.active')).to_have_attribute('data-lang','kz' if lang=='kk' else 'ru')
        expect(p('html')).to_have_attribute('lang',lang)
        if offline:assert not app.evaluate('navigator.onLine')
        p('.nav-tab-btn[data-tab=builder]').press('Enter')
        p('#builderSetTitle').fill('Two copies');p('.in-target').nth(0).fill('We go, then go.');p('.in-target').nth(1).fill('Is this ready?')
        p('#btnSaveCustomSet').press('Enter');expect(p('#hudSetTitle')).to_have_text('Two copies')
        expect(p('#wordsPool button')).to_have_count(6)
        assert sorted(p('#wordsPool button').all_text_contents())==sorted(['We','go',',','then','go','.'])
        doubles=p('#wordsPool button').filter(has_text=re.compile('^go$'))
        assert len(set(doubles.evaluate_all("xs=>xs.map(e=>e.getAttribute('aria-label'))")))==2
        for w in ['We','go','then','go']:choose(w)
        before=ids();assert len(set(before))==4
        select=p('#targetSlot button').nth(1);run(select)
        run(p('#removeTile'));assert before[1] not in ids() and before[3] in ids()
        run(p('#undoMove'));assert ids()==before
        assessment(True,False)
        expect(p('#targetSlot .token-gap[data-kind=punct]')).to_be_visible();expect(p('#targetSlot [aria-invalid=true]')).to_have_count(0)
        expect(p('#orderGrade')).to_contain_text('Сөздердің реті' if lang=='kk' else 'Порядок слов')
        expect(p('#punctGrade')).to_contain_text('Тыныс белгілері' if lang=='kk' else 'Пунктуация')
        errorsbefore=p('#hudErrorCount').text_content()
        assessment(True,False);assert errorsbefore==p('#hudErrorCount').text_content()
        # A correct final period is not the error when an earlier comma is missing.
        choose('.');assessment(True,False)
        gap=p('#targetSlot .token-gap[data-kind=punct]');expect(gap).to_be_visible()
        assert gap.evaluate('e=>[e.previousElementSibling.textContent,e.nextElementSibling.textContent]')==['go','then']
        expect(p('#targetSlot .token-error')).to_have_count(0)
        expect(p('#punctGrade')).to_contain_text('2')
        run(p('#undoMove'))
        choose(',');choose('.')
        comma=p('#targetSlot button').filter(has_text=re.compile('^,$'));run(comma)
        run(p('#moveLeft'));run(p('#moveLeft'));assert words()==['We','go',',','then','go','.']
        stable=ids()
        run(p('#targetSlot button').nth(3));run(p('#moveRight'));assert words()==['We','go',',','go','then','.']
        assessment(False,True)
        err=p('#targetSlot .token-error');expect(err).to_have_count(1);assert err.text_content()=='go'
        flag=err.locator('.tile-flag')
        expect(flag).to_be_visible()
        assert flag.evaluate('e=>getComputedStyle(e,"::after").content')=='"!"'
        run(p('#undoMove'));assert ids()==stable
        # Reset is itself reversible, including the two independently placed occurrences.
        run(p('#btnResetCurrent'));expect(p('#targetSlot button')).to_have_count(0);run(p('#undoMove'));assert ids()==stable
        assessment(True,True);expect(p('#btnCheckAnswer')).to_be_hidden();expect(p('#btnNextExercise')).to_be_visible()
        expect(p('#hudCorrectCount')).to_have_text('1');expect(p('#targetSlot button:disabled')).to_have_count(6)
        run(p('#btnNextExercise'));expect(p('#undoMove')).to_be_disabled();expect(p('#wordsPool button')).to_have_count(4)
        assert '?' in p('#wordsPool button').all_text_contents()
        for w in ['Is','this','?']:choose(w)
        assessment(False,True)
        gap=p('#targetSlot .token-gap[data-kind=word]');expect(gap).to_be_visible()
        assert gap.evaluate('e=>[e.previousElementSibling.textContent,e.nextElementSibling.textContent]')==['this','?']
        expect(p('#targetSlot [aria-invalid=true]')).to_have_count(0)
        choose('ready');run(p('#moveLeft'));assessment(True,True)
        assert app.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        assert not errors,errors
        return 'catalog → native builder; duplicate identities, reversible move/remove/reset, word-only and punctuation-only errors, correct finish'
    finally:app.close();cat.close()
if __name__=='__main__':sys.exit(checks([('T06','/app/sentence-builder.html',check)]))
