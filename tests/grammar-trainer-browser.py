"""T44: enter via the catalog; exercise, feedback, fresh example & counter regression in Chromium."""
from pathlib import Path
import importlib.util
from urllib.parse import urlsplit
from playwright.sync_api import expect
s=importlib.util.spec_from_file_location('common',Path(__file__).with_name('timeline-and-map-browser.py'))
common=importlib.util.module_from_spec(s);s.loader.exec_module(common)

def grammar(initial,lang,offline):
    key='ustazlab_grammar_trainer_v1'
    # Old locally stored review items could have unusable choice keys. Do not blame learners.
    seed=dict(totalSolved=3,totalErrors=1,score=20,streak=0,bestStreak=2,lang='ru',
              mistakesPool=[dict(type='choice',prompt='Legacy incomplete example',correct='three',options=['one','two'])])
    initial.evaluate('([k,v])=>window.ULPrivate.local.setItem(k,JSON.stringify(v))',[key,seed])
    u=urlsplit(initial.url);origin=f'{u.scheme}://{u.netloc}'
    # A new tab is an independent temporary privacy scope; preserve the real same-tab catalog path.
    cat=initial;cat.goto(origin+'/for-teachers/app/?lang='+lang)
    cat.locator('#catalogSearchInput').fill('Grammar Trainer')
    nav=[];errors=[]
    def record(r):
        if r.request.resource_type=='document' and urlsplit(r.url).path=='/app/grammar-trainer.html':nav.append(r.from_service_worker)
    cat.context.on('response',record)
    cat.locator('[data-id="grammar-trainer"] a[href="/app/grammar-trainer.html"]').press('Enter')
    page=cat;page.on('pageerror',lambda e:errors.append(str(e)));page.wait_for_load_state()
    p=page.locator
    def hit(loc):
        if isinstance(loc,str):loc=p(loc)
        if page.evaluate('navigator.maxTouchPoints>0'):loc.tap(timeout=15000)
        else:loc.press('Enter')
    def option(text):return p('.option-btn[data-answer="'+text+'"]')
    def totals():
        return page.evaluate("k=>{const d=JSON.parse(window.ULPrivate.local.getItem(k));return [d.totalSolved,d.totalErrors,d.score,d.bestStreak]}",key)
    def topic(id):
        hit('#mainNav [data-view=topics]');hit('.topic-card[data-topic="'+id+'"]')
        hit('#view-topic-detail button[onclick="App.startPracticeForCurrentTopic()"]')
    try:
        if offline:assert nav and nav[-1] and not page.evaluate('navigator.onLine'),nav
        expect(p('html')).to_have_attribute('lang',lang)
        hit('#view-home button[onclick="App.startMistakesReview()"]')
        expect(p('#feedbackTitle')).to_have_text('Бұл тапсырманы тексеру мүмкін емес' if lang=='kk' else 'Это задание нельзя проверить')
        expect(p('#qActionToolbar')).to_be_hidden();assert totals()==[3,1,20,2]
        hit('#btnNextQuestion')
        expect(p('#summaryCorrectVal')).to_have_text('0/0');expect(p('#summaryScoreEarned')).to_have_text('+0')
        topic('to_be')
        # Empty choice, Enter on an option or a hint button: no unsolicited/double scoring.
        expect(p('#qPromptText')).to_have_text('She ___ my best friend.')
        hit('#btnCheckAnswer');expect(p('#attemptNotice')).not_to_be_empty();assert totals()==[3,1,20,2]
        hit(option('is'));assert totals()==[3,1,20,2]
        hit('#btnCheckAnswer')
        expect(p('#qFeedbackCard')).to_have_class('feedback-card correct');expect(p('#qFeedbackCard')).to_be_focused()
        expect(p('#feedbackExplanationText')).to_contain_text('Ереже:' if lang=='kk' else 'Правило:')
        assert p('.option-btn.correct').count()==1 and p('.option-btn.correct').get_attribute('data-answer')=='is'
        assert totals()==[4,1,30,2]
        hit('#btnNewExample')
        expect(p('#qPromptText')).to_have_text('My classmates ___ ready for the lesson.')
        expect(p('#btnCheckAnswer')).to_be_visible();expect(p('.option-btn.selected')).to_have_count(0)
        assert totals()==[4,1,30,2];hit('#btnCheckAnswer');assert totals()==[4,1,30,2]
        hit(option('is'));hit('#btnCheckAnswer')
        expect(p('#qFeedbackCard')).to_have_class('feedback-card incorrect')
        expect(p('#feedbackRevealText')).to_contain_text('are')
        expect(p('#feedbackExplanationText')).to_contain_text('we/you/they are')
        expect(p('.option-btn.correct .option-marker')).to_have_text('✓');expect(p('.option-btn.incorrect .option-marker')).to_have_text('×')
        assert p('.option-btn.correct').evaluate('e=>getComputedStyle(e).backgroundColor')!=p('.option-btn.incorrect').evaluate('e=>getComputedStyle(e).backgroundColor')
        assert totals()==[5,2,30,2]
        hit('#btnNextQuestion');expect(p('#qFeedbackCard')).to_be_hidden()
        expect(p('#qPromptText')).to_have_text('They ___ (not / be) at school on Sundays.')
        p('#qAnswerInput').fill('   ');p('#qAnswerInput').press('Enter');assert totals()==[5,2,30,2]
        p('#qAnswerInput').fill('  ARE    NOT!  ')
        p('#qAnswerInput').press('Enter');expect(p('#qFeedbackCard')).to_have_class('feedback-card correct')
        assert totals()==[6,2,40,2]
        hit('#btnNextQuestion')
        p('#qAnswerInput').fill('is');p('#qAnswerInput').press('Enter');assert totals()==[6,2,40,2]
        hit(p('.token-word-btn').filter(has_text='are'))
        expect(p('#qAnswerInput')).to_have_value('is')
        p('#qAnswerInput').press('Enter');expect(p('#qFeedbackCard')).to_have_class('feedback-card correct')
        hit('#btnNextQuestion');hit(option('Present Simple (To Be)'));hit('#btnCheckAnswer');hit('#btnNextQuestion')
        expect(p('#summaryCorrectVal')).to_have_text('4/5');expect(p('#summaryAccuracyVal')).to_have_text('80%');expect(p('#summaryScoreEarned')).to_have_text('+40');expect(p('#summaryBestStreak')).to_have_text('3')
        hit('#mainNav [data-view=home]');expect(p('#dashAccuracy')).to_have_text('75%')
        # Start a different topic; stale answers and a previous rule do not carry over.
        topic('past_simple');expect(p('#qPromptText')).to_have_text('Last summer we ___ to the Caspian Sea.')
        hit(option('went'));hit('#btnCheckAnswer');expect(p('#feedbackExplanationText')).to_contain_text('go → went')
        assert p('html').evaluate('e=>e.scrollWidth<=innerWidth+1')
        hit('#mainNav [data-view=stats]');row=p('#levelStatsTableBody tr').first
        assert row.locator('td').nth(2).inner_text()=='5' and row.locator('td').nth(3).inner_text()=='80%'
        hit('#mainNav [data-view=home]');hit('#view-home button[onclick="App.startMistakesReview()"]')
        # The first review item is the legacy ungradable fixture. The next is the genuine mistake
        # from the companion; its paired original is a different valid exercise on the same rule.
        hit('#btnNextQuestion');expect(p('#qPromptText')).to_have_text('She ___ my best friend.')
        hit(option('is'));hit('#btnCheckAnswer');expect(p('#qFeedbackCard')).to_have_class('feedback-card correct')
        other='ru' if lang=='kk' else 'kk'
        hit('.lang-btn[data-lang="'+('kz' if other=='kk' else 'ru')+'"]')
        expect(p('#feedbackExplanationText')).to_contain_text('Ереже:' if other=='kk' else 'Правило:')
        hit('.lang-btn[data-lang="'+('kz' if lang=='kk' else 'ru')+'"]')
        assert page.evaluate("k=>JSON.parse(window.ULPrivate.local.getItem(k)).mistakesPool.length",key)==1
        assert not errors,errors
        return 'catalog, keyboard/tap, right/wrong, same-rule new example, empty/legacy not scored, normalization, real per-round/level stats'
    finally:
        cat.context.remove_listener('response',record)

if __name__=='__main__': raise SystemExit(common.run_checks([('T44','/app/grammar-trainer.html',grammar)]))
