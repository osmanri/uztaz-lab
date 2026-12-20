"""A04 realistic temporary-session signout in a separate tab and storage refusal; synthetic offline origin."""
import json,os,socket,tempfile
from pathlib import Path
from functools import partial
from threading import Thread
from runpy import run_path
from playwright.sync_api import sync_playwright,expect
H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')));T=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
ID='a04-temporary-synthetic';CLASS='7Ә-сын';SUBJ='Оқу';TOPIC='Книга Ә Ғ Қ Ң Ө Ұ Ү Һ І';DRAFT='Fictional unsaved variant / басқа'
def run(w,l):
    with tempfile.TemporaryDirectory() as pf:
        srv=H['Server'](('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])));th=Thread(target=srv.serve_forever,daemon=True);th.start();o=f'http://127.0.0.1:{srv.server_port}'
        try:
            c=H['open_ctx'](w,pf,l,390,False);p=c.pages[0];p.goto(o+'/lesson/?lang='+l);T['wait_for_cache'](p,['/','/lesson/']);c.close()
        finally:srv.shutdown();srv.server_close();th.join()
        with socket.socket() as sk:assert sk.connect_ex(('127.0.0.1',srv.server_port))!=0
        c=H['open_ctx'](w,pf,l,390,True)
        try:
            a=c.pages[0];b=c.new_page();deny=[];c.on('request',lambda r:deny.append(r.url) if r.method=='POST' else None)
            for page in (a,b):
                page.goto(o+'/lesson/?lang='+l+'&case=seed')
                page.evaluate("id=>sessionStorage.setItem('teacher-session',JSON.stringify({user:{id}}))",ID)
            r=a.goto(o+'/lesson/?lang='+l+'&case=active#bundle');assert r.from_service_worker and r.headers.get('server-timing')=='ul-saved'
            b.goto(o+'/?lang='+l+'&case=logout#profile');q=a.locator;choice=q('#classChoices button')
            q('#addClass').click();q('#newGrade').fill(CLASS);q('#newSubject').fill(SUBJ);q('#newClass .primary').click();q('#topic').fill(TOPIC)
            a.evaluate("""()=>localStorage.setItem('ul_classes_v1_"unrelated-a04"',JSON.stringify([{grade:'8',subject:'Synthetic'}]))""")
            other=a.evaluate("""localStorage.getItem('ul_classes_v1_"unrelated-a04"')""")
            key='ul_classes_v1_'+json.dumps(ID);old=a.evaluate('k=>sessionStorage.getItem(k)',key);assert json.loads(old)[0]['topic']==TOPIC
            assert not a.evaluate("t=>JSON.stringify(localStorage).includes(t)",TOPIC)
            a.evaluate("""key=>{const orig=Storage.prototype.setItem;window.unblock=()=>{Storage.prototype.setItem=orig};Storage.prototype.setItem=function(k,v){if(this===sessionStorage&&[key,'ul_selectedClass'].includes(k))throw Error('temporary fixture full');return orig.call(this,k,v);};}""",key)
            q('#topic').fill(DRAFT);expect(q('#topic')).to_have_value(DRAFT);expect(q('#classStatus')).not_to_be_empty()
            assert a.evaluate('k=>sessionStorage.getItem(k)',key)==old
            a.evaluate('()=>{unblock()}');a.reload();expect(choice).to_have_count(1);choice.click();expect(q('#topic')).to_have_value(TOPIC)
            # Real profile action in a second tab, without a localStorage account and with a physically stopped server.
            b.locator('#pfFilesExit').click();a.wait_for_function("sessionStorage.getItem('teacher-session')===null")
            expect(choice).to_have_count(0,timeout=1800)
            for name in ['grade','subject','topic','parallel']:expect(q('#'+name)).to_have_value('')
            expect(q('#removeClass')).to_be_hidden();assert not a.evaluate("sessionStorage.getItem('ul_selectedClass')")
            assert a.evaluate("""localStorage.getItem('ul_classes_v1_"unrelated-a04"')""")==other
            assert TOPIC not in q('main').aria_snapshot() and not deny
            print('PASS A04',l,'temporary second-tab real signout with stopped origin; rejected write kept unsaved field and original saved record, recovered before signout; no login/API',flush=True)
        finally:c.close()
if __name__=='__main__':
    with sync_playwright() as w:
        for l in ('ru','kk'):run(w,l)
