"""Read the four bilingual sales surfaces and submit synthetic fixtures only to browser interceptors."""
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from urllib.parse import urlsplit,parse_qs
import json,os,re,zipfile
from playwright.sync_api import sync_playwright,expect
project=Path(__file__).resolve().parents[1]
root=Path(os.environ.get('C02_ROOT',project if (project/'api/ai.js').is_file() else project/'site'))
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*_):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
def label(x):return ' '.join(x.inner_text().split())
def href(x):
    url=urlsplit(x.get_attribute('href') or '')
    return url.hostname+url.path if url.hostname else (url.path or '#'+url.fragment)+(('?'+url.query) if url.query else '')
def ctas(listing):
    return [{'label':label(x),'target':href(x)} for x in listing.all()]
def draft(link):return parse_qs(urlsplit(link.get_attribute('href')).query).get('text',[''])[0]
try:
 with sync_playwright() as w:
    browser=w.chromium.launch(executable_path=os.environ['CHROME'],
      args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'])
    for lang in ('ru','kk'):
      ctx=browser.new_context(viewport={'width':390 if lang=='kk' else 1280,'height':844},
          has_touch=lang=='kk',service_workers='block',accept_downloads=True)
      inbox={'lead':[],'ai':[],'verify':[]}
      def route(r):
        req=r.request;u=urlsplit(req.url)
        if req.url.startswith(origin+'/'):
          if u.path=='/api/send-lead.php':
            body=req.post_data or ''; assert req.method=='POST'
            inbox['lead'].append(sorted(re.findall(r'name="([^"]+)"',body)))
            return r.fulfill(json={'status':'success','message':'Synthetic stub only'},status=200)
          if u.path=='/api/verify':
            code=req.post_data_json.get('code');inbox['verify'].append(code)
            return r.fulfill(json={'valid':code=='C02-STUB'})
          if u.path=='/api/ai':
            data=req.post_data_json;inbox['ai'].append(data)
            verified=data.get('code')=='C02-STUB'
            return r.fulfill(json={'status':'success','text':'## Synthetic fixture\n\n- No external requests','pro':verified,'left':59 if verified else 5,'max':60 if verified else 6})
          if u.path.startswith('/api/'):raise AssertionError('Unexpected API path '+u.path)
          return r.continue_()
        return r.abort()  # All non-local resources, all services and any payment URL are blocked.
      ctx.route('**/*',route)
      page=ctx.new_page()
      page.set_default_timeout(6000)
      errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
      p=page.locator
      for slug in ('pricing','order','schools','ai'):
        res=page.goto(f'{origin}/{slug}/?lang={lang}',wait_until='load')
        assert res.ok
        expect(p('html')).to_have_attribute('lang',re.compile(r'^'+lang+r'(?:-[A-Z]{2})?$'))
        before=len(inbox['lead'])
        snap={'lang':lang,'page':slug,'headline':label(p('main h1').first)}
        if slug=='pricing':
          snap['cta']=ctas(p('.showcase-action a'))
          assert [x['target'] for x in snap['cta']]==['/for-teachers/app','t.me/grossmate','/ai','/schools']
          snap['proDraftRussian']=draft(p('.showcase-action a').nth(1)).startswith('Хочу подключить')
          assert snap['proDraftRussian']
        if slug=='order':
          snap['prices']=[label(row) for row in p('.pricelist li>b').all()]
          assert len(snap['prices'])==4
          assert [int(re.sub(r'\D','',x)) for x in snap['prices'][:3]]==[15000,25000,10000]
        if slug=='schools':
          snap['cta']=ctas(p('.sch-calc>a'))
          assert snap['cta'][0]['target']=='#school-form'
          n=p('#schN');cost=p('#schPrice'); snap['cases']={}
          for case,tenge in [(1,50000),(20,50000),(21,100000),(50,100000),(51,150000),(100,150000),(101,200000),(500,200000)]:
            n.fill(str(case));expect(n).to_have_attribute('aria-invalid','false');r=label(cost)
            assert int(re.sub(r'\D','',r))==tenge,(lang,case,r)
            if case>=101:assert ('бастап' if lang=='kk' else 'от') in r
            snap['cases'][case]=r
          for case in ('0','501','51.5',''):
            n.fill(case);expect(n).to_have_attribute('aria-invalid','true');expect(p('#schError')).to_be_visible();expect(cost).to_be_hidden()
          n.fill('51')
          assert n.get_attribute('name') is None
          assert p('form[data-source=schools]').evaluate('e=>!e.contains(document.getElementById("schN"))')
        if slug!='ai':
          form=p(f'form[data-source={slug}]'); snap['ctaSubmit']=label(form.locator('button[type=submit]'))
          if slug=='schools':snap['inputHint']=form.locator('[name=comment]').get_attribute('placeholder')
          form.locator('[name=name]').fill('C02 synthetic only'); form.locator('[name=phone]').fill('+7 000 000 00 00')
          with page.expect_response('**/api/send-lead.php') as posted:form.locator('button[type=submit]').click()
          assert posted.value.status==200 and len(inbox['lead'])==before+1
          keys=inbox['lead'][-1];assert all(x in keys for x in ('name','phone','type','comment','source'))
          assert not any('amount' in k or 'price' in k or 'teacher_count' in k or k=='schN' for k in keys)
          snap['postedKeys']=keys
        else:
          snap['cta']=ctas(p('.pro-note a')); assert snap['cta'][0]['target']=='t.me/grossmate'
          snap['proHeadline']=label(p('.pro-note h3'))
          snap['proTerms']=label(p('.pro-note p'))
          snap['freeBadge']=label(p('#aiLimit'))
          form=p('#aiForm');snap['submit']=label(p('#aiGo'))
          assert '6' in snap['freeBadge'] and '60' in snap['proTerms']
          form.locator('[name=subject]').fill('Synthetic subject');form.locator('[name=topic]').fill('Synthetic topic')
          def make():
            with page.expect_response('**/api/ai') as posted:p('#aiGo').click()
            assert posted.value.status==200
            expect(p('#aiOut')).to_contain_text('Synthetic fixture')
            expect(p('#aiWord')).to_be_enabled()
          make()
          expect(p('#aiOut')).to_contain_text(re.compile('Сделано в|жасалған|ustaz',re.I))
          with page.expect_download() as d:p('#aiWord').click()
          assert d.value.suggested_filename.endswith('.docx')
          with zipfile.ZipFile(d.value.path()) as word:
            doc=word.read('word/document.xml').decode()
            assert 'Synthetic fixture' in doc and 'uztaz-lab.vercel.app' in doc
          snap['freeFileExtension']=Path(d.value.suggested_filename).suffix
          p('#aiLegacy summary').click()
          p('#aiCode').fill('C02-STUB')
          expect(p('#aiLimit')).to_contain_text('60')
          assert inbox['verify'][-1]=='C02-STUB'
          make()
          assert inbox['ai'][-1]['code']=='C02-STUB'
          assert 'uztaz-lab.vercel.app' not in label(p('#aiOut'))
          expect(p('#aiPrint')).to_be_visible()
          with page.expect_download() as pro_doc:p('#aiWord').click()
          assert pro_doc.value.suggested_filename.endswith('.docx')
          with zipfile.ZipFile(pro_doc.value.path()) as word:
            doc=word.read('word/document.xml').decode()
            assert 'Synthetic fixture' in doc and 'uztaz-lab.vercel.app' not in doc
          snap['proBadge']=label(p('#aiLimit'));snap['outputOrder']=ctas(p('#aiOrder'))
          assert snap['outputOrder'][0]['target']=='t.me/grossmate'
          snap['proDraftRussian']=draft(p('.pro-note a')).startswith('Хочу подключить')
          snap['orderDraftRussian']=draft(p('#aiOrder')).startswith('Хочу заказать')
          assert snap['proDraftRussian'] and snap['orderDraftRussian']
        print(json.dumps(snap,ensure_ascii=False),flush=True)
      assert not errors,errors
      assert len(inbox['lead'])==3 and len(inbox['ai'])==2,(len(inbox['lead']),len(inbox['ai']))
      ctx.close()
    browser.close()
finally:server.shutdown();server.server_close()
print('PASS both locales, four pages, all lead/AI responses in-browser fixtures; no payment or external connection.')
