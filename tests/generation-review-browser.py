"""F07: real accepted editor vs untrusted synthetic candidates. Only local POST fixtures."""
import json,os,socket,tempfile
from pathlib import Path
from functools import partial
from runpy import run_path
from threading import Thread
from playwright.sync_api import expect,sync_playwright
H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')))
T=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
RU='## Задания\n1. Вычислите 1+2. (2 балла)\n2. Вычислите 2+3. (3 балла)\nИтого: 5 баллов.\n## Ответы учителю\n1. Три.\n2. Пять.'
KK='## Тапсырмалар\n1. 1+2 мәнін есептеңіз. (2 балл)\n2. 2+3 мәнін есептеңіз. (3 балл)\nБарлығы: 5 балл.\n## Мұғалімге\n1. Үш.\n2. Бес.'
class Fake(H['Quiet']):
    def do_POST(self):
        assert self.path=='/api/ai';req=json.loads(self.rfile.read(int(self.headers['Content-Length'])));assert not req.get('code')
        self.server.posts+=1;text=self.server.text;flag=self.server.cut
        body=json.dumps({'status':'incomplete' if flag else 'success','text':text,'pro':False,'left':5,'truncated':flag}).encode() if text is not None else b'{"status":'
        self.send_response(422 if flag else 200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
def run(w,lang,width):
    with tempfile.TemporaryDirectory() as pf:
        srv=H['Server'](('127.0.0.1',0),partial(Fake,directory=str(H['ROOT'])));srv.posts=0;srv.cut=False
        th=Thread(target=srv.serve_forever,daemon=True);th.start();o=f'http://127.0.0.1:{srv.server_port}';closed=False
        c=H['open_ctx'](w,pf,lang,width,False);p=c.pages[0];q=p.locator;ru=lang=='ru';valid=RU if ru else KK
        try:
            p.goto(o+'/ai/?task=test&lang='+lang);T['wait_for_cache'](p,['/ai/','/lesson/'])
            q('[name=subject]').fill('Informatics');q('#aiTopic').fill('F07');q('#aiLangSel').select_option(lang)
            q('#aiNotes').fill('Два задания, всего 5 баллов.' if ru else 'Екі тапсырма, барлығы 5 балл.');srv.text=valid
            q('#aiGo').click();expect(q('#aiRevise')).to_be_visible()
            snapshot=lambda:p.evaluate('JSON.stringify(ULLib.all())');before=snapshot();assert len(json.loads(before))==1
            key='## Ответы учителю' if ru else '## Мұғалімге'
            kinds=[('empty',''),('clipped',valid[:24]),('latin','## Tasks\n1. Count the objects and write the answer.'),('count',valid.replace(valid.splitlines()[2]+'\n','')),('sum',valid.replace(': 5',': 9')),('key',valid.split(key)[0]+key+'\n'),('opposite-language',KK if ru else RU),('broken-json',None),('provider-truncated',valid)]
            for name,srv.text in kinds:
                srv.cut=name=='provider-truncated';q('#aiReviseText').fill('F07 synthetic revision');q('#aiReviseGo').click()
                box=q('#aiReview');expect(box).to_be_visible();expect(box.locator('li').first).to_be_visible();expect(q('#aiGo')).to_be_enabled()
                expect(q('#aiOut')).to_contain_text('Вычислите' if ru else 'есептеңіз');expect(q('#aiReviseText')).to_have_value('F07 synthetic revision')
                assert snapshot()==before and not p.evaluate("document.querySelector('#p07Surface')||document.fullscreenElement")
                if name=='provider-truncated':
                    n=srv.posts;box.locator('button').click();expect(box).to_be_visible();assert srv.posts==n
            # An already accepted lesson editor is also preserved, without raw candidate Word/export.
            z=c.new_page();z.goto(o+'/lesson/?sample=bundle&lang='+lang+'#bundle',wait_until='domcontentloaded')
            zz=z.locator;expect(zz('#result-bundle .result')).to_be_visible();rec=zz('#result-bundle').get_attribute('data-id')
            parts=z.evaluate("async()=>{const{sample}=await import('/lesson/sample.js');return sample('bundle').parts}")
            pack=lambda d:'\n'.join('@@'+k+' '+v for k,v in d.items())
            for name,text in [('blocks','@@hook\n…'),('empty-key',pack({**parts,'key':''})),('quiz',pack({**parts,'quiz':parts['quiz'].splitlines()[0]})),('options',pack({**parts,'quiz':'\n'.join('Q'+str(i)+' | жұп | тақ' for i in range(4))})),('language',pack({**parts,'hook':'Explain how to add two fractions here.'}))]:
                srv.text=text;srv.cut=False;zz('#bundleAI').click();expect(zz('.f07-lesson-review li').first).to_be_visible()
                expect(zz('#bundleAI')).to_be_enabled();expect(zz('#result-bundle')).to_have_attribute('data-id',rec)
                expect(zz('#result-bundle #raw-bundle')).to_have_count(0);expect(zz('#result-bundle .result')).to_be_visible()
            srv.shutdown();srv.server_close();th.join();closed=True;c.set_offline(True)
            with socket.socket() as sock:assert sock.connect_ex(('127.0.0.1',srv.server_port))!=0
            n=srv.posts
            zz('.f07-lesson-review textarea').fill(pack(parts));zz('.f07-lesson-review button').click()
            expect(zz('.f07-lesson-review')).to_have_count(0);assert zz('#result-bundle').get_attribute('data-id')!=rec
            p.bring_to_front();box=q('#aiReview');box.locator('textarea').fill(valid+'\nF07 manual.')
            box.locator('button').click();expect(box).to_be_hidden();assert srv.posts==n
            saved=p.evaluate('ULLib.all()');assert len(saved)==2 and json.loads(before)[0] in saved
            assert 'F07 manual.' in saved[0]['text']
            print('PASS F07',lang,width,'9 AI + 5 bundle failures retained old editor/bytes; 2 manual repairs with physically stopped origin; no publication or repeat',flush=True)
        finally:
            c.close()
            if not closed:srv.shutdown();srv.server_close();th.join()
if __name__=='__main__':
    with sync_playwright() as w:
        for lang in ('ru','kk'):
            for width in map(int,os.environ.get('TEST_WIDTHS','390,1280').split(',')):run(w,lang,width)
