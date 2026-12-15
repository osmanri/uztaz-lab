from playwright.sync_api import sync_playwright
import zipfile,sys,xml.etree.ElementTree as ET
base=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8150'
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--ignore-certificate-errors'])
 for lang,width in [('ru',390),('kk',768),('kk',1280)]:
  p=b.new_page(viewport=dict(width=width,height=850),service_workers='block',reduced_motion='reduce')
  p.set_default_timeout(8000)
  p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base) else r.abort())
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('console',lambda e:print(e.text[:90]) if e.type=='error' and 'Failed to load' not in e.text else None)
  p.goto(base+'/sor-builder?lang='+lang,timeout=30000)
  p.click('#sbExample')
  p.click('#sbToCheck')
  p.wait_for_selector('.sg-import')
  assert p.locator('#anMode').input_value()=='tasks'
  print(lang,p.evaluate('document.documentElement.lang'),p.inner_text('.sg-import'))
  cells=p.locator('#anSheet tbody tr').first.locator('input')
  n=cells.count()-1
  def paste(i,t):
   cells.nth(i).evaluate("""(e,t)=>{let c=new DataTransfer();c.setData('text/plain',t);e.dispatchEvent(new ClipboardEvent('paste',{clipboardData:c,bubbles:true,cancelable:true}))}""",t)
  paste(0,'\n'.join(k+'\t'+'\t'.join([x]*n) for k,x in [('TestOne','1'),('TestTwo','1'),('TestThree','Н')]))
  decisions = [False,True,True]
  messages = []
  def respond(d):
   messages.append(d.message)
   if decisions.pop(0): d.accept()
   else: d.dismiss()
  p.on('dialog',respond)
  def snapshot():
   return p.locator('#anSheet tbody input').evaluate_all('es=>es.map(e=>e.value)')
  original = snapshot()
  paste(2,'0\n\nН')
  assert snapshot() == original and len(messages)==1
  print(messages[0])
  paste(2,'0\n\nН')
  assert snapshot() != original
  p.click('#anSheet [data-do=undo]')
  assert snapshot()==original
  paste(2,'0\n\nН')
  row=p.locator('#anSheet tbody tr').nth(1)
  print(lang,n,row.locator('input').evaluate_all('es=>es.map(e=>e.value)'),errors)
  assert row.locator('input').nth(0).input_value()=='TestTwo' and row.locator('[aria-invalid=true]').count()
  paste(2,'0\n1\nН')
  assert len(messages)==3 and not decisions
  choice = p.locator('.sg-goals input').nth(2).input_value()
  p.click('#anGo')
  p.wait_for_selector('#anNums table')
  print(p.inner_text('#anNums table')[:220])
  with p.expect_download() as dl:p.click('#anWord')
  doc=ET.fromstring(zipfile.ZipFile(dl.value.path()).read('word/document.xml'))
  txt=''.join(doc.itertext())
  assert all(x not in txt for x in ['TestOne','TestTwo','Черновик собран','Жоба ЖИ-сіз'])
  assert '№2' in txt and '25%' in txt and '70%' in txt and not errors
  assert p.evaluate('document.documentElement.scrollWidth')<=width
  assert p.is_visible('#anGoalPicker')
  print('choices',p.locator('#anGoalChoice').inner_text())
  previous = snapshot()
  decisions.append(True)
  paste(2,'\n'.join(['1','0','Ж'] + ['0']*22))
  assert '1–25' in messages[-1] and snapshot() != previous
  p.click('#anSheet [data-do=undo]')
  assert snapshot()==previous and not errors
  p.click('#anGo')
  p.select_option('#anGoalChoice','3')
  p.click('#anRemedy')
  p.wait_for_selector('#note')
  assert p.input_value('#topic')==choice and 'TestOne' not in p.input_value('#note')
  p.click('#quick')
  p.locator('#result-bridge .result').filter(has_text='5/6 − 1/4').wait_for()
  parts = p.evaluate('JSON.parse(localStorage.ul_planner)[0].parts')
  assert '7/9 − 1/6' in parts['retry'] and '11/18' not in parts['retry']
  assert '11/18' in parts['key']
  assert not errors,errors
  print('PASS',lang,width)
