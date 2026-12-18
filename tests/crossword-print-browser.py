import json,sys,tempfile,os,re,runpy
from pathlib import Path
from shutil import which
from subprocess import check_output
from playwright.sync_api import sync_playwright,expect
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
repo=Path(os.environ.get('T08_REPO', Path(__file__).resolve().parents[1])).resolve()
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(repo)))
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
route='/app/crossword-generator.html'
variant,out=sys.argv[1],Path(sys.argv[2]);out.mkdir(exist_ok=True,parents=True)

def validate_pdf(pdf,lang,teacher):
 info=check_output(['pdfinfo',str(pdf)],text=True)
 assert re.search(r'^Pages:\s+1$',info,re.M), info
 assert re.search(r'^Page size:.*\(A4\)',info,re.M), info
 txt=check_output(['pdftotext','-layout',str(pdf),'-'],text=True)
 for token in letters:
  assert (token in txt)==(teacher and token!='ФУГУ'), (pdf.name,token,txt)
 for clue in clues[lang][:3]:assert ' '.join(txt.split()).count(clue)==1, (pdf.name,clue,txt)
 assert clues[lang][3] not in txt
 assert not re.search(r'^\s*(ҚАЗ|РУС)\s*$',txt,re.M), (pdf.name,txt)
 assert 'Нет интернета.' not in txt and 'Интернет жоқ.' not in txt, (pdf.name,txt)
