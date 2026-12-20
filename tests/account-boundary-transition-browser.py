"""P01 defensive local-only observation with invented markers and simulated sessions.
No production identities, personal material, account network calls or migrations.
"""
from pathlib import Path
from runpy import run_path
import json,os,re,time,sys,tempfile
from functools import partial
from http.server import ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright,expect

h=run_path(str(Path(__file__).with_name('account-boundary-positive-browser.py')))
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(('127.0.0.1',0),partial(h['Local'],directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
markers=re.compile(r'P01-[LABG]-(?:L|N|S)(?:-D)?')
def found(text):return sorted(set(markers.findall(text or '')))
def read_field(page,sel):
    locator=page.locator(sel)
    return found(locator.input_value()) if locator.count() else []
def screen(page,sel):
    locator=page.locator(sel)
    return found(locator.inner_text()) if locator.count() and locator.is_visible() else []
def observe(lesson,sor,home):
    result={
      'lesson_topic':read_field(lesson,'#topic'),
      'lesson_note':read_field(lesson,'#note'),
      'lesson_history':screen(lesson,'#history'),
      'home_continue':screen(home,'#tdContinueTopic'),
      'home_recents':screen(home,'.td-recent#tdRecent'),
      'sor_current':read_field(sor,'#sbSection'),
      'sor_work_list':found(sor.locator('#sbWorks').inner_text()),
      'sor_preview':screen(sor,'#sbPreview'),
      'lesson_print':screen(lesson,'#print'),
    }
    # Existing ordinary search UI; do not access arbitrary records by ID.
    seen=[]
    for name in ('L','A','G','B'):
      lesson.locator('#search').fill('P01-'+name+'-L')
      seen+=screen(lesson,'#history')
    lesson.locator('#search').fill('')
    result['lesson_search']=sorted(set(seen))
    return result
def ordinary_save(page,role):
    short={'LEGACY':'L','GUEST':'G'}.get(role,role)
    page.goto(origin+'/lesson/?lang=ru#memory')
    expect(page.locator('#note')).to_be_visible()
    for key,val in [('grade','5'),('subject','Математика'),('topic','P01-'+short+'-L'),('note','P01-'+short+'-N')]:
        page.locator('#'+key).fill(val)
    page.locator('#quick').click()
    expect(page.locator('#history')).to_contain_text('P01-'+short+'-L')
    page.locator('#note').fill('P01-'+short+'-N-D')
def run():
 with tempfile.TemporaryDirectory(prefix='p01-transitions-') as folder,sync_playwright() as pw:
    def open_ctx(off=False):
      ctx=pw.chromium.launch_persistent_context(folder,executable_path=os.environ['CHROME'],headless=True,
      args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'],viewport={'width':1280,'height':900},offline=off)
      ctx.set_default_timeout(15000)
      ctx.add_init_script('window.addEventListener("pageshow",e=>window.__p01Bfcache=window.__p01Show=e.persisted)')
      return ctx
    ctx=open_ctx()
    matrix={}
    try:
      signal=ctx.new_page();signal.goto(origin+'/__p01_fixture__')
      lesson=ctx.new_page()
      h['demo'](signal,'LEGACY')
      # Build the artificial legacy control through the user interface only.
      h['inspect'](lesson,'LEGACY',origin)
      deadline=time.monotonic()+75
      while time.monotonic()<deadline:
        if lesson.evaluate("""async()=>{const c=await caches.open('ul-pages');const keys=await c.keys();return !!navigator.serviceWorker.controller&&keys.filter(k=>new URL(k.url).pathname.startsWith('/app/')).length===47&&!!await c.match('/lesson')&&!!await c.match('/sor-builder')}""") is True:break
        lesson.wait_for_timeout(200)
      else:raise AssertionError('offline cache incomplete')
      lesson.goto(origin+'/lesson/?lang=ru#memory')
      sor=ctx.new_page();sor.goto(origin+'/sor-builder/?lang=ru')
      home=ctx.new_page();home.goto(origin+'/?lang=ru')
      expect(lesson.locator('#note')).to_be_visible();expect(sor.locator('#sbSection')).to_be_visible()
      lesson.evaluate("window.__p01Signal=0;window.addEventListener('storage',e=>{if(e.key==='teacher-session')window.__p01Signal++})")
      matrix['LEGACY']=observe(lesson,sor,home)
      for i, (step,role,write) in enumerate([('LEGACY-to-A','A',True),('A-to-GUEST','GUEST',True),('GUEST-to-B','B',True),('B-to-A','A',False)],1):
        h['demo'](signal,role)
        # Inspect open views after the ordinary event, then fresh navigations.
        lesson.wait_for_timeout(350)
        matrix[step]={'open':observe(lesson,sor,home)}
        lesson.reload();sor.reload();home.reload()
        expect(lesson.locator('#note')).to_be_visible();expect(sor.locator('#sbSection')).to_be_visible()
        matrix[step]['reload']=observe(lesson,sor,home)
        lesson.goto(origin+'/?lang=ru');lesson.go_back(wait_until='domcontentloaded')
        expect(lesson.locator('#note')).to_be_visible()
        matrix[step]['back']={'note':read_field(lesson,'#note'),'history':screen(lesson,'#history'),'actual_bfcache':lesson.evaluate('window.__p01Bfcache===true')}
        if write:
          ordinary_save(lesson,role)
        # Keep the last current session state after closing the browser.
        print(step,json.dumps(matrix[step],ensure_ascii=False),flush=True)
    finally:ctx.close()
    ctx=open_ctx(True)
    try:
      lesson=ctx.new_page();res=lesson.goto(origin+'/lesson/?lang=ru#memory')
      assert res.from_service_worker and not lesson.evaluate('navigator.onLine')
      sor=ctx.new_page();res=sor.goto(origin+'/sor-builder/?lang=ru');assert res.from_service_worker
      home=ctx.new_page();res=home.goto(origin+'/?lang=ru');assert res.from_service_worker
      expect(lesson.locator('#note')).to_be_visible()
      matrix['A-reopened-offline']=observe(lesson,sor,home)
      print_view={}
      # Only the visible synthetic entry in ordinary history; no direct record-ID lookup.
      entry=lesson.locator('#history button[data-open]').first
      if entry.count():
        entry.click()
        print_button=lesson.locator('#result-bridge button[id^=print-]').first
        if print_button.count() and print_button.is_visible():
          lesson.evaluate('window.print=()=>{}')
          print_button.click();lesson.emulate_media(media='print')
          print_view['lesson_print']=screen(lesson,'#print')
          lesson.emulate_media(media='screen')
      # Existing print UI on a local synthetic fixture, not system/physical printing.
      sor.locator('#sbPrint').click()
      override=sor.locator('button').filter(has_text=re.compile('Всё равно распечатать'))
      if override.is_visible():override.click()
      frame_text=sor.evaluate("()=>[...document.querySelectorAll('iframe')].map(f=>f.contentDocument?.body?.textContent||'').join(' ')")
      print_view['sor_print']=found(frame_text)
      matrix['A-reopened-print']=print_view

    finally:ctx.close()
    print('P01 SYNTHETIC OBSERVATIONS',json.dumps(matrix,ensure_ascii=False,indent=2))
try:run()
finally:server.shutdown();server.server_close()
