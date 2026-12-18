"""F16: synthetic constructor -> isolated guest -> two rounds. No shared/remote account or outbound post."""
import base64,json,os,socket,tempfile
from pathlib import Path
from functools import partial
from runpy import run_path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')))
T=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
def pack(obj):return base64.urlsafe_b64encode(json.dumps(obj,ensure_ascii=False).encode()).decode().rstrip('=')
def exercise(c,o,lang,link,cold):
    p=c.pages[0];q=p.locator;errors=[];posts=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda req:posts.append(req.url) if req.method=='POST' else None)
    res=p.goto(o+'/play/?lang='+lang+'&f16='+str(cold)+link[link.index('#'):],wait_until='domcontentloaded')
    if cold:assert res.from_service_worker and res.headers.get('server-timing')=='ul-saved'
    else:T['wait_for_cache'](p,['/play/','/constructor/'])
    expect(q('.pl-disclosure')).to_contain_text('Ключ' if lang=='ru' else 'Кілт')
    expect(q('#plName')).to_be_empty();assert not p.evaluate("localStorage.getItem('teacher-session')||sessionStorage.getItem('teacher-session')")
    q('#plStart').press('Enter');expect(q('.pl-q')).to_have_text('Әғқ: ½ + ½ = ?');q('[data-k="1"]').press('Enter');q('#plNext').press('Enter')
    expect(q('#plCard h2')).to_contain_text('1');q('#plAgain').press('Enter');q('[data-k="0"]').press('Enter');q('#plNext').press('Enter')
    assert q('#plCard h2').inner_text().strip().startswith('0')
    # Historical link full URL (no trailing slash); two visibly equal legacy options both score right.
    old={'t':'Старая / ескі','q':[{'q':'Пример','o':['3','3','4'],'c':0}],'p':0}
    # A direct legacy navigation and replacement of only the current tab's fragment must both be read.
    p.goto(o+'/play?lang='+lang+'&legacy=1#d='+pack(old));expect(q('#plStart')).to_be_visible();q('#plStart').click();q('[data-k="1"]').click();q('#plNext').click();assert q('#plCard h2').inner_text().strip().startswith('1')
    for i,payload in enumerate(['invalid',pack({'t':'short','q':[{'q':'A?','o':None,'c':0}]}),'a'*160100]):
        p.evaluate("part=>{location.hash='d='+part}",payload)
        expect(q('#plCard h1')).to_have_text('Викторина не найдена' if lang=='ru' else 'Викторина табылмады')
        expect(q('#plCard a')).to_have_attribute('href','/constructor/');expect(q('#plStart')).to_have_count(0)
    assert not posts and not errors,(posts,errors)
    print('PASS F16',lang,'physically closed guest' if cold else 'warm guest','actual constructor link, no account, exact score+repeat+historical duplicate, short/invalid/overlength refused, no POST',flush=True)
def run(w,lang,width):
    with tempfile.TemporaryDirectory() as cf,tempfile.TemporaryDirectory() as gf:
        srv=H['Server'](('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])));th=Thread(target=srv.serve_forever,daemon=True);th.start();o=f'http://127.0.0.1:{srv.server_port}'
        try:
            teacher=H['open_ctx'](w,cf,lang,width,False)
            try:
                p=teacher.pages[0];p.goto(o+'/constructor/?lang='+lang);q=p.locator;expect(q('#qzDisclosure')).to_contain_text('личные данные' if lang=='ru' else 'жеке деректерді')
                q('#qzTitle').fill('Синтетика Әғқ');q('.qz-qt').fill('Әғқ: ½ + ½ = ?');q('.qz-ot').nth(0).fill('0');q('.qz-ot').nth(1).fill('1');q('input[type=radio]').nth(1).check();q('#qzMake').press('Enter')
                expect(q('#qzResult')).to_be_visible();link=q('#qzLink').input_value();assert link.startswith(o+'/play#d=')
                encoded=link.split('#d=')[1];data=json.loads(base64.urlsafe_b64decode(encoded+'='*(-len(encoded)%4)));assert data=={'t':'Синтетика Әғқ','q':[{'q':'Әғқ: ½ + ½ = ?','o':['0','1'],'c':1}],'p':0}
                # Valid-length author inputs with many non-ASCII bytes can exceed the *new* link cap using a mocked local code check.
                p.evaluate("()=>{window.fetch=(u,opt)=>{if(String(u)!=='/api/verify')throw Error('unapproved fixture URL');return Promise.resolve(Response.json({valid:true}));};}")
                q('#qzCode').fill('F16-SYNTHETIC');q('#qzCode').press('Tab');expect(q('#qzCount')).to_contain_text('30')
                for i in range(7):q('#qzAdd').click()
                for row in q('.qz-q').all():
                    row.locator('.qz-qt').fill('数'*200)
                    for j in range(4):row.locator('.qz-ot').nth(j).fill(str(j)+'数'*119)
                q('#qzMake').click();expect(q('#qzErr')).to_be_visible();expect(q('#qzResult')).to_be_hidden();assert q('.qz-q').count()==8 and len(q('.qz-qt').nth(3).input_value())==200
            finally:teacher.close()
            c=H['open_ctx'](w,gf,lang,width,False)
            try:exercise(c,o,lang,link,False)
            finally:c.close()
        finally:srv.shutdown();srv.server_close();th.join()
        with socket.socket() as s:assert s.connect_ex(('127.0.0.1',srv.server_port))!=0
        c=H['open_ctx'](w,gf,lang,width,True)
        try:exercise(c,o,lang,link,True)
        finally:c.close()
if __name__=='__main__':
    with sync_playwright() as w:
        for l in ('ru','kk'):
            for width in map(int,os.getenv('TEST_WIDTHS','390,1280').split(',')):run(w,l,width)
