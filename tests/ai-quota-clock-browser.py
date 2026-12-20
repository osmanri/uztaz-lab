"""UI estimate cannot stop a request after the server's own quota window.
This uses an isolated browser and synthetic responses; no remote AI is invoked.
"""
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*_): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
draft='Три примера условий для школьного алгоритма.'
expected='Синтетический результат после окончания окна.'
now=datetime(2026,12,21,8,55,tzinfo=timezone.utc)
try:
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-background-networking','--no-proxy-server'])
        for lang,width in [('ru',1280),('kk',390)]:
            requests=[]
            state={'closed':True}
            ctx=b.new_context(viewport={'width':width,'height':870},service_workers='block')
            def intercept(r):
                path=r.request.url.removeprefix(origin)
                if path=='/api/ai':
                    requests.append(r.request.post_data_json)
                    if state['closed']:
                        r.fulfill(status=429,json={'status':'limit','left':0,'pro':False})
                    else:
                        r.fulfill(status=200,json={'status':'success','left':5,'pro':False,'text':expected})
                elif r.request.url.startswith(origin+'/') and not path.startswith('/api/'):
                    r.continue_()
                else:
                    r.abort()
            ctx.route('**/*',intercept)
            page=ctx.new_page()
            page.set_default_timeout(12000)
            page.clock.install(time=now)
            url=origin+'/ai/?lang='+lang
            page.goto(url,wait_until='load')
            page.evaluate("""async()=>{await ULPrivate.ready; ULPrivate.local.setItem('ai_used', JSON.stringify({day:'2026-12-21',n:6}));}""")
            page.reload(wait_until='load')
            q=page.locator
            expect(q('#aiLimit')).to_contain_text('сервер')
            q('#aiTask').select_option('adapt')
            q('#aiSource').fill(draft)
            q('[name=subject]').fill('Informatics')
            q('#aiGo').click()
            expect(q('#aiDiagnosis')).to_contain_text('исчерпан' if lang=='ru' else 'шекке жеттіңіз')
            expect(q('#aiSource')).to_have_value(draft)
            expect(q('#aiGo')).to_be_disabled()
            assert len(requests)==1
            q('#aiForm').evaluate('f=>f.requestSubmit()')
            assert len(requests)==1
            page.clock.fast_forward(6*60*1000)
            state['closed']=False
            expect(q('#aiGo')).to_be_enabled()
            q('#aiGo').click()
            expect(q('#aiOut')).to_contain_text(expected)
            expect(q('#aiSource')).to_have_value(draft)
            assert len(requests)==2 and requests[0]==requests[1]
            assert page.evaluate("new Date().toISOString().slice(0,10)")=='2026-12-21'
            print('PASS',lang,width,'old zero, 429 draft retained, no repeat, same-day success',flush=True)
            ctx.close()
        b.close()
finally:
    server.shutdown()
