"""D07. Visible bilingual file rows in a real warm tab and reopened offline profile.
Only synthetic metadata and bytes on an ephemeral loopback origin; no provider or real account.
"""
import hashlib,os,re,socket,tempfile
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from runpy import run_path
from threading import Thread
from playwright.sync_api import sync_playwright,expect

H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')))
LONG='Өте ұзын атау · Длинное название · '+'ЖұмысПарағы'*12+'.pdf'
NAMES=['Сабақ.pptx','Образец.txt','Жоспар.docx',LONG,'Образец.txt','Без плана.pdf','Завтра.xlsx']
UID='d07-local-fixture'


def seed(p,reverse):
    p.evaluate("""async({uid,names,sha,reverse})=>{
      const {filePath,stored}=await import('/assets/js/files-store.js?v=1');
      const rows=names.map((name,i)=>({id:'d07-'+i,path:filePath(uid,name),name,date:1710000000000+i,size:8}));
      const index=rows.map((r,i)=>i<2||i===4?{...r,sha256:sha}:r);
      // Vary source order so today's urgency, not IDB/index position, must win.
      const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
      localStorage.setItem('lessons:'+uid,JSON.stringify({index:reverse?index.reverse():index,
        [rows[3].path]:{planned:day(0)},[rows[6].path]:{planned:day(1)}}));
      for(const i of [0,1,2,4])await stored('readwrite',s=>s.put({...rows[i],blob:new Blob([i?'copypass':'copyfail'])}));
      localStorage.setItem('teacher-session',JSON.stringify({user:{id:uid}}));
    }""",{'uid':UID,'names':NAMES,'sha':hashlib.sha256(b'copypass').hexdigest(),'reverse':reverse})


def check(p,lang,width,offline):
    q=p.locator;ru=lang=='ru';main=q('#tfList .tf-item')
    expect(main).to_have_count(7)
    assert p.evaluate('navigator.onLine')!=offline
    assert p.evaluate("document.documentElement.lang.split('-')[0]")==lang
    expect(main.first.locator('.tf-filename')).to_have_text(LONG)
    stored="""async(uid)=>{const {stored}=await import('/assets/js/files-store.js?v=1');
      const rows=await stored('readonly',s=>s.getAll());return [JSON.parse(localStorage.getItem('lessons:'+uid)).index,
        await Promise.all(rows.map(async r=>[r.path,r.id,r.sha256||null,await r.blob.text()]))]}"""
    before=p.evaluate(stored,UID)
    check=q('.lf-row .fa-check-circle >> ..')
    check.tap() if width<700 else check.press('Enter')
    rows=q('.lf-checklist li');expect(rows).to_have_count(7)
    states=['missing','corrupt','verified','legacy']
    for group in (main,rows):
        ordered=group.evaluate_all('(rs)=>rs.map(r=>r.dataset.copyState)')
        assert ordered[:4]==['missing','missing','missing','corrupt'] and set(ordered[4:])==set(states[2:]),ordered
        assert [row.locator('b').first.inner_text() for row in group.all()[:3]]==[LONG,NAMES[6],NAMES[5]]
        bad=group.filter(has=q('.lf-short-copy',has_text='повреждена' if ru else 'бүлінген'))
        expect(bad).to_have_count(1);expect(bad.locator('.lf-format-hint')).to_contain_text('слайды' if ru else 'слайдтар')
        details=bad.locator('details');expect(details).not_to_have_attribute('open','')
        expect(details.locator('.lf-copy-state')).not_to_be_visible()
        summary=details.locator('summary');summary.focus();summary.press('Enter')
        expect(details.locator('.lf-copy-state')).to_be_visible();expect(details).to_contain_text('SHA-256')
        summary.press('Enter');expect(details.locator('.lf-copy-state')).not_to_be_visible()
        same=group.filter(has=q('b',has_text='Образец.txt'));expect(same).to_have_count(2)
        ords=[r.locator('.lf-file-facts').inner_text().split()[-1] for r in same.all()]
        assert sorted(ords)==['1/2','2/2'],ords
        missing=group.first
        expect(missing.locator('.lf-short-copy')).to_contain_text('Нет локальной' if ru else 'Жергілікті көшірме жоқ')
        expect(missing.locator('.lf-file-facts')).to_have_text('PDF · 8 Б')
        title=missing.locator('.tf-filename, .lf-file-summary > b').first
        assert title.inner_text()==LONG
        assert title.evaluate("""e=>{const r=document.createRange();r.selectNodeContents(e);const a=r.getBoundingClientRect();
          const s=getComputedStyle(e);return a.left>=-1&&a.right<=innerWidth+1&&s.textOverflow!=='ellipsis'&&s.webkitLineClamp==='none'}""")
        next=missing.locator('.lf-next');expect(next).to_be_visible()
        expect(next).to_have_text(('Принять с телефона' if ru else 'Телефоннан қабылдау') if offline else
                                 ('Обновить файлы' if ru else 'Файлдарды жаңарту'))
        if offline:expect(next).to_have_attribute('href','#receive')
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    assert p.evaluate(stored,UID)==before
    if offline:
        rows.first.locator('.lf-next').click();expect(p).to_have_url(re.compile('#receive$'))
    print('PASS D07',lang,width,'cold, physically closed' if offline else 'warm, live loopback',
          '4 states; today/tomorrow before unscheduled missing; full wrapped filename, size/format, keyboard details, next action; unchanged bytes/index',flush=True)


def run(w,lang,width):
    with tempfile.TemporaryDirectory() as profile:
        srv=ThreadingHTTPServer(('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])))
        thread=Thread(target=srv.serve_forever,daemon=True);thread.start();origin=f'http://127.0.0.1:{srv.server_port}'
        try:
            c=H['open_ctx'](w,profile,lang,width,False)
            try:
                p=c.pages[0];p.set_default_timeout(10000)
                p.goto(origin+'/my/?lang='+lang+'#files',wait_until='domcontentloaded');H['wait_prepared'](p);seed(p,width==320)
                r=p.reload(wait_until='domcontentloaded');assert r.from_service_worker and not r.headers.get('server-timing')
                check(p,lang,width,False)
            finally:c.close()
        finally:srv.shutdown();srv.server_close();thread.join()
        with socket.socket() as probe:assert probe.connect_ex(('127.0.0.1',srv.server_port))!=0
        c=H['open_ctx'](w,profile,lang,width,True)
        try:
            p=c.pages[0];p.set_default_timeout(10000)
            r=p.goto(origin+'/my/?lang='+lang+'&d07=cold#files',wait_until='domcontentloaded')
            assert r.from_service_worker and r.headers.get('server-timing')=='ul-saved'
            check(p,lang,width,True)
        finally:c.close()


if __name__=='__main__':
    with sync_playwright() as w:
        for lang in ('ru','kk'):
            for width in map(int,os.environ.get('TEST_WIDTHS','320,390,1280').split(',')):run(w,lang,width)
