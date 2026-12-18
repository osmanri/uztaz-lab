"""D10 targeted check. Local inactive provider; real synthetic rebuild, JSON, print/PDF.
Cold runs use a physically stopped loopback origin and a fresh Chromium process.
"""
import json,os,re,socket,subprocess,tempfile
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from runpy import run_path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')))
T=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
ROUTE='/app/crossword-generator.html'
WORDS=['ӘЖЕ','ЖЕЛ','ЕЛІК','ФУГУ']
CLUES=['Synthetic elder','Synthetic moving air','Synthetic animal','Synthetic fish']


def verify(c,o,lang,w,cold,root):
    p=c.pages[0];q=p.locator;p.set_default_timeout(12000)
    r=p.goto(o+ROUTE+'?lang='+lang+'&d10='+('cold' if cold else 'warm'),wait_until='domcontentloaded')
    if cold:assert r.from_service_worker and r.headers.get('server-timing')=='ul-saved'
    else:T['wait_for_cache'](p,['/',ROUTE])
    data=dict(title='D10-synthetic',topic='D10',subject='D10',words=[dict(word=a,clue=b) for a,b in zip(WORDS,CLUES)])
    q('#inputImportJson').set_input_files(dict(name='d10.json',mimeType='application/json',buffer=json.dumps(data,ensure_ascii=False).encode()))
    expect(q('#unplacedWordsTags')).to_have_text('ФУГУ')
    btn=q('#btnRebuildCrossword');label='Другая сетка' if lang=='ru' else 'Басқа тор'
    expect(btn).to_have_accessible_name(label);expect(btn).to_have_text(re.compile(label))
    assert btn.inner_text().strip()==label
    shape=btn.evaluate("""b=>{const r=b.getBoundingClientRect(),s=b.querySelector('svg'),g=s.getBoundingClientRect();
      return [r.width,r.height,r.left,r.right,innerWidth,g.width,g.height,s.getAttribute('aria-hidden'),b.dataset.command]}""")
    width,height,left,right,view,iw,ih,hidden,cmd=shape
    assert width>=44 and height>=44 and left>=-1 and right<=view+1 and min(iw,ih)>=16 and hidden=='true' and cmd=='rebuild-grid',shape
    # Advance from its actual adjacent button using Tab; Enter must rebuild in place.
    q('#btnBuildCrossword').focus();p.keyboard.press('Tab');expect(btn).to_be_focused()
    old=q('#editorGridContainer .active-cell').first.element_handle();btn.press('Enter')
    assert not old.evaluate('(cell)=>cell.isConnected')
    expect(q('#editorGridContainer .active-cell').first).to_be_visible();expect(q('#unplacedWordsTags')).to_have_text('ФУГУ')
    export=q('#btnExportJson');expLabel='Скачать JSON' if lang=='ru' else 'JSON жүктеу'
    expect(export).to_have_accessible_name(expLabel);assert export.inner_text().strip()==expLabel
    rect=export.evaluate("""b=>{const r=b.getBoundingClientRect(),svg=b.querySelector('svg');return [r.width,r.height,r.left,r.right,innerWidth,svg.getBoundingClientRect().width,svg.getAttribute('aria-hidden'),b.dataset.command]}""")
    assert min(rect[:2])>=44 and rect[2]>=-1 and rect[3]<=rect[4]+1 and rect[5]>=16 and rect[6:] == ['true','export-crossword-json'],rect
    export.focus()
    with p.expect_download() as d:export.press('Enter')
    dl=d.value;assert dl.suggested_filename.endswith('.json')
    obj=json.loads(Path(dl.path()).read_bytes());assert {z['word'] for z in obj['words']}==set(WORDS)
    q('#tabPrint').click();q('#printTypeSelect').select_option('student')
    expect(q('#printGridContainer .cw-letter-static')).to_have_count(0)
    pr=q('#btnTriggerPrint');actual=pr.inner_text();assert ('печат' if lang=='ru' else 'бас') in actual.lower(),actual
    p.evaluate("window.proofPrinted=0;window.addEventListener('beforeprint',()=>window.proofPrinted++)")
    pr.press('Enter');p.wait_for_function('window.proofPrinted>0')
    pdf=root/f'{lang}-{w}-{cold}.pdf';p.pdf(path=str(pdf),format='A4',prefer_css_page_size=True)
    assert pdf.read_bytes().startswith(b'%PDF')
    txt=subprocess.check_output(['pdftotext','-layout',str(pdf),'-']).decode()
    assert all(clue in txt for clue in CLUES[:3]) and CLUES[-1] not in txt
    print('PASS D10',lang,w,'cold, physically closed' if cold else 'warm',repr(label),
          f'{width:.0f}×{height:.0f}', 'local SVG, keyboard rebuild, actual JSON and printed student PDF',flush=True)


def run(w,lang,width):
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp);profile=root/'profile';srv=ThreadingHTTPServer(('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])))
        t=Thread(target=srv.serve_forever,daemon=True);t.start();o=f'http://127.0.0.1:{srv.server_port}'
        try:
            c=H['open_ctx'](w,profile,lang,width,False)
            try:verify(c,o,lang,width,False,root)
            finally:c.close()
        finally:srv.shutdown();srv.server_close();t.join()
        with socket.socket() as sock:assert sock.connect_ex(('127.0.0.1',srv.server_port))!=0
        c=H['open_ctx'](w,profile,lang,width,True)
        try:verify(c,o,lang,width,True,root)
        finally:c.close()


if __name__=='__main__':
    with sync_playwright() as w:
        for lang in ('ru','kk'):
            for width in map(int,os.environ.get('TEST_WIDTHS','320,390,1280').split(',')):run(w,lang,width)
