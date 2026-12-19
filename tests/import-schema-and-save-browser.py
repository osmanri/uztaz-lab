"""Q05e: actual import actions, file bytes, parser vs format, failed save/retry. Only local synthetic fixtures."""
import json,os,socket,tempfile
from functools import partial
from pathlib import Path
from runpy import run_path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')))
T=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
M='Книга Ә Ғ Қ Ң Ө Ұ Ү Һ І; −7,5 °C, ½ л'
CASES={'word-cloud':'inputImportJson','crossword-generator':'inputImportJson','word-match':'jsonFileInput','molecule-constructor':'importJsonInput','math-examples':'inputImportJson'}
def visit(c,o,s,l,cold):
 p=c.new_page();p.set_default_timeout(6500);messages=[];p.on('dialog',lambda d:(messages.append(d.message),d.accept()));errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script("if(!sessionStorage.getItem('q05Fixture')){localStorage.clear();sessionStorage.setItem('q05Fixture','1');}")
 r=p.goto(o+'/app/'+s+'.html?lang='+l+'&schema='+str(cold))
 if cold:assert r.from_service_worker and r.headers.get('server-timing')=='ul-saved'
 return p,messages,errors
def exported(p,b):
 with p.expect_download() as dl:b.press('Enter')
 d=dl.value;assert d.suggested_filename.endswith('.json')
 return json.loads(Path(d.path()).read_bytes().decode('utf-8-sig'))
def imports(c,o,s,l,cold):
 p,m,errs=visit(c,o,s,l,cold);q=p.locator;kk=l=='kk';i=0
 try:
  if s=='word-match':q('[data-tab=library]').click()
  chooser=q('#btnImportJson') if s=='word-match' else q('#'+CASES[s]).locator('xpath=..')
  save=q('#btnExportAllJson' if s=='word-match' else '#btnExportJson')
  def feed(value):
   nonlocal i;i+=1;m.clear()
   with p.expect_file_chooser() as f:chooser.click()
   f.value.set_files({'name':f'synthetic-{i}.json','mimeType':'application/json','buffer':value if isinstance(value,bytes) else json.dumps(value,ensure_ascii=False).encode()});p.wait_for_timeout(180)
   return m.copy()
  def snap():return p.evaluate("""()=>({local:[...Array(window.ULPrivate.local.length)].map((_,i)=>window.ULPrivate.local.key(i)).sort().map(k=>[k,window.ULPrivate.local.getItem(k)]),fields:[...document.querySelectorAll('input:not([type=file]),textarea,select')].map(e=>[e.id,e.value,e.checked])})""")
  project=exported(p,save)
  if s=='word-cloud':project['rawText']=M
  if s=='crossword-generator':project.update(title=M,words=[{'word':'КЛАСС','clue':'Қазақ тілі'},{'word':'КОД','clue':'Тест ½'}])
  if s=='word-match':project['customSets']=[{'id':'q05-test','title':M,'pairs':[{'left':'Книга','right':'Кітап'},{'left':'−7,5','right':'½'}]}]
  if s=='math-examples':project['problems'][0]['textDisplay']=M+' · 2 + ____ = 4'
  success=feed(project)
  if s=='molecule-constructor':assert not success
  else:
   expected={'word-cloud':('Проект облака слов загружен','Сөздер бұлтының жобасы жүктелді'),'word-match':('Импортировано наборов: 1','Импортталған жинақтар саны: 1'),'math-examples':('Набор заданий загружен','Тапсырмалар жинағы жүктелді'),'crossword-generator':('Загружено слов: 2','Жүктелген сөздер саны: 2')}
   assert len(success)==1 and expected[s][kk] in success[0],(s,l,success)
   assert M in json.dumps(exported(p,save),ensure_ascii=False),(s,'authored text did not round-trip')
  if s=='word-cloud':
   assert len(feed({'settings':{'maxWords':'30'},'customStopWords':['оқу','школа']}))==1
   assert exported(p,save)['rawText']==M and q('#maxWordsSelect').input_value()=='30'
  bad='{"Книга Ә −7,5":';raw=p.evaluate("s=>{try{JSON.parse(s)}catch(e){return e.message}}",bad)
  old=snap();msgs=feed(bad.encode());assert len(msgs)==1 and ('JSON файлын оқу мүмкін болмады' if kk else 'Не удалось прочитать файл JSON') in msgs[0]
  if s!='molecule-constructor':assert raw in msgs[0],(s,raw,msgs)
  assert snap()==old,(s,'syntax failure changed state')
  wrongs={
   'word-cloud':[({},'формат проекта','пішімі дұрыс емес'),({'settings':{}},'формат проекта','пішімі дұрыс емес'),({'rawText':'wrong replacement','customStopWords':[{'unknown':'aa'}]},'формат проекта','пішімі дұрыс емес'),({'rawText':'wrong replacement','settings':{'palette':'unknown'}},'формат проекта','пішімі дұрыс емес')],
   'word-match':[({},'списка наборов','жинақтар тізімі'),({'customSets':[None]},'списка наборов','жинақтар тізімі')],
   'crossword-generator':[({},'списка слов','сөздер тізімі'),({'words':[]},'списка слов','сөздер тізімі'),({'words':[{'word':' ','clue':' '}]},'слова с вопросами','Сұрақтары бар сөздер')],
   'math-examples':[({},'список заданий','тапсырмалар тізімі'),({'problems':[{}]},'текст и ответ','мәтіні мен жауабын')],
   'molecule-constructor':[({},'списков атомов','атомдар мен байланыстар')]}
  for obj,ru,kz in wrongs[s]:
   msgs=feed(obj);assert len(msgs)==1 and (kz if kk else ru) in msgs[0] and 'Technical details:' not in msgs[0],(s,l,msgs)
   assert snap()==old and not errs,(s,'schema failure mutated fields or durable state',errs)
  print('PASS Q05e',l,'closed' if cold else 'warm',s,'actual JSON syntax/shape/round trip unchanged',flush=True)
 finally:p.close()
