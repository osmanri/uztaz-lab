"""Serve on localhost:8150. No requests to the account service."""
import sys
from shutil import which
from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8150'
with sync_playwright() as w:
    b = w.chromium.launch(executable_path=which('chromium'), args=['--no-sandbox','--ignore-certificate-errors'])
    for lang,width in [('ru',390),('kk',768),('kk',1280)]:
        c = b.new_context(viewport=dict(width=width,height=850),service_workers='block',reduced_motion='reduce')
        p = c.new_page()
        c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
        errors = []
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda e:print(e.text[:100]) if e.type=='error' and 'Failed to load' not in e.text else None)
        p.set_default_timeout(10000)
        p.goto(base+'/lesson/?lang='+lang+'#memory',timeout=30000)
        p.evaluate("localStorage.setItem('teacher-session',JSON.stringify({user:{id:'demo'}}))")
        p.click('#demo')
        for grade in ['5А','5Б']:
            p.fill('#grade',grade)
            p.fill('#parallel','')
            p.fill('#topic','TestTopic '+grade)
            p.fill('#note','PRIVATE '+grade)
            p.click('#quick')
            p.wait_for_function("g=>JSON.parse(localStorage.ul_planner||'[]')[0]?.grade===g",arg=grade)
        p.goto(base+'/?lang='+lang,timeout=30000)
        assert '5Б' in p.inner_text('#tdContinue') and 'PRIVATE' not in p.inner_text('body')
        p.click('#tdOthersLabel')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        p.click('#tdLinks a')
        p.wait_for_selector('#result-bridge .result')
        assert p.input_value('#grade')=='5А'
        p.goto(base+'/?lang='+lang,timeout=30000)
        p.click('#tdHide')
        assert '5А' in p.inner_text('#tdContinue')
        assert p.evaluate('JSON.parse(localStorage.ul_planner).length')==2
        other = p.context.new_page()
        other.goto(base+'/',wait_until='domcontentloaded',timeout=30000)
        other.evaluate("localStorage.removeItem('teacher-session')")
        p.wait_for_selector('#tdContinue',state='hidden')
        assert 'TestTopic' not in p.text_content('body')
        other.evaluate("localStorage.setItem('teacher-session',JSON.stringify({user:{id:'another'}}))")
        p.reload(timeout=30000)
        assert 'TestTopic' not in p.text_content('body') and not errors,errors
        print(lang,width,'PASS')
        p.context.close()
