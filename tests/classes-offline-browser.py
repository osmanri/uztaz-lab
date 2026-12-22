"""Serve on localhost:8150. Close Chromium completely before starting offline."""
from shutil import which
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

base = 'http://localhost:8150'
with TemporaryDirectory() as profile, sync_playwright() as w:
    errors = []
    for offline in [False, True]:
        c = w.chromium.launch_persistent_context(
            profile, executable_path=which('chromium'), offline=offline,
            args=['--no-sandbox', '--ignore-certificate-errors'])
        p = c.pages[0]
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.on('console', lambda e: errors.append(e.text)
             if e.type == 'error' and 'Failed to load' not in e.text else None)
        if not offline:
            p.goto(base + '/my/#files', wait_until='domcontentloaded')
            p.wait_for_selector('#tfReady.tf-ready', timeout=130000)
            assert p.evaluate('!!navigator.serviceWorker.controller')
            p.evaluate("""localStorage.setItem('teacher-session', JSON.stringify({
                user:{id:'demo-account',email:'class@example.invalid'}
            }))""")
        p.goto(base + '/lesson/?lang=kk#bundle', wait_until='domcontentloaded')
        p.wait_for_selector('#addClass')
        if not offline:
            p.click('#addClass')
            p.fill('#newGrade', '7Ә')
            p.fill('#newSubject', 'Қазақстан тарихы')
            p.click('#newClass .primary')
            p.fill('#topic', 'Қазақ хандығы')
        else:
            assert p.evaluate('!navigator.onLine && !!navigator.serviceWorker.controller')
            p.click('#classChoices button')
            assert p.input_value('#topic') == 'Қазақ хандығы'
            print('Class and topic restored after full restart offline')
            tab = c.new_page()
            tab.goto(base + '/lesson/', wait_until='domcontentloaded')
            tab.evaluate("localStorage.removeItem('teacher-session')")
            p.wait_for_function("""!document.querySelector('#classChoices button')
                && !document.querySelector('#topic').value""")
            print('Second tab logout cleared selection')
        c.close()
    assert not errors, errors
