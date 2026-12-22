import sys, os
from shutil import which
from playwright.sync_api import sync_playwright

base=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8150'
with sync_playwright() as w:
    b=w.chromium.launch(executable_path=os.environ.get('CHROME') or which('chromium'),args=['--no-sandbox','--ignore-certificate-errors'])
    for lang,width in [('ru',390),('kk',1280)]:
        c=b.new_context(service_workers='block',viewport={'width':width,'height':850},reduced_motion='reduce')
        c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
        p=c.new_page()
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda e:print(e.text[:100]) if e.type=='error' and 'Failed to load' not in e.text else None)
        p.set_default_timeout(7000)
        p.goto(base+'/my/?lang='+lang+'#files',wait_until='domcontentloaded',timeout=30000)
        p.wait_for_selector('#tfLogin')
        p.evaluate("""async()=>{
            const {stored}=await import('/assets/js/files-store.js?v=1');
            const blob=new Blob(['A'.repeat(600)+' SECOND']);
            await stored('readwrite',s=>s.put({path:'demo/a',id:'demo',date:Date.now(),name:'PRIVATE.txt',size:blob.size,blob}));
            localStorage.setItem('teacher-session',JSON.stringify({user:{id:'demo',email:'Test@users.ustaz.invalid'}}));
        }""")
        c.add_init_script("Object.defineProperty(navigator,'onLine',{get:()=>false})")
        p.reload(wait_until='domcontentloaded',timeout=30000)
        p.click('#tfList .tf-open')
        p.wait_for_selector('#tfBody pre')
        p.click('.lf-preview')
        assert p.evaluate('!document.fullscreenElement')
        p.wait_for_selector('.lf-screen pre')
        p.keyboard.press('ArrowRight')
        p.locator('.lf-screen').filter(has_text='SECOND').wait_for()
        p.click('.lf-present')
        p.locator('.lf-board button').filter(has_text='1 мин').click()
        assert 'SECOND' in p.inner_text('.lf-screen') and 'PRIVATE' not in p.inner_text('#p07Surface')
        p.focus('.lf-board input')
        p.keyboard.press('Escape')
        p.wait_for_selector('#p07Neutral')
        assert not p.is_visible('#tfDialog') and 'SECOND' not in p.inner_text('#p07Surface')
        p.click('#p07Return')
        assert p.is_visible('#tfDialog') and not p.is_visible('.lf-board')
        p.click('#tfDialog .tf-row .tf-main')
        p.wait_for_selector('.lf-present:enabled')
        assert not p.evaluate('document.fullscreenElement')
        p.locator('#tfDialog .lf-board button').filter(has_text='Выйти' if lang=='ru' else 'шығу').click()
        assert p.is_visible('#tfDialog') and not p.is_visible('.lf-board') and not errors
        print(lang,width,'explicit one-page approval, neutral exit and teacher return')
        c.close()
