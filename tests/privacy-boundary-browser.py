"""Local-only P08 contract through real UI. No real accounts/files/credentials or live services."""
import os
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from runpy import run_path
from shutil import which
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
Quiet = run_path(str(ROOT/'tests/timeline-and-map-browser.py'))['Quiet']
SAFE = 'Public teaching excerpt about fractions'
PRIVATE = 'fixture-private-content-only'
FILENAME = 'fixture-private-file.txt'

def scenario(browser, origin, lang, width):
    ctx = browser.new_context(viewport={'width':width,'height':840}, has_touch=width<700,
                              reduced_motion='reduce', service_workers='block')
    requests, uploads, unexpected, log_leaks = [], [], [], []
    p = ctx.new_page()
    p.set_default_timeout(8500)
    p.on('console', lambda m: log_leaks.append(True) if any(v in m.text for v in (PRIVATE,FILENAME,'fixture-not-a-credential')) else None)

    def handle(route):
        req=route.request
        u=urlsplit(req.url)
        if u.netloc==urlsplit(origin).netloc:
            if u.path=='/assets/js/files-config.js':
                return route.fulfill(content_type='application/javascript',body="export const endpoint='https://storage.invalid';export const anon='fixture-public';")
            if u.path in ('/api/ai','/api/feedback') and req.method=='POST':
                assert 'application/json' in req.headers.get('content-type','')
                body=req.post_data_json
                requests.append((u.path, body))
                return route.fulfill(json={'status':'success','text':'Public fixture question | A | B | C','left':4,'pro':False,'max':6})
            if req.method=='GET' and not u.path.startswith('/api/'):
                return route.continue_()
        elif u.hostname=='storage.invalid':
            headers={'access-control-allow-origin':origin,'access-control-allow-methods':'GET, POST, OPTIONS',
                     'access-control-allow-headers':req.headers.get('access-control-request-headers','authorization,apikey,content-type,x-client-info,cache-control,x-upsert'),
                     'access-control-allow-credentials':'true'}
            if req.method=='OPTIONS':
                return route.fulfill(status=204,headers=headers)
            if u.path.startswith('/storage/v1/object/list/teacher-files'):
                return route.fulfill(json=[],headers=headers)
            if u.path.startswith('/rest/v1/lesson_labels'):
                return route.fulfill(json=[],headers=headers)
            if u.path.startswith('/storage/v1/object/teacher-files/fixture-owner/') and req.method=='POST':
                uploads.append((req.post_data_buffer or b'',u.path))
                return route.fulfill(json={'Id':'fixture','Key':'fixture'},headers=headers)
        # All external destinations, including optional static fonts and measurement tags, are blocked.
        if req.method!='GET' or u.path.startswith('/api/'):
            unexpected.append((req.method,u.path.split('/')[1]))
        if any(value in req.url or value in (req.post_data or '') for value in (PRIVATE, FILENAME,'fixture-not-a-credential')):
            unexpected.append(('sensitive','unexpected-destination'))
        return route.abort()
    ctx.route('**/*',handle)
    def page(path):
        p.goto(origin+path.replace('@',lang),wait_until='domcontentloaded')
    def send(selector, endpoint):
        n=len(requests)
        with p.expect_response(lambda r: urlsplit(r.url).path==endpoint and r.request.method=='POST'):
            p.locator(selector).click()
        assert len(requests)==n+1
        return requests[-1][1]

    try:
        page('/ai/?lang=@')
        expect(p.locator('#aiPrivacy .pi-'+lang)).to_be_visible()
        p.evaluate("localStorage.setItem('fixture-unrelated','fixture-private-content-only')")
        p.locator('#aiForm [name=subject]').fill(PRIVATE)
        p.select_option('#aiTask','character')
        p.locator('#aiTopic').fill(SAFE)
        body=send('#aiGo','/api/ai')
        assert set(body)=={'task','topic','lang'} and body['topic']==SAFE and body['task']=='character'
        p.select_option('#aiTask','adapt')
        p.fill('#aiSource',PRIVATE)
        p.select_option('#aiTask','lesson')
        p.fill('#aiForm [name=subject]','Informatics')
        p.fill('#aiTopic',SAFE)
        body=send('#aiGo','/api/ai')
        assert set(body)=={'task','topic','subject','lang'} and body['task']=='lesson'
        page('/test/?lang=@')
        expect(p.locator('.lead .pi-'+lang)).to_be_visible()
        n=len(requests)
        p.locator('[data-f=f1-first]').fill('Catalog')
        assert len(requests)==n
        body=send('#pSend','/api/feedback')
        assert set(body)=={'about','first','tasks'} and set(body['about'])=={'version'} and body['tasks']==[]
        assert len(body['first'])==1 and set(body['first'][0])=={'n','title','click'} and body['first'][0]['click']=='Catalog'
        page('/lesson/?lang=@#game')
        n=len(requests)
        p.locator('#file').set_input_files({'name':FILENAME,'mimeType':'text/plain','buffer':(PRIVATE+'\n'+SAFE).encode()})
        expect(p.locator('#source')).to_have_value(PRIVATE+'\n'+SAFE)
        assert len(requests)==n and not uploads
        p.locator('#source').fill(SAFE)
        body=send('#docAI','/api/ai')
        assert body['source']==SAFE and body['task']=='docgame' and set(body)<=set('task source subject grade topic lang code'.split())
        page('/sor-analysis/?lang=@')
        n=len(requests)
        p.fill('#anSubj','Informatics')
        for i,score in enumerate(['11','16','19']):
            row=p.locator('#anSheet tbody tr').nth(i)
            row.locator('input').first.fill(PRIVATE+'-'+str(i))
            row.locator('.sg-score').first.fill(score)
        p.click('#anGo')
        p.locator('#anAnalysisDetails > summary').click()
        expect(p.locator('#anAi')).to_be_visible()
        assert len(requests)==n
        body=send('#anAi','/api/ai')
        assert body['task']=='soch' and body['subject']=='Informatics' and body['notes'] and set(body)<=set('task subject grade topic notes lang code'.split())
        assert all(PRIVATE not in str(x) and FILENAME not in str(x) and 'fixture-not-a-credential' not in str(x) for _,x in requests)

        page('/my/?lang=@')
        p.evaluate("""sessionStorage.setItem('teacher-session',JSON.stringify({user:{id:'fixture-owner',email:'fixture@users.ustaz.invalid'},access_token:'fixture-not-a-credential',expires_at:Date.now()/1000+3600}))""")
        p.reload(wait_until='domcontentloaded')
        # Initial sync disables the real upload control. Bypassing it by writing
        # to the hidden input can race the busy guard and never schedule an upload.
        upload=p.locator('#tfActions button.tf-main')
        expect(upload).to_be_visible()
        expect(upload).to_be_enabled()
        n=len(requests)
        with p.expect_response(lambda r:r.url.startswith('https://storage.invalid/storage/v1/object/teacher-files/') and r.request.method=='POST'):
            with p.expect_file_chooser() as opened:
                upload.click()
            opened.value.set_files({'name':FILENAME,'mimeType':'text/plain','buffer':PRIVATE.encode()})
        assert len(uploads)==1 and PRIVATE.encode() in uploads[0][0] and len(requests)==n
        assert not log_leaks and not unexpected
        print(f'PASS {lang} {width}: AI visible-only, pilot first-only, document reviewed text, class aggregate, explicit storage upload; intercepted locally')
    finally:
        ctx.close()

def main():
    chrome=os.environ.get('CHROME') or which('chromium')
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as w:
            b=w.chromium.launch(executable_path=chrome,args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
            try:
                for lang in ('ru','kk'):
                    for width in (390,1280):
                        scenario(b, f'http://127.0.0.1:{server.server_port}',lang,width)
            finally:b.close()
    finally:
        server.shutdown()
        server.server_close()
if __name__=='__main__':
    main()
