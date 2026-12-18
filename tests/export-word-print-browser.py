"""D10 real local DOCX/PDF vs browser print. Synthetic lesson and ready demo; files never leave loopback."""
import json,os,io,re,tempfile,socket,zipfile
from pathlib import Path
from functools import partial
from threading import Thread
from runpy import run_path
from playwright.sync_api import sync_playwright,expect
H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')));I=run_path(str(Path(__file__).with_name('export-format-inventory.py')));T=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
def go(c,o,l,cold):
    p=c.pages[0];q=p.locator;downloads=[];prints=[];p.on('download',lambda d:downloads.append(d));p.expose_function('__d10Print',lambda:prints.append(True));p.add_init_script(I['HOOK'])
    def visit(path,extra=''):
        r=p.goto(o+path+'?lang='+l+'&phase='+('cold' if cold else 'warm')+extra,wait_until='domcontentloaded')
        if cold:assert r.from_service_worker and r.headers.get('server-timing')=='ul-saved'
        else:T['wait_for_cache'](p,[path])
    def file(button,extension,preview=False):
        with p.expect_download(timeout=15000) as dl:
            button.press('Enter')
            if preview and q('dialog.ui-sheet[open]').is_visible():
                q('dialog.ui-sheet[open] .ui-row').last.press('Enter')
        d=dl.value;mime=p.evaluate('u=>window.__mime.get(u)',d.url);parsed=I['check_file'](d,mime)
        assert parsed['parsed'] and parsed['ext']==extension,parsed
        assert mime==('application/pdf' if extension=='.pdf' else 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),parsed
        return Path(d.path()).read_bytes()
    kk=l=='kk';missingFailures=[];errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    def unavailable(word,output):
        before=output.inner_html();since=len(errors)
        p.evaluate('''()=>{window.d10Word=window.ULDocx;window.ULDocx=undefined;window.d10Notes=[];window.d10Toast=window.ULToast;window.ULToast=s=>{window.d10Notes.push(s);window.d10Toast(s);};}''')
        try:
            for button,label in [(word,'Word'),(word.locator('xpath=following-sibling::*[@data-ui="download-pdf"][1]'),'PDF')]:
                n=len(downloads);p.evaluate('window.d10Notes.length=0');button.press('Enter');p.wait_for_timeout(90)
                notes=p.evaluate('window.d10Notes');ok=(len(notes)==1 and label in notes[0] and ('басып шығару' if kk else 'печать') in notes[0].lower() and n==len(downloads) and before==output.inner_html() and len(errors)==since)
                if not ok:missingFailures.append((word.get_attribute('id'),label,errors[since:],notes));since=len(errors)
        finally:p.evaluate('()=>{window.ULToast=window.d10Toast;window.ULDocx=window.d10Word;}')

    visit('/lesson/','&sample=bundle#bundle');w=q('#word-bundle');expect(w).to_be_visible();old=q('#result-bundle .content').all_inner_texts()
    file(w,'.docx');p.evaluate("()=>{window.d10SavedDoc=window.ULDocx;window.ULDocx=undefined;}")
    before=len(downloads);w.press('Enter');p.wait_for_timeout(180)
    if len(downloads)>before:
        d=downloads[-1];print('RED fallback:',d.suggested_filename,'prefix',Path(d.path()).read_bytes()[:18],flush=True)
    assert len(downloads)==before,'HTML or other content downloaded under a Word name when the generator was missing'
    expect(q('body')).to_contain_text('Word файлы жасалмады' if kk else 'Файл Word не создан');assert q('#result-bundle .content').all_inner_texts()==old
    p.evaluate("()=>{window.ULDocx=window.d10SavedDoc;}");file(w,'.docx')
    visit('/sor-analysis/','&demo=1');report=q('#anWord');expect(report).to_be_visible();file(report,'.docx')
    pdf=report.locator('xpath=following-sibling::*[@data-ui="download-pdf"][1]');file(pdf,'.pdf');unavailable(report,q('#anNums'))
    # Exercise two distinct exports in the SOR builder plus the consolidated synthetic school report.
    source='\n'.join(f'{group}\tMath-Fake\t\t{v}' for group,v in [('7A','19'),('7B','6')] for _ in range(5))
    f=q('#scSheet tbody tr').first.locator('input').first
    f.evaluate("""(el,text)=>{const d=new DataTransfer();d.setData('text/plain',text);el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:d}));}""",source)
    q('#scGo').click();school=file(q('#scWord'),'.docx');xml=zipfile.ZipFile(io.BytesIO(school)).read('word/document.xml').decode()
    assert ('10 пайыздық тармақ' if kk else '10 процентных пунктов') in xml and 'Жёлтым в таблице' not in xml and 'Сары түспен' not in xml
    unavailable(q('#scWord'),q('#scOut'))
    visit('/sor-builder/','&example=1');w=q('#sbWord');expect(w).to_be_visible();q('#sbExample').press('Enter')
    if q('dialog.ui-sheet[open]').is_visible():q('dialog.ui-sheet[open] .ui-row').last.press('Enter')
    expect(q('#sbGrade')).to_have_value('5');file(w,'.docx',preview=True)
    file(w.locator('xpath=following-sibling::*[@data-ui="download-pdf"][1]'),'.pdf',preview=True)
    unavailable(w,q('#sbPreview'));assert not missingFailures,missingFailures
    # Browser printing is explicitly named and not mislabeled as an immediate PDF download.
    for slug,opener,trigger in [('card-constructor','#btnTabPrint','button[onclick="window.print()"]'),('crossword-generator','#tabPrint','#btnTriggerPrint'),('math-examples','#tabPrint','#btnTriggerPrint')]:
        visit('/app/'+slug+'.html');openBtn=q(opener);openBtn.press('Enter')
        action=q(trigger).first;expect(action).to_have_accessible_name('Браузерде басып шығару' if kk else 'Печать в браузере')
        n=len(prints);before=len(downloads);action.press('Enter');p.wait_for_timeout(250);assert len(prints)==n+1 and len(downloads)==before
        assert p.pdf(format='A4').startswith(b'%PDF-')
    print('PASS D10',l,'cold' if cold else 'warm','true docx/pdf bytes+MIME, unavailable Word no disguised file, 3 browser print paths never a direct download',flush=True)
def run(w,l):
    with tempfile.TemporaryDirectory() as pf:
        s=H['Server'](('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])));th=Thread(target=s.serve_forever,daemon=True);th.start();o=f'http://127.0.0.1:{s.server_port}'
        try:
            c=H['open_ctx'](w,pf,l,390,False)
            try:go(c,o,l,False)
            finally:c.close()
        finally:s.shutdown();s.server_close();th.join()
        with socket.socket() as sk:assert sk.connect_ex(('127.0.0.1',s.server_port))!=0
        c=H['open_ctx'](w,pf,l,390,True)
        try:go(c,o,l,True)
        finally:c.close()
if __name__=='__main__':
    with sync_playwright() as w:
        for l in ('ru','kk'):run(w,l)
