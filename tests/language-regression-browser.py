"""Q05 targeted RU/KK: two reading tools + exact author-content roundtrip."""
import json, re, sys
from pathlib import Path
from runpy import run_path
from subprocess import run
from playwright.sync_api import expect
shared=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
checks=shared['run_checks']
LETTERS='Ә Ғ Қ Ң Ө Ұ Ү Һ І'

def catalog(page,lang,offline):
    p=page.locator
    snippets={
      'reading-comprehension':('четыре типа вопросов','сұрақтың төрт түрі', 'Четыре типа вопросов','Сұрақтың төрт түрі'),
      'syllable-builder':('32 русских, 29 казахских и 9 английских','32 орысша, 29 қазақша және 9 ағылшынша','Четыре упражнения','Төрт жаттығу'),
    }
    kk=lang=='kk'
    for slug,(ru,ks,guide_ru,guide_kk) in snippets.items():
        card=p(f'.catalog-card[data-id="{slug}"]')
        p('#catalogSearchInput').fill('читай и понимай' if slug=='reading-comprehension' else 'конструктор слогов и слов')
        expect(card).to_be_visible()
        expect(card.locator('.catalog-card-desc')).to_contain_text(ks if kk else ru)
        btn=card.locator('.btn-how-it-works')
        btn.click()
        expect(p('#modalAppCapabilities')).to_contain_text(guide_kk if kk else guide_ru)
        expect(p('#modalAppCapabilities li')).to_have_count(3)
        assert not re.search(r'100|drag\s*&\s*drop|перетаскив|5 типов|5 түрлі|скорост',p('#modalAppCapabilities').inner_text(),re.I)
        expect(p('#modalAppLaunchBtn')).to_have_attribute('href',f'/app/{slug}.html')
        page.keyboard.press('Escape')
        expect(p('#modalAppCapabilities')).to_be_hidden()
    return 'localized actual catalog copy, capabilities, links; no unimplemented claims'

def read(page,lang,offline):
    p=page.locator;kk=lang=='kk';alerts=[]
    page.on('dialog',lambda d:(alerts.append(d.message),d.dismiss()))
    expect(p('h1')).to_have_text('Оқы және түсін' if kk else 'Читай и понимай')
    assert ('Оқы және түсін' if kk else 'Читай и понимай') in page.title()
    expect(p('#btnPrintSheet')).to_have_accessible_name('Басып шығару' if kk else 'Печать')
    expect(p('#questionsProgressPill')).to_have_text('0 / 4 орындалды' if kk else '0 / 4 выполнено')
    p('#btnCheckAnswers').press('Enter')
    expect(p('#finishStatus')).to_contain_text('1')
    expect(p('#finishStatus')).to_contain_text(re.compile('сұрақ' if kk else 'вопрос',re.I))
    p('#btnOpenTeacherModal').press('Enter')
    p('#customLang').select_option('ru' if kk else 'kz')
    p('#btnSaveCustomStory').press('Enter')
    assert alerts and ('толық толтырыңыз' if kk else 'Заполните заголовок') in alerts[-1],alerts
    p('#btnCloseModal').press('Enter')
    expect(p('#teacherModal')).to_be_hidden()
    title=p('#storyTitle').inner_text()
    page.emulate_media(media='print')
    expect(p('#btnPrintSheet')).to_be_hidden()
    expect(p('#storyTitle')).to_be_visible()
    printed=run(['pdftotext','-layout','-','-'],input=page.pdf(format='A4'),capture_output=True,check=True).stdout.decode()
    norm=lambda t:' '.join(t.split())
    assert norm(title) in norm(printed),(title,printed[:300])
    assert ('Басып шығару' if kk else 'Печать карточки') not in printed
    return 'RU/KK title, numeric live feedback, opposite-content-language error, accessible print and real PDF'

def syllable(page,lang,offline):
    p=page.locator;kk=lang=='kk'
    assert ('Буындардан сөз құра' if kk else 'Собери слово по слогам') in page.title()
    expect(p('.mode-btn[data-tab]')).to_have_count(4)
    expect(p('#btnSoundToggle')).to_have_accessible_name(re.compile('Дыбыс' if kk else 'Звук',re.I))
    p('#btnOpenCustomModal').press('Enter')
    p('#customWordsTextarea').fill('а--на');p('#btnSaveCustomWords').press('Enter')
    expect(p('#customError')).to_be_visible()
    expect(p('#customError')).to_contain_text(re.compile('буын|дефис' if kk else 'слог|дефис',re.I))
    p('#customWordsTextarea').fill('ә-ке' if kk else 'Кни-га');p('#btnSaveCustomWords').press('Enter')
    p('#tabBtnCount').press('Enter')
    p('#choiceCardsGrid button').filter(has_text=re.compile('^2 ')).press('Enter')
    expect(p('#valScore')).to_have_text('1')
    expect(p('#feedbackBanner')).to_contain_text(re.compile('дұрыс' if kk else 'верно',re.I))
    return 'metadata, four modes, accessible sound, localized bad input, numeric successful outcome'

