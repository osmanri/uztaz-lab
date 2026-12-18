"""C03 only: local Chromium and scripted local receiver. Never connect to an external service."""
from contextlib import contextmanager
from email import policy
from email.parser import BytesParser
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from threading import Event,Thread
from urllib.parse import urlsplit
import json,os,re,sys
from playwright.sync_api import expect,sync_playwright
PROJECT=Path(__file__).resolve().parents[1]
ROOT=Path(os.environ.get('C03_ROOT',PROJECT if (PROJECT/'api/send-lead.js').is_file() else PROJECT/'candidate-final'))
HOSTS={
 '/pricing/':'pricing','/order/':'order','/schools/':'schools','/contacts/':'contacts',
 '/for-teachers/app/':'teachers-app','/for-teachers/help/':'teachers-help',
 '/for-teachers/seminar-webinar/':'teachers-seminar','/learning/get-course/':'learning-get-course'
}
ALLOWED={'source','website_hp','hp_field','name','phone','email','type','subject','comment','page_url','page_title'}
PHONE='+7 000 000 00 00'; DRAFT='C03 test only — synthetic'
cases=[]; events=[]; findings=[]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*_):pass
    def do_POST(self):
        where=urlsplit(self.path).path
        if where not in ('/api/send-lead.php','/api/feedback') or not cases:
            self.send_error(500,'unexpected synthetic request')
            return
        head=self.headers['Content-Type']
        data=self.rfile.read(int(self.headers['Content-Length']))
        if where.endswith('.php'):
            pkt=BytesParser(policy=policy.default).parsebytes(('Content-Type: '+head+'\r\n\r\n').encode()+data)
            result={p.get_param('name',header='content-disposition'):p.get_payload(decode=True).decode() for p in pkt.iter_parts()}
        else:result=json.loads(data)
        gate,status,reply=cases.pop(0);events.append((where,result));gate.wait(12)
        content=json.dumps(reply,ensure_ascii=False).encode()
        self.send_response(status);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(content)));self.end_headers()
        try:self.wfile.write(content)
        except (BrokenPipeError,ConnectionResetError):pass
class Receiver(ThreadingHTTPServer):
    daemon_threads=True
    def handle_error(self,*_):pass
def clean_snapshot(button):
    button.scroll_into_view_if_needed()
    b=button.bounding_box();assert b
    return b['x']+b['width']/2,b['y']+b['height']/2
def click_same(page,xy):
    (page.touchscreen.tap if page.evaluate('navigator.maxTouchPoints>0') else page.mouse.click)(*xy)
def delayed(page,button,path,status,reply,during=None):
    before=len(events);gate=Event();cases.append((gate,status,reply));xy=clean_snapshot(button)
    with page.expect_response(lambda r:urlsplit(r.url).path==path) as resp:
        click_same(page,xy)
        expect(button).to_be_disabled()
        click_same(page,xy)  # genuine second pointer on the same spot, not a locator that waits for enable
        page.wait_for_timeout(140)
        assert len(events)==before+1,(path,'requests during pending',len(events)-before)
        if during:during()
        gate.set()
    assert resp.value.status==status
    return events[-1][1]
def fill(form,suffix=''):
    for key,val in {'name':DRAFT+suffix,'phone':PHONE,'email':'fixture@example.invalid','subject':'C03 subject fixture','comment':DRAFT+suffix}.items():
        q=form.locator('[name='+key+']')
        if q.count()and q.is_visible()and not q.evaluate("e=>e.tagName==='SELECT'"):q.fill(val)
    for q in form.locator('select[required]').all():
        if not q.input_value():
            first=q.evaluate("e=>[...e.options].find(o=>o.value&&!o.disabled)?.value")
            assert first
            q.select_option(first)
def dismiss_toast(page):
    close=page.locator('.lead-toast-close')
    if close.is_visible():close.click()
def inspect_lead(page,origin,path,slug,lang):
    res=page.goto(origin+path+'?lang='+lang+'&fixture_query=synthetic-marker#draft-fixture',wait_until='load');assert res.ok
    expect(page.locator('html')).to_have_attribute('lang',re.compile('^'+lang+'(?:-[A-Z]{2})?$'))
    form=page.locator('.ajax-lead-form[data-source="'+slug+'"]')
    button=form.locator('button[type=submit]'); name=form.locator('[name=name]')
    initial=len(events)
    button.click();page.wait_for_timeout(120)
    assert len(events)==initial,(slug,'empty form sent')
    assert not name.evaluate('e=>e.validity.valid')
    fill(form)
    payload=delayed(page,button,'/api/send-lead.php',502,{'status':'error','message':'C03 fixture refused'})
    assert set(payload)<=ALLOWED and {'source','name','phone'}<=payload.keys()
    assert payload['name']==DRAFT and payload['phone'].replace(' ','') and payload.get('website_hp','')=='' and payload.get('hp_field','')==''
    if 'page_title' in payload or not re.fullmatch(r'/[a-z/-]+',payload.get('page_url','')):
        kind=(lang,'lead-sends-unused-title-or-full-url')
        if kind not in findings:findings.append(kind)
    if 'hp_field' in payload:
        kind=(lang,'legacy-honeypot-instead-of-canonical-field')
        if kind not in findings:findings.append(kind)
    expect(page.locator('.lead-toast .lead-toast-icon.error')).to_be_visible()
    expect(name).to_have_value(DRAFT);expect(button).to_be_enabled()
    comment=form.locator('[name=comment]')
    if comment.count() and comment.is_visible():expect(comment).to_have_value(DRAFT)
    alert=form.locator('#formSuccessAlert,.form-alert')
    if alert.count():expect(alert).to_be_hidden()
    dismiss_toast(page)
    recover=delayed(page,button,'/api/send-lead.php',200,{'status':'success','message':'C03 synthetic receipt only'})
    assert recover==payload
    expect(page.locator('.lead-toast .lead-toast-icon:not(.error)')).to_be_visible()
    expect(name).to_have_value('')
    fields=sorted(payload)
    if slug=='pricing':
        # After the successful submission, submit a new draft and intentionally deny it.
        expect(alert).to_be_visible()
        page.wait_for_timeout(4100)
        dismiss_toast(page);fill(form,' new')
        delayed(page,button,'/api/send-lead.php',502,{'status':'error','message':'C03 second request refused'})
        expect(page.locator('.lead-toast .lead-toast-icon.error')).to_be_visible()
        expect(name).to_have_value(DRAFT+' new')
        if alert.is_visible():findings.append((lang,'lead-stale-success-after-refusal'))
        dismiss_toast(page)
        delayed(page,button,'/api/send-lead.php',200,{'status':'success'},
                during=lambda:name.fill(DRAFT+' edited while pending'))
        expect(page.locator('.lead-toast .lead-toast-icon:not(.error)')).to_be_visible()
        if name.input_value()!=DRAFT+' edited while pending':
            findings.append((lang,'lead-acceptance-discarded-new-draft'))
    print(json.dumps({'lead':slug,'lang':lang,'empty':'blocked','delayedDouble':'one request each',
         'refusal':'keeps draft','recovery':'new success clears form','fields':fields},ensure_ascii=False),flush=True)
