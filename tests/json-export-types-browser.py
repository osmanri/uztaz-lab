"""D10 actual editor route and file per exporter, synthetic/empty defaults only."""
from functools import partial
from pathlib import Path
from runpy import run_path
from threading import Thread
import json,tempfile
from playwright.sync_api import sync_playwright,expect
H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')))
CASES=[('card-constructor',None,'exportDeckJson'),('board-game','[onclick="app.openConstructor()"]','exportGameJson'),('quiz-battle','[onclick="app.openEditor()"]','exportQuizJson'),('detective-game','[onclick="app.openEditor()"]','exportCaseJson'),('grammar-trainer','[data-view=constructor]','exportCustomSetsJSON'),('escape-room','[data-view=builder]','exportScenariosJSON'),('history-timeline','[data-view=builder]','exportCustomTimelineJSON'),('kazakhstan-map','[data-view=builder]','exportCustomQuizJSON')]
def run(w,l,o):
    with tempfile.TemporaryDirectory() as pf:
        c=H['open_ctx'](w,pf,l,1280,False);p=c.pages[0]
        try:
            for slug,open_,fn in CASES:
                p.goto(o+'/app/'+slug+'.html?lang='+l)
                if open_:p.locator(open_).first.click()
                ctl=p.locator('[onclick*="'+fn+'"]').first
                with p.expect_download(timeout=4500) as d:ctl.click()
                got=d.value;assert got.suggested_filename.lower().endswith('.json') and got.url.startswith('data:application/json;'),(slug,got.suggested_filename,got.url[:70])
                obj=json.loads(Path(got.path()).read_bytes().decode('utf-8-sig'))
                assert isinstance(obj,(dict,list));print('PASS D10 JSON',slug,l,'extension bytes MIME',flush=True)
        finally:c.close()
s=H['Server'](('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])));th=Thread(target=s.serve_forever,daemon=True);th.start()
try:
    with sync_playwright() as w:
        for l in ('ru','kk'):run(w,l,'http://127.0.0.1:'+str(s.server_port))
finally:s.shutdown();s.server_close();th.join()