def roundtrip(page,lang,offline):
    p=page.locator; notices=[]; origin=page.url.split('/app/')[0];route='/app/sentence-builder.html'
    def observe(t):t.on('dialog',lambda d:(notices.append(d.message),d.accept()))
    def titles(t):return t.locator('.set-card .set-title')
    page.evaluate("window.ULPrivate.local.removeItem('ustazlab_sentence_builder_v1')")
    initial=page.reload()
    if offline:assert initial.from_service_worker
    observe(page)
    p('[data-tab=builder]').press('Enter')
    p('#btnSaveCustomSet').press('Enter')
    assert ('кемінде 2' if lang=='kk' else 'минимум 2') in notices[-1],notices
    p('#builderSetTitle').fill('Книга')
    p('.in-target').nth(0).fill('Книга.');p('.in-ru').nth(0).fill('Книга')
    p('.in-target').nth(1).fill(LETTERS+'.');p('.in-ru').nth(1).fill(LETTERS)
    p('#btnSaveCustomSet').press('Enter')
    expect(p('#hudSetTitle')).to_have_text('Книга')
    for code in ('kz','ru'):
        p(f'.lang-btn[data-lang={code}]').press('Enter')
        expect(p('#hudSetTitle')).to_have_text('Книга')
        expect(p('#wordsPool button').filter(has_text=re.compile('^Книга$'))).to_have_accessible_name('Книга')
    # Re-open in KK so the real shared auto-translator (not just native switch) runs.
    r=page.goto(origin+route+'?lang=kk')
    if offline:assert r.from_service_worker
    p('[data-tab=library]').press('Enter')
    authored=titles(page).filter(has_text=re.compile('^Книга$'))
    expect(authored).to_have_count(1)
    with page.expect_download() as dl:p('#btnExportAllJson').press('Enter')
    downloaded=dl.value.path()
    content=json.loads(downloaded.read_bytes().decode('utf-8'))
    record=next(row for row in content['customSets'] if row['title']=='Книга')
    assert [(row['target'],row['ru']) for row in record['exercises']]==[('Книга.','Книга'),(LETTERS+'.',LETTERS)]
    # Clear only this isolated test's tool state before importing the actual file in a new tab.
    page.evaluate("window.ULPrivate.local.removeItem('ustazlab_sentence_builder_v1')")
    fresh=page.context.new_page();observe(fresh)
    try:
        r=fresh.goto(origin+route+'?lang=kk')
        if offline:assert r.from_service_worker
        q=fresh.locator
        q('[data-tab=library]').press('Enter')
        expect(titles(fresh).filter(has_text=re.compile('^Книга$'))).to_have_count(0)
        q('#jsonFileInput').set_input_files(str(downloaded))
        expect(titles(fresh).filter(has_text=re.compile('^Книга$'))).to_have_count(1)
        assert 'Импортталған жинақ: 1' in notices[-1],notices
        q('.set-card').filter(has=q('.set-title').get_by_text('Книга',exact=True)).locator('button').press('Enter')
        expect(q('#hudSetTitle')).to_have_text('Книга')
        q('#btnCheckAnswer').press('Enter')
        expect(q('#feedbackBox')).to_have_text('Алдымен жауап құрастырыңыз.')
        for _ in range(3):q('#btnHint').press('Enter')
        expect(q('#feedbackBox')).to_contain_text('Subject + Verb + Object + Place + Time')
        for word in ('Книга','.'):q('#wordsPool button').filter(has_text=re.compile('^'+re.escape(word)+'$')).press('Enter')
        q('#btnCheckAnswer').press('Enter')
        expect(q('#hudCorrectCount')).to_have_text('1')
        q('#btnNextExercise').press('Enter')
        assert sorted(q('#wordsPool button').all_text_contents())==sorted(LETTERS.split()+['.'])
    finally:fresh.close()
    # Shared suite checks the originating locale for each test callback.
    page.goto(origin+route+'?lang='+lang)
    return 'literal Книга, Ә Ғ Қ Ң Ө Ұ Ү Һ І, formula, native switch, real UTF-8 download/import/KK reopen'

if __name__=='__main__':
    sys.exit(checks([
      ('Q05-catalog','/for-teachers/app/',catalog),
      ('Q05-T45','/app/reading-comprehension.html',read),
      ('Q05-T46','/app/syllable-builder.html',syllable),
      ('Q05-author','/app/sentence-builder.html',roundtrip),
    ]))
