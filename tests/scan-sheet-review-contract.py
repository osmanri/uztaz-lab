"""Red/green F11 contract. Audits a fake three-choice layout, duplicate bytes, and a visible row fragment.
Requires real UI; before remediation collects all gaps and exits nonzero. Test markers do not identify any pupil.
"""
from runpy import run_path
from pathlib import Path
from tempfile import TemporaryDirectory
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright,expect
from PIL import ImageDraw
import hashlib,os,re
M=run_path(str(Path(__file__).with_name('scan-sheet-fixtures-baseline.py')))
H,T=M['H'],M['T'];missing=[]
def require(value,word):
    if not value:missing.append(word)
    print(('PASS' if value else 'FAIL'),word,flush=True)
with sync_playwright() as w,TemporaryDirectory() as pf:
    s=H['Server'](('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])));th=Thread(target=s.serve_forever,daemon=True);th.start();o=f'http://127.0.0.1:{s.server_port}'
    try:
        c=H['open_ctx'](w,pf,'ru',390,False);p=c.pages[0];q=p.locator;p.goto(o+'/lesson/?lang=ru#scan',wait_until='domcontentloaded');T['wait_for_cache'](p,['/lesson/','/sor-analysis/'])
        q('#key').fill('ABCD');fx=M['gen'](p);requests=[]
        c.on('request',lambda r:requests.append((r.method,r.url,r.post_data_buffer)))
        def img(im,name):
            if q('#photoPanel').is_visible():q('#forget').click()
            q('#photo').set_input_files({'name':name,'mimeType':'image/png','buffer':M['encoded'](im)})
            p.wait_for_function("!document.querySelector('#photo').disabled")
        def count():return q('#batch > div:not(.actions)').count()
        def selectvals():return q('#marks select').evaluate_all('(s)=>s.map(x=>x.value)')
        img(fx['double_and_omitted'],'unmarked.png');expect(q('#review')).to_be_visible();require(selectvals()[:2]==['?','?'] and not q('#confirmScan').is_enabled(),'double and omitted require manual review')
        q('#marks select').first.focus()
        # If implementation provides an explicit fragment opener, activate it. A whole-sheet canvas alone is insufficient.
        openers=q('#marks button:visible,#review button:visible').filter(has_text=re.compile(r'фрагмент|увелич|строку',re.I))
        if openers.count():openers.first.click()
        rows=q('#scan canvas:not(#canvas):visible,#scan img:visible,#scan svg:not(#blank svg):visible')
        require(rows.count()>0,'an actual visible per-row fragment separate from whole sheet')
        img(fx['wrong_three_option_template'],'different-layout.png')
        valid=q('#confirmScan').is_visible() and q('#confirmScan').is_enabled()
        require(not valid,'different three-option/four-anchor template cannot become confidently scored as AAAA')
        img(fx['clean'],'first.png');expect(q('#confirmScan')).to_be_enabled();q('#confirmScan').click();require(count()==1,'clean sheet needs and accepts one explicit teacher confirmation')
        # A duplicate may be rejected at input or at confirmation. In either case never add another row on an ordinary repeat.
        first=M['encoded'](fx['clean']);again=M['encoded'](fx['clean']);assert hashlib.sha256(first).digest()==hashlib.sha256(again).digest()
        img(fx['clean'],'renamed.png')
        if q('#confirmScan').is_visible() and q('#confirmScan').is_enabled():q('#confirmScan').click()
        dup_count=count();require(dup_count==1,'same PNG bytes, different name: count remains one')
        second=fx['clean'].copy();ImageDraw.Draw(second).line((50,405,54,405),fill='black');assert hashlib.sha256(M['encoded'](second)).digest()!=hashlib.sha256(first).digest()
        img(second,'first.png');expect(q('#confirmScan')).to_be_enabled();q('#confirmScan').click();require(count()==dup_count+1,'different photo with identical answers counts as another sheet')
        q('#undoScan').click();require(count()==1,'undo removes the corresponding exact fingerprint')
        img(second,'redo-distinct.png');expect(q('#confirmScan')).to_be_enabled();q('#confirmScan').click();assert count()==2
        with p.expect_navigation(wait_until='domcontentloaded'):q('.lang-switch:visible').first.click()
        expect(q('html')).to_have_attribute('lang','kk');expect(q('#batch > div:not(.actions)')).to_have_count(2)
        img(fx['clean'],'renamed-again.png');expect(q('#confirmScan')).to_be_disabled();require(count()==2,'one-use locale draft keeps same batch protection')
        assert not p.evaluate("JSON.stringify(Object.keys(localStorage).filter(k=>/scan|photo|salt|digest/i.test(k)))!=='[]'")
        require(all(m in ('GET','HEAD') and data is None and not any(x in u for x in ('unmarked.png','renamed.png','different-layout.png','data:image')) for m,u,data in requests),'no transfer of image bytes or names')
        c.close()
    finally:s.shutdown();s.server_close();th.join()
if missing:raise SystemExit('F11 unresolved: '+'; '.join(missing))
