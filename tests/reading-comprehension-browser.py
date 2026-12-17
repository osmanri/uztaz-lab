"""Master T45: actual catalog entry, story navigation, first-hint snapshot and cold reload."""
from pathlib import Path
from runpy import run_path
from urllib.parse import urlsplit
import os,sys
from playwright.sync_api import expect

root=Path(os.environ.get('T45_ROOT',Path(__file__).resolve().parents[1]))
base=run_path(str(root/'tests/timeline-and-map-browser.py'))
checks=base['run_checks']
if candidate:=os.environ.get('T45_CANDIDATE'):
    class Candidate(base['Quiet']):
        def translate_path(self,path):
            if urlsplit(path).path=='/app/reading-comprehension.html':return str(Path(candidate).resolve())
            return super().translate_path(path)
    checks.__globals__['Quiet']=Candidate

def check(page,lang,offline):
    origin=page.url.split('/app/')[0]
    touch=page.evaluate('navigator.maxTouchPoints>0')
    catalog=page.context.new_page()
    catres=catalog.goto(origin+'/for-teachers/app/?lang='+lang)
    if offline:assert catres.from_service_worker
    catalog.locator('#catalogSearchInput').fill('читай и понимай')
    with catalog.expect_popup() as opened:catalog.locator('a[href="/app/reading-comprehension.html"]').first.click()
    app=opened.value;app.set_default_timeout(3500);p=app.locator;errors=[];app.on('pageerror', lambda exc:errors.append(str(exc)))
    def action(el):
        if touch:
            el.scroll_into_view_if_needed()
            target=el.evaluate("""e=>{const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return [x,y,r.height,e.contains(document.elementFromPoint(x,y))]}""")
            assert target[2]>=43.9 and target[3],(el.text_content(),target)
            app.touchscreen.tap(target[0],target[1])
        else:el.press('Enter')
    def choose(el):
        if touch:action(el.locator('xpath=..'))
        else:el.press('Space')
        expect(el).to_be_checked()
    try:
        expect(p('html')).to_have_attribute('lang',lang)
        if offline:assert not app.evaluate('navigator.onLine')
        expect(p('#storyTitle')).to_contain_text('пчёлы' if lang=='ru' else 'Аралар')
        expect(p('.question-item')).to_have_count(4)
        expect(p('#btnShowHints')).to_have_count(0)
        size=p('#btnCheckAnswers').bounding_box()
        assert size and size['width']>150 and 44<=size['height']<85,size
        q=lambda k:p('#qwrap_q'+str(k))
        choose(q(1).locator('input').nth(0))
        action(q(1).locator('.use-hint'))  # already correct when opened
        expect(p('#tip_q1')).to_be_visible()
        expect(p('#hintPolicy')).to_contain_text('Көмекті ашсаң' if lang=='kk' else 'Если откроешь подсказку')
        action(q(2).locator('.use-hint'))  # no answer at the time
        choose(q(2).locator('input').nth(1))
        action(q(2).locator('.to-paragraph'))
        expect(p('#reading_p3')).to_be_focused()
        expect(p('#backToQuestion')).to_contain_text('2')
        action(p('#nextParagraph'));expect(p('#reading_p4')).to_be_focused()
        reload=app.reload()
        if offline:assert reload.from_service_worker
        expect(p('#reading_p4')).to_be_focused()
        action(p('#backToQuestion'))
        expect(q(2).locator('input').nth(1)).to_be_focused()
        expect(q(2).locator('input').nth(1)).to_be_checked()
        expect(q(1).locator('input').first).to_be_checked()
        for n in (0,2):choose(q(2).locator('input').nth(n))
        action(p('#btnCheckAnswers'))
        expect(p('#finishStatus')).to_contain_text('3')
        expect(p('#resultSummaryCard')).to_be_hidden();expect(p('#hint_q2')).to_be_hidden()
        expect(q(3).locator('.incomplete-note')).to_contain_text('3')
        # Empty topic must not grade or retain a stale story; switching back retains this story.
        p('#selectTopic').select_option('fairy');expect(p('#btnCheckAnswers')).to_be_disabled()
        expect(p('#questionsProgressPill')).to_have_text('0 / 0')
        p('#selectTopic').select_option('all');expect(q(2).locator('input:checked')).to_have_count(3)
        for row,b in enumerate((True,True,False)):choose(q(3).locator('tbody tr').nth(row).locator('input[value="'+str(b).lower()+'"]'))
        for idx,sel in enumerate(q(4).locator('select').all()):
            sel.focus();sel.press('Home');sel.press(str(idx+1));expect(sel).to_have_value(str(idx+1))
        # Related paragraph rereading without an explicit hint must not mark the sequence as assisted.
        action(q(4).locator('.to-paragraph'));expect(p('#reading_p1')).to_be_focused()
        action(p('#backToQuestion'));expect(q(4).locator('select').last).to_be_focused()
        action(p('#btnCheckAnswers'))
        expect(p('#resultSummaryCard')).to_be_focused();expect(p('#btnNextStory')).to_be_hidden();expect(p('#scorePercentage')).to_have_text('100%')
        expect(p('#independenceSummary')).to_have_text('Көмексіз дұрыс: 3. Көмектен кейін дұрыс: 1.' if lang=='kk' else 'Верно без помощи: 3. Верно после подсказки: 1.')
        expect(p('#resultBreakdownList div').first).to_contain_text('көмекке дейін дұрыс' if lang=='kk' else 'верно до подсказки')
        expect(p('#hint_q2')).to_be_visible();expect(q(2).locator('input').first).to_be_disabled()
        app.reload();expect(p('#resultSummaryCard')).to_be_focused()
        assert p('html').evaluate('e=>e.scrollWidth<=innerWidth+1'),app.evaluate('[innerWidth,document.documentElement.scrollWidth]')
        # A different grade has its own independent draft; cancelling reset must not erase answers.
        p('#selectGrade').select_option('3');expect(p('#resultSummaryCard')).to_be_hidden()
        expect(q(1).locator('input:checked')).to_have_count(0);choose(q(1).locator('input').first)
        p('#selectGrade').select_option('2');expect(p('#scorePercentage')).to_have_text('100%')
        app.once('dialog', lambda d:d.dismiss());action(p('#btnResetCurrent'))
        expect(p('#resultSummaryCard')).to_be_visible()
        app.once('dialog', lambda d:d.accept());p('#restartStory').press('Enter')
        expect(p('#resultSummaryCard')).to_be_hidden();expect(p('#questionsProgressPill')).to_contain_text('0 / 4')
        expect(p('.use-hint').first).to_be_enabled()
        p('#selectGrade').select_option('3');expect(q(1).locator('input').first).to_be_checked()
        # Native language switch loads a distinct story. It must not import another language's answer.
        other='ru' if lang=='kk' else 'kz';selected='kz' if lang=='kk' else 'ru'
        def switch(code,expected):
            with app.expect_navigation(wait_until='domcontentloaded',timeout=12000):
                action(p('.lang-btn[data-lang='+code+']'))
            expect(p('.question-item')).to_have_count(4)
            expect(p('.lang-btn[data-lang='+code+']')).to_have_attribute('aria-pressed','true')
            expect(p('html')).to_have_attribute('lang',expected)
        switch(other,'ru' if lang=='kk' else 'kk')
        expect(q(1).locator('input:checked')).to_have_count(0)
        switch(selected,lang)
        expect(q(1).locator('input').first).to_be_checked()
        assert not errors,errors
        return 'catalog; exact paragraph, last control, saved answers/reload, hints before/after, completion and story-specific reset'
    finally:app.close();catalog.close()

