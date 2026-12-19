from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright,expect
from time import monotonic
from urllib.parse import urlsplit
from subprocess import run
from zipfile import ZipFile
from datetime import date,timedelta
import os,sys,re,json,base64,tempfile
ROOT=Path(os.environ.get('TEACHER_PATHS_ROOT',Path(__file__).resolve().parents[1])).resolve()
P=Path(os.environ.get('TEACHER_PATHS_OUTPUT') or tempfile.mkdtemp(prefix='teacher-paths-')).resolve()
P.mkdir(parents=True,exist_ok=True)
BINARY=os.environ['CHROME']
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def handle(self):
  try:super().handle()
  except (BrokenPipeError,ConnectionResetError):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
langs=[('ru',390),('ru',1280),('kk',390),('kk',1280)]
CASE=sys.argv[1]
class Walk:
 def __init__(self,p,l,w):
  self.p=p;self.q=p.locator;self.l=l;self.w=w;self.trace=[];self.preflight=[]
 def navigate_init(self,path,tail=''):
  self.p.goto(base+path+'?lang='+self.l+tail,wait_until='domcontentloaded')
  expect(self.q('html')).to_have_attribute('lang',re.compile(r'^'+self.l+r'(?:-|$)'))
 def el(self,target):
  return self.q(target) if isinstance(target,str) else target
 def snap(self):
  return self.p.evaluate("""()=>[location.pathname+location.hash,Math.round(scrollY),innerHeight]""")
 def action(self,selector,next=None,measured=True,name=None):
  t=self.el(selector)
  t.wait_for(state='visible')
  before=self.snap()
  label=name or re.sub(r'\s+',' ',t.inner_text()).strip()[:135] or t.get_attribute('aria-label') or t.get_attribute('title') or str(selector)
  y=t.bounding_box()
  bring=monotonic()
  t.scroll_into_view_if_needed(timeout=12000)
  activation=self.snap()
  reveal=round(1000*(monotonic()-bring))
  start=monotonic()
  if self.w<600:t.tap(timeout=12000)
  else:t.press('Enter')
  if next:next()
  rec={'control':str(selector) if isinstance(selector,str) else label,'label':label,'before':before,'activation':activation,'revealAutomationMs':reveal,'after':self.snap(),'initialHitY':round(y['y']) if y else None,'automationMs':round(1000*(monotonic()-start))}
  (self.trace if measured else self.preflight).append(rec)
 def nav(self,selector,rex,measured=True):
  self.action(selector,lambda:expect(self.p).to_have_url(re.compile(rex)),measured=measured)
 def done(self,result,help,extra=0,**more):
  payload=dict(id=CASE,lang=self.l,width=self.w,height=850,first=self.trace[0] if self.trace else None,
      interactions=self.trace,documentTransitions=sum(x['before'][0].split('#')[0]!=x['after'][0].split('#')[0] for x in self.trace),
      extraTransitions=extra,final=self.snap(),outcome=result,help=help,humanTime='not measured',
      **more)
  print(json.dumps(payload,ensure_ascii=False),flush=True)
 def doc_image(self,label):
  self.p.screenshot(path=P/f'{CASE}-{self.l}-{self.w}-{label}.png')
def touched(ui,locator,steps=2):
 el=ui.el(locator);xy=el.bounding_box();assert xy
 if ui.w<600:
  x,y=xy['x']+xy['width']/2,xy['y']+xy['height']/2
  for _ in range(steps):ui.p.touchscreen.tap(x,y)
 else:ui.p.mouse.dblclick(xy['x']+xy['width']/2,xy['y']+xy['height']/2,delay=24)
