"""Synthetic exchange files only. Serve repository on localhost:8150."""
from playwright.sync_api import sync_playwright
from shutil import which
import json, sys

base = sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8150'
with sync_playwright() as w:
    b = w.chromium.launch(executable_path=which('chromium'),args=['--no-sandbox','--ignore-certificate-errors'])
    for lang,width in [('ru',390),('kk',768),('kk',1280)]:
        p=b.new_page(viewport=dict(width=width,height=860),service_workers='block',reduced_motion='reduce')
        p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda e:print(e.text[:100]) if e.type=='error' and 'Failed to load' not in e.text else None)
        p.set_default_timeout(10000)
        # Capture the Web Share payload in the test tab. Never open a real share sheet.
        p.add_init_script("""Object.defineProperties(navigator,{
          canShare:{value:({files})=>files.length===1},
          share:{value:async ({files})=>{window.captured=JSON.parse(await files[0].text())}}
        })""")
        p.goto(base+'/sor-builder?lang='+lang,timeout=30000)
        p.click('#sbExample')
        p.fill('#sbGrade','5Б')
        p.wait_for_function("JSON.parse(localStorage.ul_sor_works)[0].grade==='5Б'")
        def works():
            return p.evaluate('JSON.parse(localStorage.ul_sor_works)')
        original=works()[0]
        p.click('#sbTemplate')
        assert p.is_disabled('#sbAccept')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth && sbExchange.scrollWidth<=sbExchange.clientWidth+1')
        p.check('#sbReviewed')
        text='Тест <b>2 + 3</b>'
        p.locator('#sbExchangeBody textarea').first.fill(text)
        assert not p.is_checked('#sbReviewed') and p.is_disabled('#sbAccept')
        p.check('#sbReviewed')
        with p.expect_download() as download:
            p.click('#sbAccept')
        raw=download.value.path().read_bytes()
        data=json.loads(raw)
        assert data['tasks'][0]['text']==text and 'grade' not in data
        assert works()[0]==original
        p.click('#sbTemplate')
        assert p.is_disabled('#sbSend') and not p.evaluate('!!window.captured')
        p.check('#sbReviewed')
        p.click('#sbSend')
        p.wait_for_function('!!window.captured')
        sent=p.evaluate('window.captured')
        assert 'grade' not in sent and sent['tasks'][0]['text']==original['tasks'][0]['textA']
        assert all(set(t)=={'text','points'} for t in sent['tasks'])
        def upload(content):
            p.set_input_files('#sbTemplateFile',dict(name='test.ustaz.json',mimeType='application/json',buffer=content))
            p.wait_for_selector('#sbExchange[open]')
        upload(b'{}')
        assert p.inner_text('#sbExchangeError') and p.is_hidden('#sbAccept')
        p.click('#sbCancel')
        upload(raw)
        assert text in p.inner_text('#sbExchangeBody')
        p.keyboard.press('Escape')
        assert works()==[original]
        upload(raw)
        p.evaluate("""() => {
          window.saveItem=Storage.prototype.setItem;
          Storage.prototype.setItem=function(k,v) {
            if(k==='ul_sor_works' && JSON.parse(v).length>1) throw new Error('quota');
            return window.saveItem.call(this,k,v);
          };
        }""")
        p.click('#sbAccept')
        assert p.inner_text('#sbExchangeError') and p.input_value('#sbGrade')=='5Б'
        assert len(works())==1
        p.evaluate('() => {Storage.prototype.setItem=window.saveItem}')
        p.click('#sbAccept')
        assert p.input_value('#sbGrade')==''
        new,previous=works()
        assert previous['id']==original['id'] and previous['tasks']==original['tasks']
        assert new['tasks'][0]['textA']==text and new['tasks'][0]['answerA']==''
        p.reload(timeout=30000)
        assert p.locator('[data-f=textA]').first.input_value()==text
        assert not errors,errors
        print(lang,width,'PASS')
        p.close()