def case_save(c,o,l,cold):
 p,m,errs=visit(c,o,'detective-game',l,cold);q=p.locator;kk=l=='kk';key='ustazlab_detective_game_v1'
 try:
  q('[onclick="app.openEditor()"]').first.click()
  field=q('input[onchange*="app.editorCase.title"]');save=q('[onclick="app.saveEditorCase()"]')
  field.fill('Original Q05');field.press('Tab');save.press('Enter');base=p.evaluate('k=>window.ULPrivate.local.getItem(k)',key)
  assert json.loads(base)['customCases'][-1]['title']['ru']=='Original Q05'
  field.fill(M);field.press('Tab')
  p.evaluate("""k=>{window.qOldSet=Storage.prototype.setItem;Storage.prototype.setItem=function(n,v){if(n.endsWith(':local:'+k))throw new DOMException('Fixture','QuotaExceededError');return window.qOldSet.call(this,n,v);};}""",key)
  m.clear();save.press('Enter');assert len(m)==1 and ('Сценарий сақталмады' if kk else 'Сценарий не сохранён') in m[0] and 'JSON' in m[0],m
  assert p.evaluate('k=>window.ULPrivate.local.getItem(k)',key)==base and p.evaluate('window.app.customCases.at(-1).title.ru')=='Original Q05';expect(field).to_have_value(M)
  copy=exported(p,q('[onclick="app.exportCaseJson()"]'));assert copy['title']['ru']==M
  p.evaluate('()=>{Storage.prototype.setItem=window.qOldSet;}');m.clear();save.press('Enter')
  assert len(m)==1 and ('жергілікті мұрағатта сақталды' if kk else 'локальном архиве') in m[0]
  saved=json.loads(p.evaluate('k=>window.ULPrivate.local.getItem(k)',key));assert len(saved['customCases'])==len(json.loads(base)['customCases']) and saved['customCases'][-1]['title']['ru']==M
  p.reload();assert p.evaluate('window.app.customCases.at(-1).title.ru')==M and not errs
  print('PASS Q05e',l,'closed' if cold else 'warm','detective denied + old bytes + exported draft + actual retry/reload',flush=True)
 finally:p.close()
class NoHttpCache(H['Quiet']):
 def end_headers(self):self.send_header('Cache-Control','no-store');super().end_headers()
def run(w,l):
 with tempfile.TemporaryDirectory() as profile:
  s=H['Server'](('127.0.0.1',0),partial(NoHttpCache,directory=str(H['ROOT'])));t=Thread(target=s.serve_forever,daemon=True);t.start();o=f'http://127.0.0.1:{s.server_port}'
  for cold in (False,True):
   if cold:
    s.shutdown();s.server_close();t.join()
    with socket.socket() as sk:assert sk.connect_ex(('127.0.0.1',s.server_port))!=0
   c=H['open_ctx'](w,profile,l,390,cold)
   try:
    if not cold:
     home=c.pages[0];home.goto(o+'/?lang='+l);T['wait_for_cache'](home,['/']+['/app/'+ss+'.html' for ss in [*CASES,'detective-game']])
    for slug in CASES:imports(c,o,slug,l,cold)
    case_save(c,o,l,cold)
   finally:c.close()
if __name__=='__main__':
 with sync_playwright() as w:
  for l in os.getenv('LANGS','ru,kk').split(','):run(w,l)
