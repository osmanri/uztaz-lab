"""Standalone T42 exact selection: real key/focus/language and rendering change. No private files."""
import os,socket,sys,tempfile,json
from pathlib import Path
from functools import partial
from threading import Thread
from runpy import run_path
from playwright.sync_api import expect,sync_playwright
ROOT=Path(os.environ.get('ROOT',Path(__file__).resolve().parents[1]))
H=run_path(str(ROOT/'tests/file-cold-start-browser.py'));T=run_path(str(ROOT/'tests/timeline-and-map-browser.py'))
TEXT='abcӘғқdef 12\nКітап ½ кг, 3/4 л.'
CAPTURE="""(()=>{
const ed=()=>document.getElementById('readerBodyText');window.obs=[];
const position=(r,which)=>{const rr=r.cloneRange();rr.selectNodeContents(ed());rr.setEnd(r[which+'Container'],r[which+'Offset']);return rr.toString().length};
window.sel=()=>{const s=getSelection(),e=ed(),r=s.rangeCount?s.getRangeAt(0):null;return {focus:document.activeElement?.id,anchor:s.anchorNode===e?'editor':s.anchorNode?.nodeName||null,actual:r&&e&&e.contains(r.startContainer)&&e.contains(r.endContainer)?[position(r,'start'),position(r,'end'),r.toString().slice(0,12)]:null}};
for(const ev of ['focusout','click','selectionchange'])document.addEventListener(ev,event=>{ if(ed())obs.push([ev,event.target.id||event.target.className,...[sel()]]);},true);
})()"""
def go(c,o,lang,width,cold):
    c.add_init_script(CAPTURE);p=c.pages[0];q=p.locator
    r=p.goto(o+'/app/adaptive-reader.html?lang='+lang+'&mode='+('cold' if cold else 'warm'),wait_until='domcontentloaded')
    if cold:assert r.from_service_worker and r.headers.get('server-timing')=='ul-saved'
    else:T['wait_for_cache'](p,['/app/adaptive-reader.html'])
    ed=q('#readerBodyText');resume=q('#btnResume');b=q('#btnToggleBionic');other='kz' if lang=='ru' else 'ru'
    expect(ed).to_be_editable();q('#btnResetSettings').press('Enter');expect(b).to_have_attribute('aria-pressed','false');c.grant_permissions(['clipboard-write','clipboard-read'],origin=o);ed.focus();ed.press('Control+a');p.evaluate('s=>navigator.clipboard.writeText(s)',TEXT);ed.press('Control+v');assert ed.text_content()==TEXT;ed.press('Control+Home')
    for _ in range(3):ed.press('ArrowRight')
    for _ in range(3):ed.press('Shift+ArrowRight')
    expect(ed).to_be_focused();before=p.evaluate('sel()');assert before['actual']==[3,6,'Әғқ'],before
    settle=lambda:p.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))))')
    b.press('Enter');expect(b).to_have_attribute('aria-pressed','true');expect(ed.locator('b').first).to_be_visible()
    settle();after_b=p.evaluate('sel()');q('.lang-btn[data-lang='+other+']').click()
    expect(q('html')).to_have_attribute('lang','kk' if lang=='ru' else 'ru');settle();after_lang=p.evaluate('sel()')
    resume.press('Enter');expect(ed).to_be_focused();settle();end=p.evaluate('sel()')
    print(lang,width,'cold' if cold else 'warm','before',before,'after render',after_b,'after lang',after_lang,'after resume',end,flush=True)
    if end['actual']!=[3,6,'Әғқ']:
        print('TRACE',json.dumps(p.evaluate('obs.slice(-20)'),ensure_ascii=False),flush=True)
    # A teacher can then deliberately move the caret. A fix must not freeze the old range.
    ed.press('Control+Home');ed.press('ArrowRight');ed.press('ArrowRight')
    expect(ed).to_be_focused();settle();assert p.evaluate('sel().actual')==[2,2,'']
    resume.press('Enter');expect(ed).to_be_focused();settle();assert p.evaluate('sel().actual')==[2,2,'']
    assert ed.text_content()==TEXT
    return end['actual']==[3,6,'Әғқ']
def run(w,lang,width):
    results=[]
    with tempfile.TemporaryDirectory() as pf:
        s=H['Server'](('127.0.0.1',0),partial(H['Quiet'],directory=str(ROOT)));th=Thread(target=s.serve_forever,daemon=True);th.start();o=f'http://127.0.0.1:{s.server_port}'
        try:
            c=H['open_ctx'](w,pf,lang,width,False)
            try:results.append(go(c,o,lang,width,False))
            finally:c.close()
        finally:s.shutdown();s.server_close();th.join()
        with socket.socket() as sk:assert sk.connect_ex(('127.0.0.1',s.server_port))!=0
        c=H['open_ctx'](w,pf,lang,width,True)
        try:results.append(go(c,o,lang,width,True))
        finally:c.close()
    return results
if __name__=='__main__':
    z=[]
    with sync_playwright() as w:
        for l in ('ru','kk'):
            for wd in map(int,os.getenv('TEST_WIDTHS','390,1280').split(',')):z.extend(run(w,l,wd))
    print('Exact bookmark',sum(z),'/',len(z));sys.exit(0 if all(z) else 1)
