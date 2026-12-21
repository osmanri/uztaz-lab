"""U06: real /my device choices with inert synthetic files in a disposable Chromium profile.
No real account, permissions, cloud requests or user data. No isolation/migration claims.
"""
import base64,os,re,socket,tempfile,time
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from runpy import run_path
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')))
LOGIN='school-fixture'
DATA=b'Sample worksheet, no private data.'


def verify(c,origin,lang,width,cold,out):
    ru=lang=='ru';p=c.pages[0];q=p.locator;p.set_default_timeout(13000)
    response=p.goto(origin+'/my/?lang='+lang+('&run=cold' if cold else '&run=warm')+'#guide',wait_until='domcontentloaded')
    if cold:assert response.from_service_worker and response.headers.get('server-timing')=='ul-saved', (response.status,response.headers,p.url,p.title(),p.evaluate('navigator.onLine'))
    else:H['wait_prepared'](p)
    guide=q('#ulDeviceGuide');expect(guide).to_be_visible()
    for word in (['Общий ПК','15 минут','выхода из аккаунта','Загрузках'] if ru else ['Ортақ компьютер','15 минут','аккаунттан шыққанда','Жүктеулер']):
        expect(guide).to_contain_text(word)
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    assert not p.evaluate("localStorage.getItem('teacher-session')")
    # A harmless synthetic package is built via the existing supported format, never uploaded.
    payload=p.evaluate("""async()=>{const {pack}=await import('/assets/js/offline-folder.js?v=1');
      const file=new Blob(['Sample worksheet, no private data.']);
      const data=await pack([{name:'worksheet.txt',date:101,size:file.size}],JSON.stringify(['school-fixture','pass-fixture-abc']),()=>file);
      return btoa(String.fromCharCode(...new Uint8Array(await data.arrayBuffer())))}""")
    def vault():return p.evaluate("""async()=>!!await (await import('/assets/js/nearby.js?v=6')).vault('school-fixture','get')""")
    assert not vault()
    p.evaluate("location.hash='#transfer'");expect(guide).to_be_visible()
    guide.locator('a[href="#receive"]').click();expect(p).to_have_url(re.compile('#receive$'))
    expect(q('#tfNearby .near-usb')).to_have_js_property('open',True)
    q('#tfNearby input[accept=".ulpc"]').set_input_files({'name':'synthetic.ulpc','mimeType':'application/octet-stream','buffer':base64.b64decode(payload)})
    form=q('#tfNearby form');remember=form.locator('input[type=checkbox]');expect(remember).not_to_be_checked()
    expect(form).to_contain_text('15 минут')
    remember.check();remember.uncheck();assert not vault()
    form.locator('input[type=text]').fill(LOGIN);form.locator('input[type=password]').fill('pass-fixture-abc')
    form.locator('button[type=submit]').click();expect(q('#tfNearby .near-file')).to_have_text('worksheet.txt')
    assert not vault()
    q('#tfNearby .near-file').click();expect(q('#tfBody')).to_contain_text(DATA.decode())
    with p.expect_download() as dl:q('#tfDownload').click()
    f=out/f'{lang}-{width}-{cold}.txt';dl.value.save_as(f);assert f.read_bytes()==DATA
    q('#tfClose').click();q('#tfNearby button').filter(has_text='Закрыть папку' if ru else 'Папканы жабу').click()
    assert not vault()
    if not cold:
        # Opt in once, independently of cloud login. Checking alone is not a write;
        # submitting opens and stores this disposable synthetic encrypted package.
        guide.locator('a[href="#receive"]').click();expect(q('#tfNearby .near-usb')).to_have_js_property('open',True)
        q('#tfNearby input[accept=".ulpc"]').set_input_files({'name':'synthetic.ulpc','mimeType':'application/octet-stream','buffer':base64.b64decode(payload)})
        form.locator('input[type=checkbox]').check();assert not vault()
        form.locator('input[type=text]').fill(LOGIN);form.locator('input[type=password]').fill('pass-fixture-abc')
        form.locator('button[type=submit]').click();expect(q('#tfNearby .near-file')).to_be_visible();assert vault()
        q('#tfNearby button').filter(has_text='Закрыть папку' if ru else 'Папканы жабу').click()
        p.evaluate("location.hash='#files'");expect(q('#tfTrust')).not_to_be_checked()
        expect(q('#tfTrust').locator('..')).to_contain_text('Только на личном ПК' if ru else 'Тек жеке компьютерде')
        expect(q('#tfTrust').locator('..')).to_contain_text('проверка аккаунта через интернет' if ru else 'аккаунтты интернет арқылы растау')
        q('#tfTrust').check();q('#tfTrust').uncheck();assert not p.evaluate("localStorage.getItem('teacher-session')")
        # This is a local provider fixture; a remembered ID without a genuine
        # successful verification response must never unlock this flow.
        uid='u06-test-shared';token='u06-synthetic-token'
        def provider(route):
            req=route.request;path=urlsplit(req.url).path
            h={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET,POST,OPTIONS',
               'Access-Control-Allow-Headers':req.headers.get('access-control-request-headers','authorization,apikey,content-type,x-client-info')}
            if req.method=='OPTIONS':return route.fulfill(status=204,headers=h)
            if req.headers.get('authorization')!='Bearer '+token:return route.fulfill(status=401,json={},headers=h)
            if path=='/auth/v1/user':return route.fulfill(json={'id':uid},headers=h)
            if path=='/storage/v1/object/list/teacher-files' or path=='/rest/v1/lesson_labels':
                return route.fulfill(json=[],headers=h)
            if path=='/auth/v1/logout':return route.fulfill(status=204,headers=h)
            return route.abort()
        c.route('https://'+H['PROVIDER']+'/**',provider)
        p.evaluate("s=>sessionStorage.setItem('teacher-session',JSON.stringify(s))",
                   {'user':{'id':uid},'access_token':token,'expires_at':int(time.time())+3600})
        p.reload(wait_until='domcontentloaded')
        p.wait_for_function('uid=>window.ULPrivate?.verifiedId===uid',arg=uid)
        switch=q('#tfActions button').filter(has_text='Сохранить на личном' if ru else 'Жеке компьютерге сақтау')
        watched=[]
        def cancel(d):watched.append(d.message);d.dismiss()
        p.once('dialog',cancel);switch.click()
        assert watched and ('подтверждённый через интернет' if ru else 'интернет арқылы') in watched[0]
        assert ('не удалит скачанные оригиналы' if ru else 'жүктелген түпнұсқалар өшірілмейді') in watched[0]
        assert p.evaluate("!!sessionStorage.getItem('teacher-session')&&!localStorage.getItem('teacher-session')")
        # Use the actual logout action, while the fake verification is still
        # active. Putting the browser offline would close account access first.
        with p.expect_navigation(wait_until='domcontentloaded'):
            q('#tfPanel button').filter(has_text=re.compile('^Выйти$' if ru else '^Шығу$')).click()
        expect(q('#tfLogin')).to_be_visible()
        assert not p.evaluate("localStorage.getItem('teacher-session')||sessionStorage.getItem('teacher-session')")
        assert vault() and f.read_bytes()==DATA
        p.evaluate("location.hash='#offline-login'");form=q('#tfNearby form')
        form.locator('input[type=text]').fill(LOGIN);form.locator('input[type=password]').fill('pass-fixture-abc')
        form.locator('button[type=submit]').click();expect(q('#tfNearby .near-file')).to_be_visible()
        p.once('dialog',lambda d:d.accept())
        q('#tfNearby button').filter(has_text='Удалить с этого ПК' if ru else 'Компьютерден өшіру').click()
        expect(q('#tfNearby .near-file')).to_have_count(0);assert not vault()
    assert f.read_bytes()==DATA
    print('PASS U06',lang,width,'cold, no origin' if cold else 'warm, local origin',
          'guide/transfer, temp default+close, undo checkbox, actual download retained; no implicit locker write',flush=True)


def run(w,lang,width):
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp);profile=root/'profile'
        srv=ThreadingHTTPServer(('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])))
        th=Thread(target=srv.serve_forever,daemon=True);th.start();origin=f'http://127.0.0.1:{srv.server_port}'
        try:
            c=H['open_ctx'](w,profile,lang,width,False)
            try:verify(c,origin,lang,width,False,root)
            finally:c.close()
        finally:srv.shutdown();srv.server_close();th.join()
        with socket.socket() as s:assert s.connect_ex(('127.0.0.1',srv.server_port))!=0
        c=H['open_ctx'](w,profile,lang,width,True)
        try:verify(c,origin,lang,width,True,root)
        finally:c.close()


if __name__=='__main__':
    with sync_playwright() as w:
        languages=os.getenv('TEST_LANGS','ru,kk').split(',')
        for lang,width in [('ru',320),('kk',390),('ru',1280),('kk',1280)]:
            if lang in languages:run(w,lang,width)