def use_report(ui):
 p=ui.p;q=ui.q
 ui.navigate_init('/sor-builder/')
 ui.action('#sbExample',measured=False)
 expect(q('#sbRows [data-f="textA"]').first).to_be_visible()
 q('#sbGrade').fill('8 «В»');q('#sbSubj').fill('A05 Subject ӘІ');q('#sbSection').fill('A05 Own Section')
 q('#sbRows [data-f="textA"]').first.fill('A05 Own Exercise 12 + 9')
 p.wait_for_function("""()=>{const works=JSON.parse(localStorage.getItem('ul_sor_works')||'[]');return works.some(r=>r.grade==='8 «В»'&&r.tasks[0].textA==='A05 Own Exercise 12 + 9')}""")
 old=p.evaluate("localStorage.getItem('ul_sor_works')")
 ui.navigate_init('/')
 q('.td-check').focus();p.keyboard.press('Enter');expect(q('#tdChoose')).to_be_visible()
 p.keyboard.press('Escape');expect(q('#tdChoose')).to_be_hidden();expect(q('.td-check')).to_be_focused()
 ui.action('.td-check',lambda:expect(q('#tdChoose')).to_be_visible())
 help=q('#tdChoose').inner_text()
 tt=monotonic()
 ui.nav('#tdChoose .td-try',r'/sor-analysis/?\?demo=1')
 expect(q('#anReadyTitle')).to_be_focused()
 ui.trace[-1]['readyAutomationMs']=round((monotonic()-tt)*1000)
 ui.trace[-1]['firstReadyScrollY']=ui.snap()[1]
 assert '7 «А»' in q('#anReadyTitle').inner_text()
 for k,v in (('#anCountVal','5'),('#anSuccessVal','80%'),('#anQualityVal','40%')):expect(q(k)).to_have_text(v)
 btn=q('#anWord');expect(btn).to_have_count(1)
 xy=btn.bounding_box();assert xy and 0<=xy['y']<850
 ui.doc_image('ready')
 fetched=[];p.on('download',lambda d:fetched.append(d))
 before=ui.snap();t=monotonic()
 with p.expect_download() as dl:touched(ui,btn)
 p.wait_for_timeout(140)
 assert len(fetched)==1,str([d.suggested_filename for d in fetched])
 d=dl.value;assert d.suggested_filename.endswith('.docx') and not d.failure()
 with ZipFile(d.path()) as z:
  assert z.testzip() is None
  xml=z.read('word/document.xml').decode()
 assert '7 «А»' in xml and '80%' in xml and '40%' in xml and 'A05 Own Exercise' not in xml
 (P/f'A05-demo-{ui.l}-{ui.w}.docx').write_bytes(Path(d.path()).read_bytes())
 ui.trace.append(dict(control='#anWord',label=btn.inner_text(),before=before,after=ui.snap(),initialHitY=round(xy['y']),automationMs=round(1000*(monotonic()-t)-140)))
 assert p.evaluate("localStorage.getItem('ul_sor_works')")==old
 ui.nav('header a.brand-logo[href="/"]',r'/($|\?lang=)')
 p.reload(wait_until='domcontentloaded')
 assert p.evaluate("localStorage.getItem('ul_sor_works')")==old
 ui.nav('.td-more a[href="/sor-builder"]',r'/sor-builder/?(?:\?.*)?$')
 expect(q('#sbGrade')).to_have_value('8 «В»');expect(q('#sbSubj')).to_have_value('A05 Subject ӘІ')
 expect(q('#sbRows [data-f="textA"]').first).to_have_value('A05 Own Exercise 12 + 9')
 assert p.evaluate("localStorage.getItem('ul_sor_works')")==old
 ui.done('Synthetic 7А/5/80/40 Word once; old 8В draft exactly unchanged at exit, refresh and actual reopen; chooser Escape focused opener',
      'Home chooser inline disambiguation: '+re.sub(r'\s+',' ',help)[:420],fixture='manual UI edit of shipped example, no real learner data')
def return_5b(ui):
 p=ui.p;q=ui.q
 ui.navigate_init('/lesson/', '#memory')
 p.evaluate("""()=>localStorage.setItem('teacher-session',JSON.stringify({user:{id:'demo'}}))""")
 # Existing tests/home-browser.py uses only this fictional same-user fixture.
 ui.action('#demo',measured=False)
 for (grade,topic) in [('5А','A02 Synthetic A'),('5Б','A02 Synthetic B')]:
  q('#grade').fill(grade);q('#parallel').fill('');q('#topic').fill(topic);q('#note').fill('A02 fixture note '+grade)
  ui.action('#quick',lambda:p.wait_for_function("g=>JSON.parse(localStorage.ul_planner||'[]')[0]?.grade===g",arg=grade),measured=False)
 ui.navigate_init('/')
 expect(q('#tdContinue')).to_contain_text('5Б')
 expect(q('#tdContinue')).to_contain_text('A02 Synthetic B')
 assert 'A02 fixture note' not in q('body').inner_text()
 hint=q('#tdContinueMeta').inner_text()+' | '+q('#tdOthersLabel').inner_text()
 tt=monotonic();ui.nav('#tdContinue',r'/lesson/?#resume=[^\s]+')
 expect(q('#result-bridge .result')).to_be_visible();expect(q('#grade')).to_have_value('5Б');expect(q('#topic')).to_have_value('A02 Synthetic B')
 ui.trace[-1]['readyAutomationMs']=round((monotonic()-tt)*1000)
 ui.doc_image('5b')
 ui.done('Opened correct merely local fictional 5Б latest lesson; 5А fixture distinct',hint,
   fixture='existing home-browser.py single matching synthetic fixture; no live account or auth service')
def use_timer(ui):
 p=ui.p;q=ui.q
 ui.navigate_init('/')
 ui.nav('#tdPinned a[href="/app/countdown.html"]',r'/app/countdown.html(?:\?.*)?$')
 preset='.preset-pill[onclick="applyPreset(3)"]'
 ui.action(preset,lambda:expect(q('#timerDigits')).to_have_text('03:00'))
 ui.action('#btnMainAction',lambda:p.wait_for_function("document.getElementById('timerDigits').textContent.trim()!=='03:00'"))
 elapsed=q('#timerDigits').inner_text();assert re.match('02:5[6-9]',elapsed),elapsed
 ui.doc_image('running')
 enter=q('#fsBtn');leave=q('#fsExit')
 expect(enter).to_be_visible();expect(leave).to_be_hidden()
 ui.action(enter,lambda:p.wait_for_function('document.fullscreenElement===document.documentElement'))
 expect(enter).to_be_hidden();expect(leave).to_be_visible()
 assert leave.evaluate("""e=>{let b=e.getBoundingClientRect();return e.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))}""")
 ui.action(leave,lambda:p.wait_for_function('document.fullscreenElement===null'))
 expect(leave).to_be_hidden();expect(enter).to_be_visible()
 ui.action('#btnReset',lambda:expect(q('#timerDigits')).to_have_text('03:00'))
 ui.done('3-minute countdown starts and ticks; entry/exit mutually exclusive in genuine DOM fullscreen; reset 03:00',
   'Preset controls and title/tooltips; no teacher instruction required in test',systemMenu='not tested (headless browser); hardware projector not tested')
