"""Optional local regression checks. Requires Python Playwright and Chromium.
Serve the repository on localhost:8150, then run python tests/lesson-tools-browser.py.
"""
from shutil import which
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:8150/'


def check(page, lang):
    def visit(tool):
        page.goto(f'{BASE}app/{tool}.html?lang={lang}')

    page.goto(f'{BASE}lesson/?lang={lang}#memory')
    page.click('#demo')
    cases = [
        ('Вычитание дробей', 'Бөлшектерді азайту', '5/6 − 1/4'),
        ('Сравнение дробей', 'Бөлшектерді салыстыру', '1/7'),
        ('Вычитание десятичных дробей', 'Ондық бөлшектерді азайту', '0,7 − 0,28'),
    ]
    for ru, kk, expression in cases:
        page.fill('#topic', kk if lang == 'kk' else ru)
        page.fill('#note', 'Сравнение десятичных дробей · Периметр')
        page.click('#quick')
        page.locator('#result-bridge .result').filter(has_text=expression).first.wait_for()

    visit('equation-trainer')
    page.click('#modeBtnCustom')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.fill('#customEqInput', '2х = 3')
    page.press('#customEqInput', 'Enter')
    assert page.evaluate("document.activeElement.id === 'stepInputField'")
    solved = int(page.inner_text('#statSolvedTotal'))
    xp = page.inner_text('#statXpCount')
    for step in ['2x=3', 'x=1.5.8', 'x=1,5,8']:
        page.fill('#stepInputField', step)
        page.press('#stepInputField', 'Enter')
        assert page.inner_text('#statXpCount') == xp
        assert page.is_enabled('#stepInputField')
    page.fill('#stepInputField', 'х=1,5')
    page.press('#stepInputField', 'Enter')
    assert page.is_disabled('#stepInputField')
    assert int(page.inner_text('#statSolvedTotal')) == solved + 1
    assert page.inner_text('#stepPromptText') == ('Теңдеу шешілді!' if lang == 'kk' else 'Уравнение решено!')
    page.click('.lang-btn[data-lang="ru" ]' if lang == 'kk' else '.lang-btn[data-lang="kz"]')
    assert int(page.inner_text('#statSolvedTotal')) == solved + 1
    assert page.inner_text('#stepPromptText') == ('Уравнение решено!' if lang == 'kk' else 'Теңдеу шешілді!')

    visit('fraction-simulator')
    page.fill('#denominator', '4')
    page.fill('#numerator', '0')
    page.keyboard.press('Enter')
    assert page.locator('#svgContainer path').count() == 4
    assert not page.locator('#svgContainer [fill="#0d6efd"]').count()
    page.fill('#numerator', '1.5')
    page.keyboard.press('Enter')
    assert page.inner_text('#fractionHint') and not page.locator('#svgContainer svg').count()
    page.fill('#numerator', '7')
    page.keyboard.press('Enter')
    page.click('#modeToggle')
    assert '1 3/4' in page.inner_text('#fractionResult')
    assert page.locator('#svgContainer rect').count() == 8
    assert page.locator('#svgContainer [fill="#0d6efd"]').count() == 7

    visit('coordinate-trainer')
    page.evaluate('Math.random = () => 0.55')
    page.select_option('#stepSelect', '5')
    page.click('#tabPlot')
    assert page.inner_text('#plotTargetPrompt').endswith('(0; 0)')
    page.click('#tabIdentify')
    page.fill('#inputIdentifyX', '0.5')
    page.fill('#inputIdentifyY', '0')
    page.click('#btnCheckIdentify')
    assert page.inner_text('#statCompleted').endswith('0')
    page.fill('#inputIdentifyX', '0')
    page.keyboard.press('Enter')
    page.click('#btnCheckIdentify')
    assert '1 / 1' in page.inner_text('#statScore')

    visit('spinner')
    page.fill('#namesInput', 'A,B,C')
    page.focus('#spinBtnWrap')
    page.keyboard.press('Enter')
    page.wait_for_selector('#winnerModal[open]')
    assert page.inner_text('#winnerName') in ('A', 'B', 'C')
    page.keyboard.press('Escape')
    assert page.input_value('#namesInput') == 'A,B,C'

    visit('card-constructor')
    page.click('#btnTabStudy')
    page.focus('button[onclick="nextStudyCard()"]')
    page.keyboard.press('Enter')
    assert page.evaluate('currentStudyIndex') == 1
    assert not page.locator('#studyCardInner.is-flipped').count()
    page.click('#btnTabEditor')
    page.evaluate("""() => {
        const save = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
            if (key === 'ustazlab_card_set_v1') throw new DOMException('Full', 'QuotaExceededError');
            return save.call(this, key, value);
        };
    }""")
    page.fill('#deckTitleInput', 'Test')
    page.wait_for_selector('#cardSaveWarning')

    visit('quiz-battle')
    page.evaluate("""() => {
        app.openSetup();
        app.setupConfig.shuffleQuestions = false;
        app.startBattleSession();
        app.timer.stop();
    }""")
    page.keyboard.press('1')
    page.wait_for_selector('#arena-feedback-overlay.show')
    page.keyboard.press('Space')
    assert page.evaluate('app.session.currentQuestionIdx') == 1
    page.evaluate('app.timer.stop(); app.openEditor()')
    page.keyboard.press('1')
    assert not page.evaluate('app.session.isAnswerLocked')


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=which('chromium'))
        for language, width in [('ru', 390), ('kk', 1280)]:
            tab = browser.new_page(viewport={'width': width, 'height': 850},
                                   service_workers='block', reduced_motion='reduce')
            errors = []
            tab.on('pageerror', lambda error: errors.append(error))
            tab.route('**/*', lambda route: route.continue_()
                      if route.request.url.startswith(BASE) else route.abort())
            check(tab, language)
            assert not errors, errors
            tab.close()
            print(language, width, 'OK')
        browser.close()
