"""Local release upgrade: idle home refreshes; open editor and entered text do not."""
import os,re,shutil,tempfile
from pathlib import Path
from runpy import run_path
from threading import Thread
from playwright.sync_api import sync_playwright,expect

root=Path(__file__).resolve().parents[1]
fx=run_path(str(Path(__file__).with_name('update-rollback-browser.py')))
base=Path(os.environ['QUIET_BASE']).resolve()
version=lambda path:re.search(r'^const VERSION = "([^"]+)"',(path/'sw.js').read_text(),re.M).group(1)

with tempfile.TemporaryDirectory() as tmp,sync_playwright() as w:
    from subprocess import run
    d=Path(tmp)/'next'
    shutil.copytree(root,d,ignore=shutil.ignore_patterns('node_modules','.git','__pycache__'))
    path=d/'index.html';html=path.read_text()
    path.write_text(html.replace('<html ', '<html data-quiet-next="yes" ',1))
    run(['node','scripts/build-offline.mjs'],cwd=d,check=True,capture_output=True)
    roots={'base':base,'current':root,'next':d}
    srv=fx['Origin'](('127.0.0.1',0),fx['Handler']);srv.roots=roots
    Thread(target=srv.serve_forever,daemon=True).start()
    origin=f'http://127.0.0.1:{srv.server_port}'
    def visit(label,lang,width,name):
        srv.epoch=label
        ctx=w.chromium.launch_persistent_context(Path(tmp)/name,executable_path=os.environ['CHROME'],
          args=['--no-sandbox','--no-proxy-server','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
          viewport={'width':width,'height':844},has_touch=width<450,reduced_motion='reduce')
        p=ctx.pages[0];p.goto(origin+'/?lang='+lang,wait_until='domcontentloaded')
        fx['wait_cache'](p,version(roots[label]))
        return ctx,p
    def move(p,target):
        srv.epoch=target
        fx['update'](p);p.wait_for_function('window.updateDone',timeout=25000)
    def ready(p,label):
        fx['wait_cache'](p,version(roots[label]))
        expect(p.locator('#ulUpdateNote')).to_have_count(0)
    try:
        ctx,home=visit('base','kk',1280,'legacy')
        move(home,'current')
        fx['wait_cache'](home,version(root))
        # Old script cannot reload itself; a normal refresh is enough without closing the browser.
        home.reload(wait_until='domcontentloaded')
        ready(home,'current')
        color=home.locator('.td-run').evaluate('e=>getComputedStyle(e).backgroundImage')
        assert '34, 197, 94' in color,color
        ctx.close();print('PASS deployed homepage -> logo green without closing tabs',flush=True)

        ctx,home=visit('current','ru',1280,'idle')
        move(home,'next')
        expect(home.locator('html')).to_have_attribute('data-quiet-next','yes',timeout=50000)
        ready(home,'next');ctx.close();print('PASS idle home refreshed automatically',flush=True)

        ctx,home=visit('current','kk',390,'protected')
        editor=ctx.new_page();editor.goto(origin+'/lesson/?lang=kk#memory',wait_until='domcontentloaded')
        for field,value in [('grade','5А'),('subject','Математика'),('topic','Дроби'),('note','Қорғалған демо жоба')]:
            editor.locator('#'+field).fill(value)
        move(home,'next')
        phase=fx['wait_new_prepared'](home,version(d));assert phase=='waiting',phase
        expect(editor.locator('#note')).to_have_value('Қорғалған демо жоба')
        expect(home.locator('html')).not_to_have_attribute('data-quiet-next','yes')
        expect(editor.locator('#ulUpdateNote')).to_have_count(0)
        editor.close();home.bring_to_front()
        home.evaluate("window.dispatchEvent(new Event('focus'))")
        expect(home.locator('html')).to_have_attribute('data-quiet-next','yes',timeout=50000)
        ready(home,'next');ctx.close();print('PASS lesson stays open during update; home refreshes when next safe',flush=True)

        ctx,home=visit('current','ru',1280,'idle-input')
        home.locator('#tdQ').fill('не удалять поиск')
        move(home,'next');ready(home,'next')
        expect(home.locator('#tdQ')).to_have_value('не удалять поиск')
        expect(home.locator('html')).not_to_have_attribute('data-quiet-next','yes')
        ctx.close();print('PASS existing input not reloaded',flush=True)
    finally:srv.shutdown();srv.server_close()
