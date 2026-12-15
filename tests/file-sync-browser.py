"""Run with Playwright and local server on localhost:8150. All storage responses are mocked."""
from playwright.sync_api import sync_playwright
import base64
from shutil import which
base = 'http://localhost:8150'

def key(s):
    return '1' * 36 + '_' + base64.urlsafe_b64encode(s.encode()).decode().strip('=')
keys = [key(x) for x in ['Task.txt', 'Read.txt']]
with sync_playwright() as w:
    b = w.chromium.launch(executable_path=which('chromium'), args=['--no-sandbox', '--ignore-certificate-errors'])
    for lang, width in [('ru', 390), ('kk', 1280)]:
        c = b.new_context(viewport=dict(width=width, height=850), service_workers='block', reduced_motion='reduce', accept_downloads=True)
        p = c.new_page()
        p.set_default_timeout(8500)
        errors = []
        failed = True
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.on('console', lambda e: print('console', e.text[:120]) if e.type == 'error' and 'Failed to load' not in e.text else None)

        def route(r):
            u = r.request.url
            if u.startswith(base):
                return r.continue_()
            if '/rest/v1/lesson_labels' in u:
                return r.fulfill(json=[])
            if '/storage/v1/object/list/' in u:
                return r.fulfill(json=[dict(id='f' + str(i), name=k, metadata=dict(size=4), created_at='2026-12-14T00:00:00Z') for i, k in enumerate(keys)])
            for i, k in enumerate(keys):
                if u.endswith(k):
                    if i and failed:
                        return r.abort('connectionreset')
                    return r.fulfill(body=b'ABCD' if i else b'TEST', content_type='application/octet-stream')
            return r.abort()
        c.route('**/*', route)

        def login(personal):
            p.evaluate("personal=>{(personal?localStorage:sessionStorage).setItem('teacher-session',JSON.stringify({user:{id:personal?'demo':'other',email:'Test@users.ustaz.invalid'},access_token:'fake',expires_at:Date.now()/1000+3600}))}", personal)
            p.reload(wait_until='domcontentloaded', timeout=30000)
        p.goto(base + '/my?lang=' + lang, wait_until='domcontentloaded', timeout=30000)
        login(True)
        p.wait_for_selector('.tf-delete:enabled')
        assert '1 / 2' in p.inner_text('.mat-copies'), p.inner_text('#tfPanel')[:360]
        c.set_offline(True)
        p.wait_for_selector('.mat-copies a[href="#receive"]')
        p.click('#tfPanel .fa-download >> ..')
        assert p.locator('#tfList .tf-open').count() == 1
        assert '1 / 2' in p.inner_text('.mat-copies')
        p.click('.lf-row .fa-check-circle >> ..')
        p.locator('.lf-result').filter(has_text='1 / 2').wait_for()
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert '1 / 2' in p.inner_text('.lf-result')
        p.click('.mat-copies summary')
        assert 'Read.txt' in p.inner_text('.mat-copies')
        assert p.locator('.mat-copies a[href="#receive"]').is_visible()
        p.click('#tfList .tf-open')
        with p.expect_download() as d:
            p.click('#tfDownload')
        assert d.value.path().read_bytes() == b'TEST'
        p.click('#tfClose')
        p.locator('#tfPanel .lf-row').first.locator('button').first.click()
        failed = False
        c.set_offline(False)
        p.wait_for_function("document.querySelector('.mat-copies')?.innerText.includes('2 / 2')")
        assert p.locator('#tfList .tf-open').count() == 2
        print(lang, 'reconnect ok')
        p.click('#tfUser + button')
        p.wait_for_selector('#tfLogin')
        login(False)
        p.wait_for_selector('.tf-delete:enabled')
        assert '0 / 2' in p.inner_text('.mat-copies')
        c.set_offline(True)
        p.click('#tfUser + button')
        p.wait_for_selector('#matOfflineNote')
        assert not p.locator('#tfList .tf-item').count()
        assert not p.evaluate("localStorage.getItem('teacher-session')||sessionStorage.getItem('teacher-session')")
        assert not errors, errors
        print(lang, 'shared PC exit ok')
        c.close()
