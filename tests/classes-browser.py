"""Serve the site at localhost:8150. Uses synthetic users only."""
from shutil import which
import sys
from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8150'
with sync_playwright() as w:
    browser = w.chromium.launch(executable_path=which('chromium'), args=['--no-sandbox','--ignore-certificate-errors'])
    for lang,width in [('ru',390),('kk',768),('ru',1280),('kk',320)]:
        c = browser.new_context(viewport=dict(width=width,height=850),service_workers='block',reduced_motion='reduce')
        c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
        p = c.new_page()
        errors = []
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda e:errors.append(e.text) if e.type=='error' and 'Failed to load' not in e.text else None)
        p.set_default_timeout(5500)
        p.goto(base+'/lesson/?lang='+lang+'#bundle',timeout=30000)
        p.evaluate("localStorage.setItem('teacher-session',JSON.stringify({user:{id:'demo'}}))")
        p.reload(wait_until="domcontentloaded")
        choices = p.locator('#classChoices button')
        def add(grade,subject='Математика'):
            p.click('#addClass')
            p.fill('#newGrade',grade)
            p.fill('#newSubject',subject)
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            p.click('#newClass .primary')
        add('5А')
        p.fill('#topic','Бөлшектер')
        add('5Б')
        assert not p.input_value('#topic')
        p.fill('#topic','Углы')
        add('5a','математика')
        assert choices.count()==2 and p.input_value('#topic')=='Бөлшектер'
        add('5А','Физика')
        assert choices.count()==3 and not p.input_value('#topic')
        choices.nth(1).click()
        p.reload(wait_until="domcontentloaded")
        assert p.input_value('#topic')=='Углы'
        p.click('#removeClass')
        assert choices.count()==2
        p.click('#undoClass')
        choices.first.click()
        assert p.input_value('#topic')=='Бөлшектер'
        p.click('#to-memory')
        p.fill('#note','draft')
        p.once('dialog',lambda d:d.dismiss())
        choices.last.click()
        assert p.input_value('#grade')=='5А'
        p.fill('#note','')
        p.evaluate("localStorage.setItem('teacher-session',JSON.stringify({user:{id:'second'}}))")
        p.reload(wait_until="domcontentloaded")
        p.wait_for_selector('#addClass')
        assert choices.count()==0 and not p.input_value('#topic')
        p.evaluate("sessionStorage.setItem('teacher-session',JSON.stringify({user:{id:'demo'}}))")
        p.reload(wait_until="domcontentloaded")
        add('6В')
        assert p.input_value('#grade')=='6В'
        p.fill('#topic','Shared topic')
        assert not p.evaluate("JSON.stringify(localStorage).includes('Shared topic')")
        p.evaluate("() => { Storage.prototype.setItem=()=>{throw Error('quota')} }")
        add('7В')
        assert choices.count()==1 and p.inner_text('#classStatus')
        assert not errors,errors
        print(lang,width,'PASS')
        c.close()
    browser.close()
