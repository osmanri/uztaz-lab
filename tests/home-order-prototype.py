"""D03 offline lab for home order, not a deployment or user study. ROOT and OUT are required."""
import json,os,re,hashlib
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
ROOT=Path(os.environ['ROOT']);OUT=Path(os.environ['OUT']);OUT.mkdir(parents=True,exist_ok=True)
base=(ROOT/'index.html').read_text()
sample=re.search(r' <a class="td-continue td-sample".*?</a>',base,re.S).group();act=' <div class="td-actions">'
assert base.index(act)<base.index(sample) and base.count(sample)==1
alt=base.replace(sample,'').replace(act,sample+'\n'+act)
class Local(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_GET(self):
  if urlsplit(self.path).path=='/':
   b=self.server.home.encode();self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b)
  else:super().do_GET()
 def copyfile(self,*a):
  try:super().copyfile(*a)
  except(BrokenPipeError,ConnectionResetError):pass
class Server(ThreadingHTTPServer):
 daemon_threads=True
 def handle_error(self,*_):pass
def investigate(browser,variant,lang,device):
 srv=Server(('127.0.0.1',0),partial(Local,directory=str(ROOT)));srv.home=base if variant=='actions-first' else alt
 t=Thread(target=srv.serve_forever,daemon=True);t.start();o=f'http://127.0.0.1:{srv.server_port}'
 c=browser.new_context(viewport={'width':390,'height':844},has_touch=True,locale=lang,reduced_motion='reduce',service_workers='block',accept_downloads=True)
 c.route('**/*',lambda r:r.continue_() if urlsplit(r.request.url).netloc==urlsplit(o).netloc else r.abort())
 p=c.new_page();p.set_default_timeout(6500);q=p.locator
 seed="""async({device,lang})=>{localStorage.setItem('ul_lang',lang);if(device==='guest')return;
 const uid='d03-private',key={id:'d03-invented-key',date:'2026-01-20',task:'bridge',grade:'7Л',topic:'D03 DEMO',subject:'SYNTH',note:'FICTION-ONLY',parts:{notes:'FICTION-ONLY'},personalShortcut:true};
 localStorage.setItem('ul_planner',JSON.stringify([key]));localStorage.setItem('ul_recent_lessons_'+uid,JSON.stringify([{id:key.id,updated:1770000000000}]));
 const {stored,filePath}=await import('/assets/js/files-store.js?v=1');const blob=new Blob(['fixture only']);const row={id:'d03-file',path:filePath(uid,'D03-үлгі.txt'),name:'D03-үлгі.txt',size:blob.size,date:1710000000000};
 localStorage.setItem('lessons:'+uid,JSON.stringify({index:[row]}));await stored('readwrite',s=>s.put({...row,blob}));
 if(device==='personal')localStorage.setItem('teacher-session',JSON.stringify({user:{id:uid}}))
 else sessionStorage.setItem('teacher-session',JSON.stringify({user:{id:'d03-other-temporary'}}));
 }"""
 try:
  home=lambda:p.goto(o+'/?lang='+lang,wait_until='load');home();p.evaluate(seed,{'device':device,'lang':lang});home()
  expect(q('html')).to_have_attribute('lang',re.compile('^'+lang+'(-|$)'));expect(q('.td-act')).to_have_count(3);expect(q('#tdSample') if device!='personal' else q('#tdContinue')).to_be_visible()
  assert q('#tdSample:visible,#tdContinue:visible').count()==1
  if device!='personal':
   expect(q('#tdContinue')).to_be_hidden();expect(q('#tdRecent.td-recent')).to_be_hidden()
   assert all(s not in q('#mainContent').inner_text() for s in ['D03 DEMO','7Л','FICTION-ONLY','D03-үлгі'])
  else:expect(q('#tdContinueTopic')).to_contain_text('D03 DEMO')
  rect=p.evaluate("""()=>{const keys={search:'#tdQ',first:'.td-prep',timer:'.td-run',report:'.td-check',files:'.td-files a',example:'#tdSample',context:'#tdContinue'};return Object.fromEntries(Object.entries(keys).map(([k,s])=>{const e=document.querySelector(s),r=e.getBoundingClientRect();return [k,r.width?{x:Math.round(r.left),y:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height)}:null]}));}""")
  assert p.evaluate("document.documentElement.scrollWidth<=innerWidth && document.querySelector('.td-actions').scrollWidth<=document.querySelector('.td-actions').clientWidth+1")
  assert all(not r or r['x']>=-1 and r['x']+r['w']<=391 for r in rect.values())
  png=OUT/(variant+'-'+lang+'-'+device+'.png');p.screenshot(path=str(png),animations='disabled')
  # Real route 1, accessible action -> specific sample -> visible report and Word download.
  q('.td-check').tap();expect(q('#tdChoose')).to_be_visible();q('#tdChoose a.td-try').tap();expect(q('#anWord')).to_be_visible()
  with p.expect_download() as dl:q('#anWord').tap()
  assert dl.value.suggested_filename.lower().endswith(('.doc','.docx'))
  # Route 2: start the actual board clock, not just the board URL.
  home();q('.td-run').tap();q('#quickThree').tap();expect(q('#timer')).to_have_text('Пауза' if lang=='ru' else 'Кідірту')
  # Route 3: find the synthetic personal file, or show the folder without revealing the prior fixture.
  home();q('.td-files a[href="/my#files"]').tap();expect(q('#tfTitle')).to_be_visible()
  if device=='personal':expect(q('#tfList .tf-filename')).to_have_text('D03-үлгі.txt')
  else:expect(q('#tfList .tf-filename')).to_have_count(0)
  # Route 4: actual search and matching catalog result; no horizontal gesture involved.
  home();q('#tdQ').fill('таймер');q('#tdQ').press('Enter');res=q('.catalog-card[data-id="countdown"]');expect(res).to_be_visible();expect(q('#catalogSearchInput')).to_have_value('таймер')
  target=res.locator('a[href="/app/countdown.html"]');expect(target).to_be_visible();target.tap();expect(p).to_have_url(re.compile('/app/countdown[.]html'))
  r=dict(variant=variant,lang=lang,profile=device,rect=rect,viewport=[390,844],sampleOrContext=1,horizontalOverflow=False,
   report='example Word downloaded (3 activations)',timer='3-minute board clock started (2 activations)',file='synthetic file listed' if device=='personal' else 'folder opens without former account file',
   search='query + submit + catalog timer launch',screenshot=png.name,sha256=hashlib.sha256(png.read_bytes()).hexdigest())
  print('PASS',variant,lang,device,rect,flush=True);return r
 finally:c.close();srv.shutdown();srv.server_close();t.join()
if __name__=='__main__':
 rows=[]
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
  for mode in ('actions-first','example-first'):
   for l in ('ru','kk'):
    for f in ('guest','personal','shared-temp'):rows.append(investigate(b,mode,l,f));(OUT/'observations.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
  b.close()
