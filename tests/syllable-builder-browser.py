"""T46: accessible syllable assembly and repair on the real classroom page."""
from pathlib import Path
import importlib.util,os,re,sys
from playwright.sync_api import expect
here=Path(__file__).resolve().parent
root=Path(os.environ.get('T46_CHECKOUT',here.parent))
spec=importlib.util.spec_from_file_location('class_harness',root/'tests/timeline-and-map-browser.py');h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
route='/app/syllable-builder.html'
def run(page,lang,offline):
    p=page.locator;touch=page.evaluate("navigator.maxTouchPoints>0")
    if offline and touch and p('#ulOffline button').is_visible():p('#ulOffline button').tap()
    expect(p('html')).to_have_attribute('lang',lang)
    expect(p('#dictionaryReview')).to_contain_text('ана тілі' if lang=='kk' else 'носителем языка')
    def act(q,key='Enter'):
        if touch:q.tap()
        else:q.press(key)
    def fit():
        assert p('html').evaluate('e=>e.scrollWidth<=innerWidth+1'),page.evaluate("""[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,12).map(e=>[e.id,e.className,e.getBoundingClientRect().right])""")
    def pool(text):return p('#syllablesPool button:not(:disabled)').filter(has_text=re.compile('^'+re.escape(text.upper())+'$')).first
    def fill(parts):
        for part in parts:act(pool(part),'Space')
    def board():return p('#assemblyLine .assembly-slot:not(.empty)').all_text_contents()
    undo=p('#btnUndoLast');again=p('#btnRepeatWord');feedback=p('#feedbackBanner');score=p('#valScore')
    def load_word(raw):
        p('#btnOpenCustomModal').press('Enter')
        expect(p('#customWordsTextarea')).to_be_focused()
        p('#customWordsTextarea').fill(raw)
        act(p('#btnSaveCustomWords'))
        expect(p('#customWordsModal')).to_be_hidden()
        expect(p('#btnOpenCustomModal')).to_be_focused()
    # Isolate an existing four-syllable word using the same public selectors a teacher would use.
    parts=['құ','лын','ша','ғым'] if lang=='kk' else ['зем','ля','ни','ка']
    p('#selectTopic').select_option('family' if lang=='kk' else 'food')
    p('#selectSyllableCount').select_option('4')
    expect(p('#syllablesPool button')).to_have_count(4);fit()
    assert sorted(p('#syllablesPool button').all_text_contents())==sorted(v.upper() for v in parts)
    for bb in p('#syllablesPool button').all():
        box=bb.bounding_box()
        assert box['width']>=44 and box['height']>=44 and bb.evaluate('e=>parseFloat(getComputedStyle(e).fontSize)')>=24
    expect(undo).to_be_disabled()
    fill(parts[:2])
    expect(score).to_have_text('0')
    wrong=parts[:2]+[parts[3],parts[2]]
    fill(wrong[2:])
    assert board()==[v.upper() for v in wrong]
    expect(feedback).to_be_visible()
    expect(feedback).to_contain_text('қайтарып' if lang=='kk' else 'Отмени')
    expect(p('#assemblyLine .wrong')).to_have_count(2)
    page.wait_for_timeout(850)
    assert board()==[v.upper() for v in wrong]
    if not touch:expect(undo).to_be_focused()
    act(undo)
    assert board()==[v.upper() for v in wrong[:-1]]
    expect(pool(parts[2])).to_be_enabled()
    expect(pool(parts[2])).to_be_focused()
    act(undo,'Space')
    assert board()==[v.upper() for v in parts[:2]]
    expect(undo).to_be_enabled();fill(parts[2:])
    expect(feedback).to_be_visible()
    expect(feedback).to_contain_text('дұрыс' if lang=='kk' else 'верно')
    expect(score).to_have_text('1');expect(undo).to_be_disabled()
    expect(p('#syllablesPool button:disabled')).to_have_count(4)
    assert board()==[v.upper() for v in parts]
    # No timer can replace the solved word while a pupil is reading it.
    page.wait_for_timeout(1350);assert board()==[v.upper() for v in parts]
    act(again);assert board()==[]
    expect(undo).to_be_disabled()
    fill(parts);expect(score).to_have_text('1')
    expect(feedback).to_contain_text('ұпай өзгерген жоқ' if lang=='kk' else 'счёт не изменился')
    # Teacher entry with duplicate syllable texts must represent two distinct tiles.
    syl='ба' if lang=='kk' else 'ма'
    load_word(syl+'-'+syl);assert board()==[]
    fill([syl]);expect(p('.syllable-tile:disabled')).to_have_count(1)
    act(undo);expect(p('.syllable-tile:not(:disabled)')).to_have_count(2)
    fill([syl,syl]);expect(score).to_have_text('2')
    # Reject an invalid draft without replacing the valid list. Escape returns to the trigger.
    p('#btnOpenCustomModal').press('Space');p('#customWordsTextarea').fill('а--на')
    p('#btnSaveCustomWords').press('Enter');expect(p('#customError')).to_be_visible()
    p('#customWordsTextarea').press('Escape');expect(p('#btnOpenCustomModal')).to_be_focused()
    expect(score).to_have_text('2')
    # Native-language 3-letter words used to freeze the Split mode's distractor generator.
    if lang=='kk':
        load_word('ә-ке');p('#tabBtnSplit').press('Enter')
        expect(p('#choiceCardsGrid button')).to_have_count(2)
        p('#choiceCardsGrid button').filter(has_text='Ә · КЕ').press('Enter')
        expect(feedback).to_contain_text('дұрыс')
        p('#tabBtnBuild').press('Enter');fill(['ә','ке'])
        # These are literal records in the built-in Kazakh bank, not an independent linguistic certification.
        for item in ['кө-бе-лек','түл-кі','қа-лам','ша-ңы-рақ','ай-да-һар']:
            load_word(item);fill(item.split('-'))
            assert ''.join(board())==item.replace('-','').upper()
    # An empty combination must not silently substitute a word from the wrong set.
    p('#selectTopic').select_option('custom');p('#selectSyllableCount').select_option('4')
    expect(p('#wordHintText')).to_contain_text('сөз жоқ' if lang=='kk' else 'нет слов')
    expect(p('#syllablesPool button')).to_have_count(0);expect(again).to_be_hidden()
    p('#selectSyllableCount').select_option('all');expect(again).to_be_visible();fit()
    # Prepared offline route and an actual saved teacher list survive reload in the same session.
    response=page.reload()
    if offline:assert response.from_service_worker and not page.evaluate('navigator.onLine')
    p('#selectTopic').select_option('custom')
    assert p('#syllablesPool button').count()>=2
    return 'real keyboard/touch correction, exact token undo, duplicate tiles, stable success/repeat/score, short split, native letters'
if __name__=='__main__':
    candidate=os.environ.get('T46_CANDIDATE')
    if candidate:
        orig=h.Quiet.translate_path
        h.Quiet.translate_path=lambda self,path:candidate if path.partition('?')[0]==route else orig(self,path)
    sys.exit(h.run_checks([('T46',route,run)]))
