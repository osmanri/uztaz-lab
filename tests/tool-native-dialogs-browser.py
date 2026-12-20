"""Q05d: selected real built-in dialogs across 20 routes. Disposable fixtures, no account or outside service."""
import json,os,socket,tempfile
from pathlib import Path
from functools import partial
from runpy import run_path
from threading import Thread
from playwright.sync_api import sync_playwright
H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')))
T=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
MARK='Книга Ә Ғ Қ Ң Ө Ұ Ү Һ І • −7,5 °C; 3/4 л'
cases={'word-cloud':'inputImportJson','crossword-generator':'inputImportJson','word-match':'jsonFileInput','molecule-constructor':'importJsonInput','math-examples':'inputImportJson'}
routes=list(cases)+['economic-simulator','lens-simulator','motion-simulator','coordinate-trainer','photosynthesis-simulator','card-constructor','quiz-battle','detective-game','number-composition','randomizer','math-shop','sentence-builder','idea-board','probability-simulator','qr-generator']
text={
 'lens-simulator':('Введите ответ числом','Жауапты санмен'), 'motion-simulator':('Введите ответ числом','Жауапты санмен'),
 'coordinate-trainer':('нет точек','нүктелер жоқ'), 'photosynthesis-simulator':('Таблица измерений пуста','Өлшеу кестесі бос'),
 'card-constructor':('лицевую сторону карточки','алдыңғы бетіне'), 'quiz-battle':('категорию вопросов','сұрақ санатын'),
 'detective-game':('локальном архиве','жергілікті мұрағатта'), 'number-composition':('Правильных ответов: 0','Дұрыс жауаптар саны: 0'),
 'randomizer':('скопировать автоматически','көшіру мүмкін болмады'), 'qr-generator':('скопировать автоматически','көшіру мүмкін болмады'),
 'math-shop':('Цены обновлены','Бағалар жаңартылды'), 'sentence-builder':('Ошибок нет','Қателер жоқ'),
 'idea-board':('Добавьте первую идею','Алғашқы идеяны қосыңыз'), 'probability-simulator':('число секторов: 12','ең көп саны: 12')}
def check_messages(slug,lang,msgs):
 kk=lang=='kk'
 if slug=='economic-simulator':
  assert len(msgs)==5 and ('Оқушыларға арналған' if kk else 'для школьников') in msgs[0]
  assert ('3 ай' if kk else '3 мес.') in msgs[1] and '8%' in msgs[1] and '1 000 ₸' in msgs[2]
  assert '15%' in msgs[3] and '5000' in ''.join(msgs[3].split()) and ('36 ай' if kk else '36 месяцев') in msgs[4];return
 assert len(msgs)==1,(slug,lang,msgs)
 if slug in cases:
  assert ('JSON файлын оқу мүмкін болмады' if kk else 'Не удалось прочитать файл JSON') in msgs[0]
  if slug!='molecule-constructor':assert ('Техникалық мәлімет: ' if kk else 'Технические сведения: ') in msgs[0] and 'JSON' in msgs[0].splitlines()[-1]
 else:assert text[slug][kk] in msgs[0],(slug,lang,msgs)
