"""T05: actual teacher builder, duplicate labels, keyboard/touch pairs and local-voice fallback."""
from pathlib import Path
import os,re,sys,importlib.util
from playwright.sync_api import expect
here=Path(__file__).resolve().parent;root=Path(os.environ.get('T05_CHECKOUT',here.parent))
sp=importlib.util.spec_from_file_location('classroom',root/'tests/timeline-and-map-browser.py');h=importlib.util.module_from_spec(sp);sp.loader.exec_module(h)
route='/app/word-match.html'
def run(page,lang,offline):
    q=page.locator;touch=page.evaluate('navigator.maxTouchPoints>0')
    if offline and touch and q('#ulOffline button').is_visible():q('#ulOffline button').tap()
    def act(node,key='Enter'):
        if touch:node.tap()
        else:node.press(key)
    mode=lambda m:q('button[data-mode="'+m+'"]')
    tab=lambda t:q('button[data-tab="'+t+'"]')
    status=q('#matchStatus');can=q('#matchCancel');hud=q('#hudMatched');err=q('#hudErrors')
    def fit():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),page.evaluate("[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,15).map(e=>[e.id,e.className,e.getBoundingClientRect().right])")
    def literal(side,txt):
        return q(('#colLeft' if side=='L' else '#colRight')+' button.match-card:not(:disabled)').filter(has_text=re.compile('^'+re.escape(txt)+'$'))
    # The KK spelling, casing, and author-entered column headings must survive the shared translation walker.
    title='Үш жұп · Ә және І '+('2' if offline else '1');left='Әліппе';third='Іні';right1='Кітап';right2='Әріптер';right3='Іні — младший брат'
    act(tab('builder'));q('#builderTitleInput').fill(title)
    q('#builderColLeft').fill('Ә · I');q('#builderColRight').fill('І · II')
    rows=q('#builderPairsTbody tr');assert rows.count()>=3
    for i,(a,b) in enumerate([(left,right1),(left,right2),(third,right3)]):
        rows.nth(i).locator('.in-left').fill(a)
        if i!=2:rows.nth(i).locator('.in-right').fill(b)
    act(q('#btnSaveSet'));expect(q('#builderNotice')).to_be_visible();expect(q('#tab-builder')).to_be_visible()
    rows.nth(2).locator('.in-right').fill(right3);act(q('#btnSaveSet'))
    expect(q('#hudSetTitle')).to_have_text(title);expect(hud).to_have_text('0 / 3')
    expect(literal('L',left)).to_have_count(2);expect(q('#colRight .col-header')).to_have_text('І · II');fit()
    expect(status).to_have_attribute('role','status');expect(status).to_have_attribute('aria-atomic','true')
    expect(q('#matchHow')).to_contain_text('Enter')
    # If the device does not have an installed voice, it must not pretend that speech is enabled.
    real=page.evaluate("""lang=>!!window.speechSynthesis?.getVoices()?.some(v=>v.localService&&v.lang.toLowerCase().split(/[-_]/)[0]===lang)""",lang)
    if not real:
        expect(q('#matchVoice')).to_be_disabled();expect(q('#matchVoiceNote')).to_contain_text('дауыс' if lang=='kk' else 'голоса')
    # Genuine Tab identity, press Enter/Space, cancel by Escape or explicit touch action.
    first=literal('L',left).first
    if not touch:
        q('#matchStatus').evaluate("e=>{e.tabIndex=-1;e.focus()}");page.keyboard.press('Tab')
        assert page.evaluate("document.activeElement.matches('#colLeft button')");assert page.evaluate("document.activeElement.matches(':focus-visible')")
    act(first,'Space');expect(first).to_have_attribute('aria-pressed','true')
    expect(status).to_contain_text(left)
    if touch:can.tap()
    else:page.keyboard.press('Escape')
    expect(can).to_be_disabled();expect(first).to_be_focused();expect(first).to_have_attribute('aria-pressed','false')
    # Mismatch, double-click protection, and correction.
    act(first);act(literal('R',right3));expect(err).to_have_text('1');expect(hud).to_have_text('0 / 3')
    expect(status).to_contain_text('сәйкес емес' if lang=='kk' else 'Не совпало')
    assert q('#colLeft button.wrong').evaluate("b=>getComputedStyle(b).backgroundColor")==q('#colRight button.wrong').evaluate("b=>getComputedStyle(b).backgroundColor")=='rgb(255, 241, 237)'
    first_idx=first.get_attribute('data-idx')
    other=q('#colRight button:not([data-idx="'+first_idx+'"])').filter(has_text=re.compile('^(Кітап|Әріптер)$')).first
    used=other.text_content();used_idx=other.get_attribute('data-idx')
    act(first);act(other,'Space');expect(hud).to_have_text('1 / 3');expect(err).to_have_text('1')
    expect(q('#colLeft button[data-idx="'+first_idx+'"]')).to_be_disabled();expect(q('#colRight button[data-idx="'+used_idx+'"]')).to_be_disabled()
    expect(literal('L',left)).to_have_count(1);expect(status).to_contain_text(used)
    act(literal('R',right2 if used==right1 else right1));act(literal('L',left));expect(hud).to_have_text('2 / 3')
    act(literal('L',third));act(literal('R',right3));modal=q('#endScreenModal')
    expect(modal).to_be_visible();expect(modal).to_have_attribute('role','dialog');expect(q('#btnEndPlayAgain')).to_be_focused()
    expect(q('#endMatchedVal')).to_have_text('3');expect(q('#endErrorsVal')).to_have_text('1');expect(q('#endAccuracyVal')).to_have_text('75%')
    expect(q('#endSubtitle')).to_contain_text('75%');expect(q('#endTitle')).to_contain_text('Барлық' if lang=='kk' else 'Все пары')
    expect(q('#colLeft .matched')).to_have_count(3);expect(q('#colRight .matched')).to_have_count(3);fit()
    # Review just the mistaken pair, then reopen authored set and prove drag mode works without dragging.
    act(q('#btnEndReviewErrors'));expect(hud).to_have_text('0 / 1');expect(err).to_have_text('0')
    act(q('#colLeft button'));act(q('#colRight button'));expect(modal).to_be_visible();expect(q('#endAccuracyVal')).to_have_text('100%')
    act(q('#btnEndPlayAgain'));expect(hud).to_have_text('0 / 1')
    response=page.reload()
    if offline:assert response.from_service_worker and not page.evaluate('navigator.onLine')
    act(tab('library'));act(q('.set-card').filter(has_text=title).locator('button'))
    for m in ['drag','lines']:
        act(mode(m));expect(hud).to_have_text('0 / 3')
        for a,b in [(left,right1),(left,right2),(third,right3)]:
            act(literal('L',a).first);act(literal('R',b));
        expect(q('#endMatchedVal')).to_have_text('3');expect(q('#endErrorsVal')).to_have_text('0');expect(modal).to_be_visible()
        if m=='lines':expect(q('#lineCanvasSvg line')).to_have_count(3)
        q('#btnEndPlayAgain').press('Escape');expect(modal).to_be_hidden();expect(q('#btnRestartGame')).to_be_focused()
    # Hidden identity must not penalize identical visible cards in Memory either.
    act(mode('memory'))
    def mem(side,txt):
        return q('#memoryGrid button:not(:disabled)[data-side="'+side+'"]').filter(has=q('.memory-card-front').filter(has_text=re.compile('^'+re.escape(txt)+'$')))
    a=mem('A',left).first
    expect(a).not_to_have_attribute('aria-label',re.compile(re.escape(left)))
    ai=a.get_attribute('data-pair-id')
    b=q('#memoryGrid button[data-side=B]:not([data-pair-id="'+ai+'"])').filter(has=q('.memory-card-front').filter(has_text=re.compile('^(Кітап|Әріптер)$'))).first
    word=b.locator('.memory-card-front').text_content()
    act(a);act(b);expect(hud).to_have_text('1 / 3')
    act(mem('A',left));act(mem('B',right2 if word==right1 else right1));act(mem('A',third));act(mem('B',right3))
    expect(modal).to_be_visible();expect(q('#endErrorsVal')).to_have_text('0');act(q('#btnEndClose'))
    # A valid alternative translation must not appear as an incorrect distractor.
    act(mode('choice'))
    for i in range(3):
        expect(q('.choice-prompt-title')).to_have_text(('Сұрақ' if lang=='kk' else 'Вопрос')+' '+str(i+1)+' / 3');word=q('.choice-prompt-word').text_content()
        opts=q('#choiceOpts button');valid=opts.filter(has_text=re.compile('^(Кітап|Әріптер)$') if word==left else re.compile('^'+re.escape(right3)+'$'))
        expect(valid).to_have_count(1);act(valid);expect(hud).to_have_text(str(i+1)+' / 3')
    expect(modal).to_be_visible();expect(q('#endAccuracyVal')).to_have_text('100%');fit()
    return 'teacher-built 3 pairs, equal labels interchangeable but counted separately, correction/review, focus/voice state, all five modes'
if __name__=='__main__':
    overlay=os.environ.get('T05_CANDIDATE')
    if overlay:
        original=h.Quiet.translate_path
        h.Quiet.translate_path=lambda self,path:overlay if path.partition('?')[0]==route else original(self,path)
    sys.exit(h.run_checks([('T05',route,run)]))