def startup_guard():
    """Hold the actual same-origin i18n.js response, then release it; no mocked translator."""
    from functools import partial
    from http.server import ThreadingHTTPServer
    from shutil import which
    from threading import Event,Thread
    from playwright.sync_api import sync_playwright
    gate=Event()
    class Held(checks.__globals__['Quiet']):
        def do_GET(self):
            if urlsplit(self.path).path=='/assets/js/i18n.js':gate.wait(20)
            return super().do_GET()
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Held,directory=str(root)))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch(executable_path=os.environ.get('CHROME') or which('chromium'),
                args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
            ctx=b.new_context(viewport={'width':320,'height':844},has_touch=True,service_workers='block')
            p=ctx.new_page();p.goto(f'http://127.0.0.1:{server.server_port}/app/reading-comprehension.html?lang=ru',wait_until='commit')
            ru=p.locator('.lang-btn[data-lang=ru]');kk=p.locator('.lang-btn[data-lang=kz]')
            expect(ru).to_be_disabled();expect(kk).to_be_disabled()
            assert p.evaluate("document.readyState==='loading'&&!window.UL_I18N")
            gate.set();expect(p.locator('.question-item')).to_have_count(4);expect(ru).to_be_enabled();expect(kk).to_be_enabled()
            with p.expect_navigation(wait_until='domcontentloaded'):kk.tap()
            expect(p.locator('html')).to_have_attribute('lang','kk');expect(p.locator('.question-item')).to_have_count(4)
            print('PASS T45 startup guard: native RU/KK disabled until real JS ready, native touch switches language after release',flush=True)
            b.close()
    finally:
        gate.set();server.shutdown();server.server_close()

if __name__=='__main__':
    startup_guard()
    sys.exit(checks([('T45','/app/reading-comprehension.html',check)]))
