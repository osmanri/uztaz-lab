from runpy import run_path
from pathlib import Path
import os
m=run_path(str(Path(__file__).with_name('home-order-prototype.py')))
s=m['Server'](('127.0.0.1',0),m['partial'](m['Local'],directory=str(m['ROOT'])));s.home=m['base'];t=m['Thread'](target=s.serve_forever,daemon=True);t.start();o=f'http://127.0.0.1:{s.server_port}'
try:
 with m['sync_playwright']() as w:
  b=w.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1'])
  c=b.new_context(viewport={'width':390,'height':844},service_workers='block');p=c.new_page();p.goto(o+'/?lang=ru')
  p.evaluate("""()=>{sessionStorage.setItem('teacher-session',JSON.stringify({user:{id:'temporary-synthetic'}}));localStorage.setItem('ul_planner',JSON.stringify([{id:'demo-legacy-01',date:'2026-01-20',task:'bridge',topic:'SEEDED_ONLY',grade:'7Л',parts:{notes:'SYNTHETIC'}}]));localStorage.setItem('ul_recent',JSON.stringify([{id:'countdown',href:'/app/countdown.html',title:'TOOL-MOCK'}]));}""")
  p.reload();m['expect'](p.locator('#tdContinue')).to_be_visible();seen=p.locator('#tdContinue').inner_text()
  print('visible legacy shortcut:',repr(seen),'href:',p.locator('#tdContinue').get_attribute('href'),'; title/topic on home?', 'SEEDED_ONLY' in p.locator('main').inner_text(),'; recent tool text visible?', 'TOOL-MOCK' in p.locator('main').inner_text(),'; same ids:',p.locator('[id=tdRecent]').count())
  b.close()
finally:s.shutdown();s.server_close();t.join()