def file_case(ui):
 p=ui.p;q=ui.q
 ui.navigate_init('/')
 ui.nav('.td-files a[href="/my#files"]',r'/my/?#files')
 expect(q('.tf-delete:enabled').first).to_be_visible()
 expect(q('.mat-copies')).to_contain_text('2 / 3',timeout=12000)
 day=q('#tfPanel .lf-row button:has(i.fa-calendar-plus)')
 ui.action(day,lambda:expect(q('#tfList .tf-open')).to_have_count(3))
 ui.action('#tfPanel .lf-row button:has(i.fa-check-circle)',lambda:expect(q('.lf-result')).to_contain_text('Read.pptx'))
 lst=q('.lf-checklist li');expect(lst).to_have_count(3)
 expect(lst.first).to_contain_text('Read.pptx')
 expect(lst.filter(has_text='Table.xlsx')).to_contain_text('приложени' if ui.l=='ru' else 'қолданба')
 copies=q('.mat-copies').inner_text()
 ui.doc_image('checklist')
 p.context.set_offline(True)
 expect(q('.mat-copies a[href="#receive"]')).to_be_visible()
 ui.action('#tfPanel .lf-row button:has(i.fa-check-circle)',lambda:expect(lst.first.locator('a[href="#receive"]')).to_be_visible())
 expect(lst.first).to_contain_text('Read.pptx')
 ui.action(lst.filter(has_text='Task.txt').locator('button'),lambda:expect(q('#tfDialog')).to_be_visible())
 with p.expect_download() as out:ui.action('#tfDownload')
 assert Path(out.value.path()).read_bytes()==b'TEST'
 ui.done('Mocked 3 files: two exact local copies, Read.pptx missing; app suggests transfer and Office; downloaded exact cached original bytes on disconnected already-loaded tab',
    re.sub(r'\s+',' ',q('.lf-result').inner_text())[:485],copies=copies,
    fixture='synthetic local fixture routes only, no physical transfer, real Microsoft Office or cloud test')
def route_setup(c,case):
 names=['Task.txt','Table.xlsx','Read.pptx']
 keys=['1'*36+'_'+base64.urlsafe_b64encode(n.encode()).decode().rstrip('=') for n in names]
 nextday=(date.today()+timedelta(days=1)).isoformat()
 if case=='files':
  c.add_init_script(r"""(()=>{if(location.pathname.replace(/\/$/,'')==='/my')localStorage.setItem('teacher-session',JSON.stringify({user:{id:'demo',email:'Test@users.ustaz.invalid'},access_token:'fake',expires_at:Date.now()/1000+3600}))})()""")
 def route(r):
  u=r.request.url
  if u.startswith(base+'/'):return r.continue_()
  if case=='files':
   if '/rest/v1/lesson_labels' in u:return r.fulfill(json=[dict(file_id='f'+str(i),planned=nextday) for i in range(3)])
   if '/storage/v1/object/list/' in u:return r.fulfill(json=[dict(id='f'+str(i),name=k,metadata=dict(size=4),created_at='2026-12-14T00:00:00Z') for i,k in enumerate(keys)])
   for i,k in enumerate(keys):
    if u.endswith(k):
     if i==2:return r.abort('connectionreset')
     return r.fulfill(body=b'TEST' if i==0 else b'ABCD',content_type='application/octet-stream')
  return r.abort()
 c.route('**/*',route)
cases={'report':use_report,'return':return_5b,'files':file_case,'timer':use_timer}
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(BINARY),args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'])
 errors=[]
 for l,w in langs:
  c=b.new_context(viewport=dict(width=w,height=850),has_touch=w<600,service_workers='block',reduced_motion='reduce')
  route_setup(c,CASE);p=c.new_page();p.set_default_timeout(10000)
  page_err=[];p.on('pageerror',lambda e:page_err.append(str(e)))
  try:
   cases[CASE](Walk(p,l,w))
   assert not page_err,page_err
  except Exception as e:
   errors.append((l,w,str(e)));print('FAIL',CASE,l,w,str(e),flush=True)
   try:p.screenshot(path=P/f'{CASE}-{l}-{w}-failure.png',full_page=True)
   except Exception:pass
  c.close()
 b.close()
print('ERRORS',CASE,errors,flush=True)
sys.exit(bool(errors))
