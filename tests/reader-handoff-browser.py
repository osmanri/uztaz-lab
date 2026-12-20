"""F09: no-opener ephemeral pupil view, independent tab, real print and keyboard, synthetic only."""
import json,os,re,socket,tempfile
from pathlib import Path
from runpy import run_path
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright,expect,Error
import fitz
H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')))
T=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
SRC='Температура: −7,5 °C; добавьте 3/4 л.\nМасса: ½ кг; длина 0,25 м.\nӘә Ғғ Ққ Ңң Өө Ұұ Үү Һһ Іі.'
STEPS=['Шаг · ½ кг','F09-UNPICKED-STEP','Қадам · −7,5 °C']
PRIVATE='F09-TEACHER-NOTES';TITLE='F09-PRIVATE-GOAL';UNREAD='OTHER-READER-DRAFT'
INSTRUMENT="""(()=>{const send=BroadcastChannel.prototype.postMessage;window.f09Packets=[];
BroadcastChannel.prototype.postMessage=function(msg){if(this.name.startsWith('ul-read-once:')&&msg&&typeof msg==='object')f09Packets.push(structuredClone(msg));return send.call(this,msg);};})()"""
def go(c,o,lang,width,cold):
    c.add_init_script(INSTRUMENT);p=c.pages[0];p.set_default_timeout(9000);q=p.locator
    path='/app/adapted-task-builder.html?lang='+lang+'&mode='+('cold' if cold else 'warm')
    r=p.goto(o+path,wait_until='domcontentloaded')
    if cold:assert r.from_service_worker and r.headers.get('server-timing')=='ul-saved'
    else:T['wait_for_cache'](p,['/app/adapted-task-builder.html','/app/adaptive-reader.html'])
    separate=c.new_page();separate.goto(o+'/app/adaptive-reader.html?lang='+lang);original=separate.locator('#readerBodyText')
    original.fill(UNREAD);original.press('Tab')
    separate.locator('#btnResetSettings').click()
    settings=separate.evaluate("localStorage.getItem('ustazlab_adaptive_reader_settings')")
    p.bring_to_front();q('#inputOriginalTask').fill(SRC);q('#inputObjective').fill(TITLE);q('#inputTeacherNotes').fill(PRIVATE)
    q('#btnGenerateAdapted').click();q('#wsAdaptedText').fill(SRC)
    st=q('.step-title-input');assert st.count()>=3
    for i,x in enumerate(STEPS):st.nth(i).fill(x)
    launch=q('#openTaskReader');expect(launch).to_be_disabled();q('#teacherReviewConfirm').check()
    picks=q('#readerPickSteps input');picks.nth(0).check();picks.nth(2).check()
    # Edits invalidate approval and selection; user must deliberately recheck.
    st.nth(0).fill(STEPS[0]+'!');expect(launch).to_be_disabled();st.nth(0).fill(STEPS[0])
    q('#teacherReviewConfirm').check();expect(picks.nth(0)).not_to_be_checked();picks.nth(0).check();picks.nth(2).check()
    p.evaluate("sessionStorage.setItem('f09-builder-private', 'private-session-sentinel')")
    with c.expect_page() as pop:launch.press('Enter')
    read=pop.value;read.set_default_timeout(9000);rr=read.locator;body=rr('#readerBodyText')
    expect(rr('#taskReturn')).to_be_enabled();expect(body).to_have_text(SRC,use_inner_text=False)
    assert read.evaluate("window.opener===null && location.hash==='' && !sessionStorage.getItem('f09-builder-private')")
    packet=p.evaluate('f09Packets');assert packet==[{'condition':SRC,'steps':[STEPS[0],STEPS[2]]}],packet
    assert all(secret not in read.url and secret not in read.locator('body').text_content() for secret in [PRIVATE,TITLE,STEPS[1],UNREAD])
    rr('#taskNext').press('Enter');assert body.text_content()==STEPS[0]
    rr('#taskNext').press('Enter');assert body.text_content()==STEPS[2];expect(rr('#taskNext')).to_be_disabled()
    rr('#taskPrev').press('Enter');assert body.text_content()==STEPS[0]
    rr('#taskCondition').press('Enter');assert body.text_content()==SRC
    rr('#taskAll').press('Enter');assert body.text_content()==SRC+'\n\n'+STEPS[0]+'\n\n'+STEPS[2]
    for _ in range(7):rr('#btnSizeInc').press('Enter')
    rr('#selectLineHeight').select_option('2.2')
    assert read.evaluate("Math.round(parseFloat(getComputedStyle(readerBodyText).fontSize))")==36
    assert read.evaluate("JSON.stringify(Object.values(localStorage).concat(Object.values(sessionStorage)))").find(SRC)==-1
    assert read.evaluate("localStorage.getItem('ustazlab_adaptive_reader_settings')")==settings
    assert not read.evaluate("sessionStorage.getItem('ustazlab_reader_tab_draft_v1')")
    read.evaluate("()=>{window.__print=0;window.print=()=>{window.__print++;window.dispatchEvent(new Event('beforeprint'))}}")
    rr('#btnPrintText').press('Enter');assert read.evaluate('window.__print')==1
    with fitz.open(stream=read.pdf(format='A4',print_background=True),filetype='pdf') as doc:
        combined=''.join(pg.get_text() for pg in doc);clean=lambda x:re.sub(r'\s+','',x)
        assert all(clean(v) in clean(combined) for v in [SRC,STEPS[0],STEPS[2]])
        assert all(v not in combined for v in [TITLE,PRIVATE,STEPS[1],UNREAD])
        sizes=[span['size'] for pg in doc for block in pg.get_text('dict')['blocks'] for line in block.get('lines',[]) for span in line['spans'] if 'Температура' in span['text']]
        assert max(sizes)>=26.5,sizes
    with read.expect_event('close'):
        try:rr('#taskReturn').press('Enter')
        except Error:
            if not read.is_closed():raise
    p.bring_to_front();expect(launch).to_be_focused();expect(q('#wsAdaptedText')).to_have_value(SRC)
    expect(q('#inputTeacherNotes')).to_have_value(PRIVATE);expect(q('#inputObjective')).to_have_value(TITLE)
    expect(q('#teacherReviewConfirm')).to_be_checked();expect(picks.nth(2)).to_be_checked()
    assert original.text_content()==UNREAD;separate.close()
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    p.clock.install();p.evaluate("()=>{window.open=()=>null}")
    count=len(p.evaluate('f09Packets'));launch.press('Enter');p.clock.fast_forward(16000)
    expect(q('#readerLaunchStatus')).to_contain_text('не открылась' if lang=='ru' else 'ашылмады')
    assert len(p.evaluate('f09Packets'))==count;expect(q('#wsAdaptedText')).to_have_value(SRC)
    print('PASS F09',lang,width,'physically closed origin' if cold else 'warm','true noopener, exactly 2 approved fields/2 chosen steps, isolated storage, keyboard source/steps/all, actual 27pt PDF + focus return',flush=True)

def run(w,lang,width):
    with tempfile.TemporaryDirectory() as profile:
        s=H['Server'](('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])));th=Thread(target=s.serve_forever,daemon=True);th.start();o=f'http://127.0.0.1:{s.server_port}'
        try:
            c=H['open_ctx'](w,profile,lang,width,False)
            try:go(c,o,lang,width,False)
            finally:c.close()
        finally:s.shutdown();s.server_close();th.join()
        with socket.socket() as sk:assert sk.connect_ex(('127.0.0.1',s.server_port))!=0
        c=H['open_ctx'](w,profile,lang,width,True)
        try:go(c,o,lang,width,True)
        finally:c.close()
if __name__=='__main__':
    with sync_playwright() as w:
        for lang in ('ru','kk'):
            for width in map(int,os.environ.get('TEST_WIDTHS','390,1280').split(',')):run(w,lang,width)