letters=['ӘЖЕ','ЖЕЛ','ЕЛІК','ФУГУ']
clues={'ru':['Мать одного из родителей','Движение воздуха','Лесное животное','Название рыбы'], 'kk':['Әкенің немесе ананың анасы','Ауаның қозғалысы','Орманда тіршілік ететін жануар','Балықтың атауы']}
failed=[]
with sync_playwright() as p:
 for lang in ('ru','kk'):
  for width in (390,1280):
   key=f'{variant}-{lang}-{width}'; run={}
   with tempfile.TemporaryDirectory() as profile:
    settings=dict(executable_path=os.environ.get('T08_CHROMIUM') or which('chromium'),headless=True,args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'],viewport={'width':width,'height':844},has_touch=width==390)
    for offline in (False, True):
     ctx=p.chromium.launch_persistent_context(profile,**settings);ctx.set_default_timeout(3500)
     ctx.set_offline(offline)
     page=ctx.pages[0];errs=[]
     page.on('dialog',lambda d:d.accept())
     page.on('pageerror',lambda e:errs.append(str(e)))
     try:
      loc=page.locator
      res=page.goto(f'{base}{route}?lang={lang}',wait_until='domcontentloaded',timeout=10000);assert res and res.ok
      expect(loc('#tabEditor')).to_be_visible()
      if offline:assert res.from_service_worker and not page.evaluate('navigator.onLine')
      expect(loc('#viewTeacher')).to_be_hidden()
      if offline:
       # The old browser process was closed. A new temporary tab must not recover that tab's authored crossword.
       expect(loc('#cwTitleInput')).not_to_have_value('T08')
      data=dict(title='T08',subject='T08',topic='T08',words=[dict(word=w,clue=c) for w,c in zip(letters[:3],clues[lang][:3])])
      loc('#inputImportJson').set_input_files({'name':'t08.json','mimeType':'application/json','buffer':json.dumps(data,ensure_ascii=False).encode()})
      expect(loc('#wordsListContainer .word-badge')).to_have_count(3)
      loc('#wordInput').fill(letters[3]);loc('#clueInput').fill(clues[lang][3]);loc('#btnSaveWord').press('Enter')
      loc('#wordInput').fill('Ж');loc('#clueInput').fill('T08 invalid');loc('#btnSaveWord').press('Enter')
      expect(loc('#wordsListContainer .word-badge')).to_have_count(4)
      loc('#wordInput').fill('');loc('#clueInput').fill('')
      # Both online and cold contexts now prove a genuine reload of their OWN current tab before printing.
      reopened=page.reload(wait_until='domcontentloaded',timeout=10000)
      if offline:assert reopened.from_service_worker
      expect(loc('#wordsListContainer .word-badge')).to_have_count(4)
      expect(loc('#cwTitleInput')).to_have_value('T08')
      loc('#btnBuildCrossword').dblclick();expect(loc('#unplacedWordsTags')).to_have_text('ФУГУ')
      expect(loc('#unplacedAlertBox')).to_be_visible()
      expect(loc('#printGridContainer input')).to_have_count(0)
      expect(loc('#printGridContainer .cw-letter-static')).to_have_count(0)
      loc('#tabTeacher').click();expect(loc('#viewTeacher .clue-answer-badge')).to_have_count(3)
      teacher=loc('#teacherGridContainer td.active-cell').evaluate_all("xs=>xs.map(x=>[x.dataset.row,x.dataset.col,x.querySelector('.cw-letter-static').textContent])")
      assert len(teacher)==8
      loc('#tabStudent').click();expect(loc('#unplacedAlertBox')).to_be_hidden();expect(loc('#viewStudent .clue-text')).to_have_count(3);expect(loc('#viewStudent .clue-text').filter(has_text=clues[lang][3])).to_have_count(0)
      loc('#studentGridContainer input').first.fill('Ы');loc('#btnCheckStudentAnswers').click();expect(loc('#studentScoreText')).to_contain_text(re.compile(r'(?<![0-9])0%'))
      for r,c,char in teacher:loc(f'#studentGridContainer input[data-row="{r}"][data-col="{c}"]').fill(char)
      loc('#btnCheckStudentAnswers').click();expect(loc('#studentScoreText')).to_contain_text('100%')
      loc('#tabPrint').click();loc('#printTypeSelect').select_option('student')
      page.evaluate('window.print = () => { window.__t08Print=true; }');loc('#btnTriggerPrint').click();assert page.evaluate('window.__t08Print')
      page.emulate_media(media='print');expect(loc('#printGridContainer .active-cell')).to_have_count(8);expect(loc('#printGridContainer .cw-number')).to_have_count(3)
      n=loc('#printGridContainer .cw-letter-static:visible').count()
      student_pdf=out/f'{key}-offline{int(offline)}.pdf'
      page.pdf(path=str(student_pdf),format='A4',prefer_css_page_size=True);validate_pdf(student_pdf,lang,False)
      page.emulate_media(media='screen');loc('#printTypeSelect').select_option('teacher')
      page.emulate_media(media='print');expect(loc('#printGridContainer .cw-letter-static:visible')).to_have_count(8)
      teacher_pdf=out/f'{key}-offline{int(offline)}-teacher.pdf'
      page.pdf(path=str(teacher_pdf),format='A4',prefer_css_page_size=True);validate_pdf(teacher_pdf,lang,True)
      page.emulate_media(media='screen');loc('#tabEditor').click();expect(loc('#wordsListContainer .word-badge')).to_have_count(4)
      expect(loc('#unplacedAlertBox')).to_be_visible()
      page.emulate_media(media='print');expect(loc('#viewPrint')).to_be_hidden();page.emulate_media(media='screen')
      html_lang=loc('html').get_attribute('lang')
      run['offline' if offline else 'online']={'print_letters':n,'html_lang':html_lang,'page_errors':errs}
      if n!=0:failed.append((key,offline,f'{n} printed answer letters'))
      if html_lang!=lang:failed.append((key,offline,f'html lang={html_lang}, requested={lang}'))
      if errs:failed.append((key,offline,'page errors: '+repr(errs)))
      if offline:
       if width==390:
        page.set_viewport_size({'width':844,'height':390})
        expect(loc('#tabEditor')).to_be_visible()
        page.set_viewport_size({'width':390,'height':844})
       loc('#wordsListContainer .word-item').filter(has_text='ФУГУ').locator('.btn-delete').click()
       loc('#btnBuildCrossword').click()
       expect(loc('#unplacedAlertBox')).to_be_hidden()
       expect(loc('#wordsListContainer .word-badge')).to_have_count(3)
       with page.expect_download() as download:
        loc('#btnExportJson').click()
       data=json.loads(Path(download.value.path()).read_text())
       assert data['title']=='T08' and [(x['word'],x['clue']) for x in data['words']]==list(zip(letters[:3],clues[lang][:3])), data
      if not offline:
       runpy.run_path(str(repo/'tests/timeline-and-map-browser.py'))['wait_for_cache'](page,[route])
     except Exception as e: failed.append((key,offline,str(e).splitlines()[0]));print(key,offline,str(e).splitlines()[0],flush=True)
     finally:ctx.close()
   print(key,json.dumps(run,ensure_ascii=False),flush=True)
print('Failures:',json.dumps(failed,ensure_ascii=False));sys.exit(bool(failed))
