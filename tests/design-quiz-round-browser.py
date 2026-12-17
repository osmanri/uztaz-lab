from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright,expect
import os,sys
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*_):pass
s=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)))
Thread(target=s.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{s.server_port}'
fails=[]
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
  for lang,width in [('ru',320),('kk',320),('ru',390),('kk',390)]:
   ctx=b.new_context(viewport={'width':width,'height':844},has_touch=True,reduced_motion='reduce',service_workers='block')
   ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
   page=ctx.new_page();q=page.locator
   try:
    page.goto(origin+'/app/quiz-battle.html?lang='+lang,wait_until='load')
    expect(q('body')).to_have_attribute('data-ul-v3-tool','quiz-battle')
    q('button[onclick="app.openSetup()"]').press('Enter');q('button[onclick="app.startBattleSession()"]').press('Enter');expect(q('#q-prompt-text')).not_to_be_empty()
    stats=q('#q-lifelines-bar .lifeline-btn').evaluate_all("""els=>els.map(e=>{const t=e.querySelector('span:last-child'),r=document.createRange();r.selectNodeContents(t);const b=e.getBoundingClientRect();return {txt:t.textContent,lines:[...new Set([...r.getClientRects()].map(x=>x.y))],x:b.x,right:b.right,width:b.width,labelWidth:t.getBoundingClientRect().width}})""")
    assert len(stats)==4 and all(x['right']<=width+1 and x['x']>=-1 and len(x['lines'])<=2 and x['labelWidth']>=40 for x in stats),stats
    q('#q-lifelines-bar .lifeline-btn').first.scroll_into_view_if_needed()
    q('#q-lifelines-bar .lifeline-btn').first.click()
    expect(q('#q-lifelines-bar .lifeline-btn').first).to_be_disabled()
    print('PASS',lang,width,stats,flush=True)
   except Exception as e:fails.append((lang,width,str(e)));print('FAIL',fails[-1],flush=True)
   finally:ctx.close()
  b.close()
finally:s.shutdown();s.server_close()
print('Failures:',fails,flush=True);sys.exit(bool(fails))
