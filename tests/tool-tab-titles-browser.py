"""Actual native language controls update static tab titles, never editor text or a different title."""
import socket,tempfile
from pathlib import Path
from functools import partial
from threading import Thread
from runpy import run_path
from playwright.sync_api import expect,sync_playwright
H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')));T=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
TEXT='Книга: Ә Ғ Қ Ң Ө Ұ Ү Һ І, −7,5 °C и ½.'
def go(c,origin,cold):
    p=c.pages[0];q=p.locator;path='/app/adaptive-reader.html';r=p.goto(origin+path+'?lang=ru&phase='+('cold' if cold else 'warm'))
    if cold:assert r.from_service_worker and r.headers.get('server-timing')=='ul-saved'
    else:T['wait_for_cache'](p,[path])
    original=p.title();assert 'Адаптивный читатель' in original
    c.grant_permissions(['clipboard-read','clipboard-write'],origin=origin)
    ed=q('#readerBodyText');ed.focus();p.evaluate('s=>navigator.clipboard.writeText(s)',TEXT);ed.press('Control+a');ed.press('Control+v');expect(ed).to_contain_text(TEXT)
    q('.lang-btn[data-lang=kz]').press('Enter');expect(p).to_have_title('Мәтінді бейімдеп оқу | Ұстаз Лаб');expect(ed).to_contain_text(TEXT)
    q('.lang-btn[data-lang=ru]').press('Enter');expect(p).to_have_title(original)
    p.evaluate('title=>{document.title=title}',TEXT);q('.lang-btn[data-lang=kz]').press('Enter');expect(p).to_have_title(TEXT);expect(ed).to_contain_text(TEXT)
    print('PASS Q05 titles', 'closed origin' if cold else 'warm','native RU→KK→RU, unknown custom title and live authored text remain exact',flush=True)
with tempfile.TemporaryDirectory() as pf,sync_playwright() as w:
    s=H['Server'](('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])));th=Thread(target=s.serve_forever,daemon=True);th.start();o=f'http://127.0.0.1:{s.server_port}'
    try:
        c=H['open_ctx'](w,pf,'ru',390,False)
        try:go(c,o,False)
        finally:c.close()
    finally:s.shutdown();s.server_close();th.join()
    with socket.socket() as sk:assert sk.connect_ex(('127.0.0.1',s.server_port))!=0
    c=H['open_ctx'](w,pf,'ru',390,True)
    try:go(c,o,True)
    finally:c.close()