def pilot(page,origin,lang):
    page.goto(origin+'/test/?lang='+lang,wait_until='load')
    p=page.locator;b=p('#pSend')
    start=len(events);b.click()
    expect(p('#pMsg')).to_contain_text(re.compile('хотя бы|кемінде',re.I))
    assert len(events)==start
    p('#pSubject').fill(DRAFT)
    p('[data-note="1"]').fill('synthetic first note')
    payload=delayed(page,b,'/api/feedback',502,{'status':'error'})
    assert set(payload)=={'about','first','tasks'}
    assert payload['about']=={'subject':DRAFT,'version':'Новый'},payload['about'].keys()
    assert payload['first']==[] and len(payload['tasks'])==1
    assert set(payload['tasks'][0])=={'n','title','note'}
    expect(p('#pMsg')).to_have_class(re.compile(r'\berr\b'))
    expect(p('#pSubject')).to_have_value(DRAFT)
    assert page.evaluate("!!localStorage.getItem('ul_pilot')")
    expect(p('#pWa')).to_be_visible()
    # Test stale manual fallback only by examining the encoded local href; never open the link.
    p('[data-note="1"]').fill('synthetic changed note')
    if p('#pWa').is_visible():findings.append((lang,'feedback-fallback-visible-after-edit'))
    delayed(page,b,'/api/feedback',502,{'status':'error'})
    expect(p('#pMsg')).to_have_class(re.compile(r'\berr\b'))
    link=p('#pWa').get_attribute('href')
    if 'synthetic%20first%20note' in link:findings.append((lang,'feedback-fallback-stale-after-edit'))
    page.reload();expect(p('#pSubject')).to_have_value(DRAFT)
    expect(p('[data-note="1"]')).to_have_value('synthetic changed note')
    delayed(page,b,'/api/feedback',200,{'status':'success'})
    expect(p('#pMsg')).to_have_class(re.compile(r'\bok\b'))
    assert not page.evaluate("localStorage.getItem('ul_pilot')")
    # Inconsistent transport/body fixture: no success may be shown if HTTP failed.
    p('#pSubject').fill(DRAFT+' second')
    delayed(page,b,'/api/feedback',502,{'status':'success'})
    expect(p('#pSend')).to_be_enabled()
    if 'ok' in (p('#pMsg').get_attribute('class') or '').split():
        findings.append((lang,'feedback-accepts-http-error-with-success-body'))
    delayed(page,b,'/api/feedback',200,{'status':'success'},during=lambda:p('#pSubject').fill(DRAFT+' edited while pending'))
    expect(p('#pMsg')).to_have_class(re.compile(r'\bok\b'))
    if not page.evaluate("JSON.parse(localStorage.getItem('ul_pilot') || '{}')?.about?.subject?.endsWith(' edited while pending')"):
        findings.append((lang,'feedback-acceptance-discarded-new-draft'))
    print(json.dumps({'feedback':lang,'empty':'blocked','delayedDouble':'one', 'refusal':'draft stored/reopened',
                      'truthfulRecovery':'200+success clears local draft','fields':sorted(payload)},ensure_ascii=False),flush=True)
def main():
    server=Receiver(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)))
    Thread(target=server.serve_forever,daemon=True).start()
    origin=f'http://127.0.0.1:{server.server_port}'
    try:
      with sync_playwright() as w:
        b=w.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'])
        for lang in ('ru','kk'):
          ctx=b.new_context(viewport={'width':390 if lang=='kk' else 1280,'height':844},has_touch=lang=='kk',service_workers='block')
          ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
          p=ctx.new_page();p.set_default_timeout(8500);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
          for path,slug in HOSTS.items():inspect_lead(p,origin,path,slug,lang)
          pilot(p,origin,lang)
          assert not errors,errors
          ctx.close()
        b.close()
    finally:server.shutdown();server.server_close()
    assert not cases
    print('C03 findings:',json.dumps(findings,ensure_ascii=False))
    if os.environ.get('C03_REQUIRE_PASS','1')=='1' and findings:sys.exit(1)
if __name__=='__main__':main()
