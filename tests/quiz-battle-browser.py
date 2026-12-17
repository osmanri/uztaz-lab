"""T04: two teams through the real catalog, answer locking, rounds, empty scores and CSV."""
import csv, importlib.util
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect

spec=importlib.util.spec_from_file_location('common',Path(__file__).with_name('timeline-and-map-browser.py'))
common=importlib.util.module_from_spec(spec);spec.loader.exec_module(common)

def quiz(initial,lang,offline):
    u=urlsplit(initial.url);origin=f'{u.scheme}://{u.netloc}'
    cat=initial.context.new_page();cat.goto(origin+'/for-teachers/app/?lang='+lang)
    cat.locator('#catalogSearchInput').fill('Quiz Battle')
    docs=[];errors=[]
    def record(r):
        if r.request.resource_type=='document' and urlsplit(r.url).path=='/app/quiz-battle.html':docs.append(r.from_service_worker)
    cat.context.on('response',record)
    with cat.expect_popup() as x:cat.locator('[data-id="quiz-battle"] a[href="/app/quiz-battle.html"]').press('Enter')
    p=x.value;p.on('pageerror',lambda exc:errors.append(str(exc)));p.wait_for_load_state()
    q=p.locator;mobile=p.evaluate('navigator.maxTouchPoints>0')
    def hit(selector):
        loc=q(selector).first
        if mobile:loc.tap(timeout=15000)
        else:loc.press('Enter')
    def fit(what):
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(what,p.evaluate('[document.documentElement.scrollWidth,innerWidth]'))
    def counts():return p.evaluate('app.session.players.map(p=>[p.score,p.correctCount,p.wrongCount])')
    def setup(played,mode='classic'):
        hit('button[onclick="app.openSetup()"]' if played else '#view-results button[onclick*="openSetup"]')
        if mode!='classic':hit('.mode-card[onclick="app.setSetupMode(\''+mode+'\')"]')
        hit('#btn-team-mode');hit('[data-qb-count="2"]')
        expect(q('#btn-team-mode')).to_have_attribute('aria-pressed','true');expect(q('[data-qb-count="2"]')).to_have_attribute('aria-pressed','true')
        names=q('#setup-players-list input');expect(names).to_have_count(2)
        expect(names.first).to_have_value('Команда 1')
        names.first.fill('Әлия "А"');names.nth(1).fill('Інжу');names.nth(1).press('Tab')
        q('#setup-rounds-select').select_option('2' if played else '1');q('#setup-q-per-round-select').select_option('3')
        q('#setup-time-select').select_option('0' if played else '10')
        q('#setup-chk-shuffle-q').uncheck();q('#setup-chk-shuffle-opt').uncheck()
        fit('setup');hit('button[onclick="app.startBattleSession()"]')
        expect(q('#view-game')).to_have_class('app-view active');fit('arena')
    def rows():
        return q('#results-table-body tr').evaluate_all('rs=>rs.map(r=>[...r.cells].map(c=>c.textContent.trim()))')
    try:
        if offline:assert docs and docs[-1] and not p.evaluate('navigator.onLine'),docs
        expect(q('html')).to_have_attribute('lang',lang)
        setup(True);expect(q('#q-prompt-text')).to_contain_text('14')
        expect(q('#arena-scoreboard-strip .active-turn')).to_contain_text('Әлия "А"')
        hit('.option-btn[data-val="63"]');expect(q('#qbFeedbackTitle')).to_have_attribute('data-feedback','correct')
        assert counts()==[[10,1,0],[0,0,0]],counts()
        # Re-tap the very same option and try a different answer/key without moving on.
        hit('.option-btn[data-val="63"]');p.keyboard.press('2');assert counts()==[[10,1,0],[0,0,0]],counts()
        hit('#arena-feedback-overlay button');expect(q('#arena-scoreboard-strip .active-turn')).to_contain_text('Інжу')
        hit('#btn-submit-text-q');expect(q('#qbInputNote')).not_to_be_empty();assert counts()==[[10,1,0],[0,0,0]]
        q('#q-text-input').fill('13');hit('#btn-submit-text-q');hit('#btn-submit-text-q')
        expect(q('#qbFeedbackTitle')).to_have_attribute('data-feedback','wrong');assert counts()==[[10,1,0],[0,0,1]]
        hit('#arena-feedback-overlay button');hit('button[onclick="app.skipCurrentQuestion()"]')
        expect(q('#hud-round-num')).to_have_text('Раунд 2 / 2');expect(q('#hud-question-num')).to_have_text(('Сұрақ' if lang=='kk' else 'Вопрос')+' 4 / 6')
        expect(q('#arena-scoreboard-strip .active-turn')).to_contain_text('Інжу')
        for _ in range(3):hit('button[onclick="app.skipCurrentQuestion()"]')
        expect(q('#view-results')).to_have_class('app-view active')
        header=q('#qbResultsWrap thead th').all_text_contents()
        assert header[1:6]==(['Команда','Ұпай','Дұрыс','Қате','Дәлдік'] if lang=='kk' else ['Команда','Очки','Верно','Ошибки','Точность']),header
        assert rows()==[['#1','Әлия "А"','10','1','0','100%','1'],['#2','Інжу','0','0','1','0%','0']],rows()
        fit('results');expect(q('#podium-stage-container')).to_be_visible()
        if mobile:
            expect(q('#qbResultsHint')).to_be_hidden()
            assert q('#results-table-body tr').first.evaluate("e=>getComputedStyle(e).display==='grid' && e.getBoundingClientRect().width<=innerWidth && e.cells[5].dataset.label!==''")
        with p.expect_download() as dl:hit('button[onclick="app.exportResultsCsv()"]')
        saved=list(csv.reader(Path(dl.value.path()).read_text(encoding='utf-8-sig').splitlines(),delimiter=';'))
        assert saved[0][:-1]==header and saved[1][1:]==rows()[0][1:]+['1'] and saved[2][1:]==rows()[1][1:]+['1'],saved
        # Use the real timer with a controlled clock: no answer, no fake error or champion.
        p.clock.install();setup(False)
        hit('#qbPause');expect(q('#qbPause')).to_have_attribute('aria-pressed','true')
        p.clock.fast_forward(11000);expect(q('#arena-feedback-overlay')).not_to_have_class('feedback-card-overlay show')
        hit('#qbPause');p.clock.fast_forward(11000);expect(q('#qbFeedbackTitle')).to_have_attribute('data-feedback','unanswered')
        assert counts()==[[0,0,0],[0,0,0]]
        hit('#arena-feedback-overlay button')
        # A text question must not steal focus back after the teacher moves to Skip.
        skip=q('button[onclick="app.skipCurrentQuestion()"]');skip.focus();p.clock.fast_forward(250);expect(skip).to_be_focused()
        for _ in range(2):hit('button[onclick="app.skipCurrentQuestion()"]')
        expect(q('#view-results')).to_have_class('app-view active')
        no='Жауап жоқ' if lang=='kk' else 'Нет ответов'
        assert all(r[0]=='—' and r[2:] == ['0','0','0',no,'0'] for r in rows()),rows()
        expect(q('#qbResultsNote')).to_contain_text(no)
        expect(q('#podium-stage-container')).to_be_hidden()
        setup(False,'buzzer')
        double='#q-lifelines-bar button[onclick="app.useLifeline(\'double_points\')"]'
        expect(q(double)).to_be_disabled();hit('#b-btn-p2');expect(q('#arena-scoreboard-strip .active-turn')).to_contain_text('Інжу')
        hit(double);hit('.option-btn[data-val="63"]');assert counts()==[[0,0,0],[20,1,0]],counts()
        hit('#arena-feedback-overlay button');hit('button[onclick="app.skipCurrentQuestion()"]');hit('button[onclick="app.skipCurrentQuestion()"]')
        expect(q('#view-results')).to_have_class('app-view active')
        assert rows()[0][1:6]==['Інжу','20','1','0','100%'] and rows()[1][5]==no,rows()
        assert not errors,errors
        return 'catalog; two teams, right/wrong repeated, second round, seven aligned score columns & CSV, zero attempts/timeout and no winner'
    finally:
        cat.context.remove_listener('response',record);p.close();cat.close()

if __name__=='__main__':raise SystemExit(common.run_checks([('T04','/app/quiz-battle.html',quiz)]))