def verify(c,origin,s,lang,cold):
 p=c.new_page();p.set_default_timeout(2200);msgs=[];errs=[];p.on('pageerror',lambda e:errs.append(str(e)))
 def close(d):
  msgs.append(d.message)
  if d.type=='prompt' and s=='economic-simulator':d.accept('1')
  else:d.dismiss()
 p.on('dialog',close);q=p.locator
 def click(sel):
  el=q(sel).first
  assert el.is_visible() and el.is_enabled(),sel
  el.press('Enter')
 def act(fn):click('[onclick="'+fn+'"]')
 def badjson():
  if s=='word-match':click('[data-tab=library]')
  field={'word-cloud':'#rawTextInput','crossword-generator':'#cwTitleInput'}.get(s)
  if field and q(field).is_visible():q(field).fill(MARK)
  def fields():return q('input:not([type=file]),textarea,select').evaluate_all('a=>a.map(e=>[e.id,e.value,e.checked])')
  before=fields();f=q('#'+cases[s]);opener=q('#btnImportJson') if s=='word-match' else f.locator('xpath=..')
  with p.expect_file_chooser() as chooser:opener.click()
  chooser.value.set_files({'name':'synthetic.json','mimeType':'application/json','buffer':b'{'})
  p.wait_for_timeout(160);assert fields()==before
  if field and q(field).is_visible():assert q(field).input_value()==MARK
 # Only this temporary profile is used. Reset per-page synthetic fixtures on its first navigation, not reload.
 p.add_init_script("if(!sessionStorage.getItem('q05d-fresh')){localStorage.clear();sessionStorage.setItem('q05d-fresh','1');}")
 try:
  resp=p.goto(origin+'/app/'+s+'.html?lang='+lang+'&q05d='+str(cold));p.wait_for_load_state('load')
  if cold:assert resp.from_service_worker and resp.headers.get('server-timing')=='ul-saved'

  if s in cases:badjson()
  elif s=='economic-simulator':act('showHelp()');act('startNewGame()');act('openDeposit(3, 8)');act('takeCredit(5000, 15)')
  elif s in ['lens-simulator','motion-simulator']:
   click('[data-tab=trainer]');act(('lensApp' if s.startswith('lens') else 'motionApp')+'.checkAnswer()')
  elif s=='coordinate-trainer':click('#btnClearPoints');q('dialog[open] button').last.click();click('#btnCopyPoints')
  elif s=='photosynthesis-simulator':click('[data-tab=experiments]');click('#btnExportCsv')
  elif s=='card-constructor':click('#btnTabEditor');act('saveCurrentCard()')
  elif s=='quiz-battle':
   act('app.openSetup()');opts=q('[onchange*="toggleSetupDeck"]');assert opts.count()
   for _ in range(opts.count()+1):
    selected=q('[onchange*="toggleSetupDeck"]:checked')
    if selected.count():selected.first.locator('xpath=..').click()
    else:opts.first.click();opts.first.click()
    if msgs:break
  elif s=='detective-game':act('app.openEditor()');act('app.saveEditorCase()')
  elif s=='number-composition':
   p.clock.install();click('#tabBtnSprint');click('#btnSprintToggle');p.clock.run_for(61000)
  elif s=='randomizer':
   q('#groupParticipantsInput').fill('Демо Ә\nДемо Б\nДемо В');act('generateGroups()');p.evaluate("()=>{Object.defineProperty(navigator.clipboard,'writeText',{value:()=>Promise.reject(new Error('fixture'))});document.execCommand=()=>{throw Error('fixture')};}")
   click('#btnCopyGroups')
  elif s=='math-shop':click('#btnOpenPricesModal');click('#btnSaveCustomPrices')
  elif s=='sentence-builder':click('[data-tab=errors]');click('#btnPracticeErrorsOnly')
  elif s=='idea-board':
   p.evaluate('window.ULPrivate.local.setItem("ustazlab_ideaboard_state",JSON.stringify({notes:[],title:"Книга Ә ғ қ; −7,5 °C"}))');p.reload();act('pickRandomIdea()');assert q('#boardTitle').inner_text()=='Книга Ә ғ қ; −7,5 °C'
  elif s=='probability-simulator':
   click('[data-tab=wheel]')
   for _ in range(13):
    act('app.addWheelSector()')
    if msgs:break
  elif s=='qr-generator':
   p.evaluate("()=>{Object.defineProperty(navigator.clipboard,'writeText',{value:()=>Promise.reject(new Error('fixture'))});document.execCommand=()=>{throw Error('fixture')};}")
   act('copyRawData()')
  p.wait_for_timeout(160)
 except Exception as e:errs.append(str(e).splitlines()[0][:220])
 try:
  assert not errs, (s,lang,errs)
  check_messages(s,lang,msgs)
  if s=='detective-game':
   # This tool has an independent three-language selector, so the active native language wins.
   act("app.switchView('view-menu')") if not q('.lang-btn[data-lang=en]').is_visible() else None
   click('.lang-btn[data-lang=en]')
   if not q('[onclick="app.saveEditorCase()"]').is_visible():act('app.openEditor()')
   act('app.saveEditorCase()');assert msgs[-1]=='Scenario saved in the local archive.'

  print('PASS Q05d',lang,'closed' if cold else 'warm',s,len(msgs),flush=True)
 finally:p.close()

class NoHttpCache(H['Quiet']):
 def end_headers(self):
  self.send_header('Cache-Control','no-store');super().end_headers()
def run(w,lang):
 with tempfile.TemporaryDirectory() as profile:
  srv=H['Server'](('127.0.0.1',0),partial(NoHttpCache,directory=str(H['ROOT'])));t=Thread(target=srv.serve_forever,daemon=True);t.start();origin='http://127.0.0.1:'+str(srv.server_port)
  try:
   c=H['open_ctx'](w,profile,lang,390,False)
   try:
    warm=c.pages[0];warm.goto(origin+'/?lang='+lang);T['wait_for_cache'](warm,['/']+['/app/'+s+'.html' for s in routes])
    for s in routes:verify(c,origin,s,lang,False)
   finally:c.close()
  finally:srv.shutdown();srv.server_close();t.join()
  with socket.socket() as sock:assert sock.connect_ex(('127.0.0.1',srv.server_port))!=0
  c=H['open_ctx'](w,profile,lang,390,True)
  try:
   for s in routes:verify(c,origin,s,lang,True)
  finally:c.close()
if __name__=='__main__':
 with sync_playwright() as pw:
  for l in os.getenv('LANGS','ru,kk').split(','):run(pw,l)
