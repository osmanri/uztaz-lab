"""B01 current /lesson selector and module surface only. Fresh synthetic isolated profiles, no network service."""
from pathlib import Path
from runpy import run_path
from threading import Thread
from functools import partial
from tempfile import TemporaryDirectory
import json,os,socket
from playwright.sync_api import expect,sync_playwright
ROOT=Path(os.environ.get('ROOT',Path(__file__).resolve().parents[1]))
H=run_path(str(ROOT/'tests/file-cold-start-browser.py'));T=run_path(str(ROOT/'tests/timeline-and-map-browser.py'))
A,B,G,T_A,T_B='b01-known','b01-other','DUMMY-GUEST','TEST-MATH','TEST-PHYSICS'
def case(c,o,l,cold):
    c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(o+'/') else r.abort())
    p=c.pages[0];p.set_default_timeout(6000);q=p.locator;session=lambda id:json.dumps({'user':{'id':id}});url=o+'/lesson/?lang='+l+'&state='+str(cold)+'#bundle'
    p.goto(url,wait_until='domcontentloaded')
    if not cold:T['wait_for_cache'](p,['/','/lesson/'])
    p.evaluate("""({sa,sb})=>{localStorage.setItem('teacher-session',sa);sessionStorage.removeItem('teacher-session');
      localStorage.setItem('ul_classes_v1_"b01-other"',JSON.stringify([{grade:'8Д',subject:'DEMO OTHER',topic:'TEST-OTHER-PRIVATE'}]));
      localStorage.setItem('ul_context',JSON.stringify({grade:'TEST_LEGACY_GRADE',subject:'TEST_LEGACY_SUBJECT',topic:'TEST_LEGACY_TOPIC'}));
      localStorage.setItem('ul_planner',JSON.stringify([]));}""",{'sa':session(A),'sb':session(B)})
    mod=p.evaluate("async()=>Object.keys(await import('/lesson/classes.js?v=2')).sort()")
    print('current module exports',l,cold,mod,flush=True)
    otherkey='ul_classes_v1_'+json.dumps(B);old_other=p.evaluate('k=>localStorage.getItem(k)',otherkey)
    p.goto(o+'/lesson/?lang='+l+'&real='+str(cold)+'#bundle');buttons=q('#classChoices button');p.on('dialog',lambda d:d.accept())
    def add(g,s):
        q('#addClass').click();q('#newGrade').fill(g);q('#newSubject').fill(s);q('#newClass .primary').press('Enter');expect(q('#newClass')).to_be_hidden()
    grade='5А';sub='Математика';ph='Физика'
    add(grade,sub);q('#topic').fill(T_A);add(grade,ph);q('#topic').fill(T_B);add('7Ә','Қазақ тілі')
    add(' 5 A ', '  математика ');expect(q('#topic')).to_have_value(T_A)
    add('7 Ә','  Қазақ    тілі  ');expect(buttons).to_have_count(3)
    result=buttons.all_inner_texts();assert result==['5А · Математика','5А · Физика','7Ә · Қазақ тілі'],result
    assert json.loads(p.evaluate('k=>localStorage.getItem(k)',otherkey))==json.loads(old_other)
    records=p.evaluate('k=>localStorage.getItem(k)','ul_classes_v1_'+json.dumps(A));assert any(r['topic']==T_A for r in json.loads(records))
    # Different existing personal identity sees its pair only; same account in temp mode does not inherit any persistent pairs.
    p.evaluate('s=>localStorage.setItem("teacher-session",s)',session(B));p.reload();expect(buttons).to_have_count(1);expect(buttons).to_have_text('8Д · DEMO OTHER')
    p.evaluate('ss=>sessionStorage.setItem("teacher-session",ss)',session(A));p.reload();expect(buttons).to_have_count(0)
    add('6Й','DEMO TEMP');expect(buttons).to_have_count(1);assert p.evaluate('k=>localStorage.getItem(k)','ul_classes_v1_'+json.dumps(A))==records
    # Simulate existing guest-created tab list, not reassigned to a teacher. Separate real logout action carries event to the lesson.
    p.evaluate("""()=>sessionStorage.setItem('ul_classes_v1_null',JSON.stringify([{grade:'4Г',subject:'DUMMY-GUEST',topic:'TOPIC_NOT_FOR_B01'}]))""")
    b=c.new_page();b.goto(o+'/?lang='+l+'&case=seed&c='+str(cold));b.evaluate('s=>sessionStorage.setItem("teacher-session",s)',session(A));b.goto(o+'/?lang='+l+'&case=exit&c='+str(cold)+'#profile')
    c.set_offline(True)  # trigger the real local exit, without even a synthetic logout request to a provider
    b.locator('#pfFilesExit').click();p.wait_for_function("sessionStorage.getItem('teacher-session')===null");b.close()
    displayed=buttons.all_inner_texts()
    assert '5А · Математика' not in displayed and '6Й · DEMO TEMP' not in displayed,displayed
    returned=p.evaluate("async()=>{const m=await import('/lesson/classes.js?v=2');return m.initialContext()}")
    assert p.evaluate('k=>localStorage.getItem(k)',otherkey)==old_other
    print('PASS B01',l,'closed origin' if cold else 'warm',len(result),'distinct; normalized duplicate; B-only then temporary isolated. After real exit displayed',displayed,'; initialContext has legacy marker',returned.get('topic')=='TEST_LEGACY_TOPIC',flush=True)
with sync_playwright() as w:
 for lang in ('ru','kk'):
  with TemporaryDirectory() as pf:
    srv=H['Server'](('127.0.0.1',0),partial(H['Quiet'],directory=str(ROOT)));t=Thread(target=srv.serve_forever,daemon=True);t.start();o=f'http://127.0.0.1:{srv.server_port}'
    try:
     c=H['open_ctx'](w,pf,lang,390,False)
     try:case(c,o,lang,False)
     finally:c.close()
    finally:srv.shutdown();srv.server_close();t.join()
    with socket.socket() as s:assert s.connect_ex(('127.0.0.1',srv.server_port))!=0
    c=H['open_ctx'](w,pf,lang,390,True)
    try:case(c,o,lang,True)
    finally:c.close()
