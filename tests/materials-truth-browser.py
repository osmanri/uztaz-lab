"""R05: rendered, bilingual promises versus a real prepared/virgin offline restart.
Run CHROME=/path/to/chromium python tests/materials-truth-browser.py in the site.
Uses a local HTTP origin, shipped service worker and a fake file provider; no live
accounts or user data. A small styled DOCX, its text preview and byte-exact
original give independent checks on the claim about simplified previews.
"""
import base64, hashlib, io, json, os, re, socket, tempfile, time, zipfile
from pathlib import Path
from runpy import run_path
from urllib.parse import urlsplit
from playwright.sync_api import Error, expect, sync_playwright

H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')))
P=run_path(str(Path(__file__).with_name('portable-offline-browser.py')))
WIDTHS=[int(i) for i in os.getenv('TEST_WIDTHS','320,390,768,1280,1366').split(',')]
NAME='R05-сабақ.docx'
LABEL='R05: Тексеру / демонстрация'
PASS='school-folder R05'
UID='r05-fixture'
TOKEN='synthetic-R05'
KEY='00000000-0000-4000-8000-000000000005_'+base64.urlsafe_b64encode(NAME.encode()).decode().rstrip('=')
OBSERVE=os.getenv('R05_BASELINE')=='1'

def docx():
    b=io.BytesIO()
    files={'[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
       '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
       'word/document.xml':'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:rPr><w:b/><w:color w:val="1166CC"/></w:rPr><w:t>'+LABEL+'</w:t></w:r></w:p><w:sectPr/></w:body></w:document>'}
    with zipfile.ZipFile(b,'w') as z:
        for n,d in files.items():z.writestr(zipfile.ZipInfo(n,date_time=(2026,1,1,0,0,0)),d)
    return b.getvalue()
DATA=docx()

def provider(c,o):
    seen=[]
    def route(r):
        req=r.request;path=urlsplit(req.url).path
        headers={'Access-Control-Allow-Origin':o,'Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':req.headers.get('access-control-request-headers','authorization,apikey,content-type,x-client-info')}
        if req.method=='OPTIONS':return r.fulfill(status=204,headers=headers)
        if req.headers.get('authorization')!='Bearer '+TOKEN:return r.fulfill(status=401,headers=headers,json={})
        if path=='/auth/v1/user':seen.append('verify');return r.fulfill(headers=headers,json={'id':UID})
        if path=='/storage/v1/object/list/teacher-files' and req.method=='POST' and req.post_data_json['prefix']==UID:
            seen.append('list');return r.fulfill(headers=headers,json=[dict(id='R05-file',name=KEY,created_at='2026-01-01T00:00:00Z',metadata={'size':len(DATA)})])
        if path=='/rest/v1/lesson_labels':return r.fulfill(headers=headers,json=[])
        if path.endswith('/teacher-files/'+UID+'/'+KEY):
            seen.append('docx');return r.fulfill(headers=headers,body=DATA,content_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document')
        return r.fulfill(status=404,headers=headers,json={})
    c.route('https://'+H['PROVIDER']+'/**',route)
    return seen

def link_help(p,link,lang,widths):
    docs=[]
    def document(r):
        if r.request.resource_type=='document' and urlsplit(r.url).path.rstrip('/')=='/help':docs.append(r)
    p.context.on('response',document)
    try:
        with p.context.expect_page() as pop:link.click()
    finally:p.context.remove_listener('response',document)
    h=pop.value;d=h.locator('#file-recovery')
    expect(d).to_have_attribute('open','')
    expect(d.locator('.lesson-'+lang).first).to_be_visible()
    assert h.evaluate('window.opener===null')
    if not h.evaluate('navigator.onLine'):
        assert any(r.from_service_worker and r.headers.get('server-timing')=='ul-saved' for r in docs), [(r.url,r.status) for r in docs]
    expect(h.locator('html')).to_have_attribute('lang',re.compile('^'+lang+'(-|$)'))
    layout(h,d.locator('summary'),widths)
    helptext=d.inner_text()
    faq=h.locator('details').filter(has=h.locator('summary',has_text=re.compile('Откроются ли файлы|Файлдар желісіз|файлы без сети|Файлдар интернетсіз',re.I))).last
    if faq.count() and not faq.evaluate('e=>e.open'):faq.locator('summary').click()
    faqtext=faq.inner_text() if faq.count() else ''
    with h.expect_event('close'):
        try:h.locator('#helpReturn button').press('Enter')
        except Error:
            if not h.is_closed():raise
    return helptext+'\n'+faqtext

def layout(p,control,widths):
    prior=p.viewport_size
    for width in widths:
        p.set_viewport_size({'width':width,'height':844});expect(control).to_be_visible()
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),('page overflow',width,p.url)
        b=control.bounding_box()
        assert b['x']>=-1 and b['width']>0 and b['x']+b['width']<=width+1,('clipped',width,b,p.url)
    if prior:p.set_viewport_size(prior)

def semantic(slot,text,lang):
    # Concepts, not full strings or snapshots. The behavior checks below do not read UI wording.
    ru=lang=='ru'
    p={
      'ready': ([r'сайт',r'без сети|офлайн|без интернета'], [r'сайт',r'желісіз|интернетсіз|офлайн']),
      'account': ([r'аккаунт|облач|мои файлы',r'интернет|сеть|онлайн'],[r'аккаунт|бұлт|файлдарым',r'интернет|желі|онлайн']),
      'archive':([r'\.ulab',r'парол',r'аккаунт|вход'],[r'\.ulab',r'құпиясөз',r'аккаунт|кіру|кірме']),
      'preview':([r'упрощ|без оформления|только текст|не сохраняет оформ',r'оригинал'],[r'жеңілдет|пішімсіз|рәсімдеу|тек мәтін|пішім.*сақталма|безендір',r'түпнұсқа']),
      'shared':([r'общ',r'выход|вый|выш',r'загрузк|скачан',r'удал'],[r'ортақ',r'шығ|шық',r'жүкт',r'өшір|жой|өшіру']),
    }[slot][0 if ru else 1]
    assert all(re.search(x,text,re.I) for x in p),(slot,lang,text,p)

def intro(p,lang,widths):
    q=p.locator
    layout(p,q('#tfFolder summary'),widths)
    q('#tfFolder summary').press('Enter')
    archive=q('#tfFolder').inner_text();q('#tfFolder summary').press('Enter')
    pre=q('#tfPanel').inner_text()
    q('[data-profile]:visible').first.click();exitnote=q('#pfLogout + p').inner_text()
    q('dialog.profile .profile-close').press('Enter')
    p.evaluate("location.hash='#guide'");guide=q('details.lf-guide')
    expect(guide).to_have_attribute('open','')
    layout(p,q('#ulDeviceGuide'),widths)
    shared=q('#ulDeviceGuide').inner_text()
    route=guide.get_by_role('button',name=re.compile('Через аккаунт|Аккаунт арқылы',re.I))
    route.click();steps=[]
    while True:
        s=guide.locator('[aria-live]');steps.append(s.inner_text())
        next=guide.get_by_role('button',name=re.compile('Далее|Келесі'))
        if not next.count():break
        next.press('Enter')
    h=link_help(p,q('#matTransfer a[href*="file-recovery"]'),lang,widths)
    p.evaluate("location.hash='#files'")
    return dict(exitNote=exitnote,guide=' '.join(steps),shared=shared,help=h,intro=pre,archive=archive,ready=q('#tfReady').inner_text())

def open_preview(p, button, device):
    # Put the file in view before a native tap. The site's smooth focus scroll
    # can otherwise move the button between Playwright's touch and browser click.
    if device < 700:
        button.evaluate("e=>e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})")
    P['activate'](button,device)
    expect(p.locator('#tfDialog')).to_be_visible()
    expect(p.locator('#tfBody pre')).to_have_text(LABEL)

def download(p,path):
    expect(p.locator('#tfDialog')).to_be_visible()
    with p.expect_download() as dl:p.locator('#tfDownload').press('Enter')
    assert dl.value.suggested_filename==NAME;dl.value.save_as(path);assert path.read_bytes()==DATA

def signin(p,url,storage):
    p.evaluate("([s,v])=>window[s].setItem('teacher-session',JSON.stringify(v))",[storage,dict(user=dict(id=UID),access_token=TOKEN,expires_at=int(time.time())+3600)])
    p.goto(url,wait_until='domcontentloaded');expect(p.locator('#tfList .tf-open')).to_have_text(re.compile(re.escape(NAME)))
    expect(p.locator('#tfActions button').first).to_be_enabled()
    assert p.evaluate('ULPrivate.verifiedId')==UID

def run(w,lang,device):
    with tempfile.TemporaryDirectory(prefix='r05-') as tmp:
        root=Path(tmp);ru=lang=='ru';prof=root/'known';e={}
        with H['serve']() as port:
            o='http://127.0.0.1:'+str(port);url=o+'/my/?lang='+lang
            c=H['open_ctx'](w,prof,lang,device,False)
            try:
                calls=provider(c,o);p=c.pages[0];p.goto(url,wait_until='domcontentloaded')
                warm=H['wait_prepared'](p);e.update(intro(p,lang,WIDTHS))
                signin(p,url+'&p=owner#files','localStorage')
                q=p.locator;q('#tfPanel').get_by_role('button',name='Проверить готовность' if ru else 'Дайындықты тексеру').click()
                expect(q('.lf-checklist li[data-copy-state]')).to_have_count(1)
                e['checklist']=q('.lf-checklist').locator('..').inner_text()
                q('#tfFolder summary').click()
                q('#tfChoices input').check();q('#tfKey').fill(PASS);q('#tfAgain').fill(PASS);q('#tfFolderForm button').click()
                with p.expect_download() as dl:q('#tfResult a[download]').click()
                archive=root/'lesson.ulab';dl.value.save_as(archive)
                assert {'verify','list','docx'}<=set(calls)
            finally:c.close()
            c=H['open_ctx'](w,root/'shared',lang,device,False)
            try:
                provider(c,o);p=c.pages[0];p.goto(o+'/robots.txt');signin(p,url+'&p=shared#files','sessionStorage')
                q=p.locator;e['sharedAccount']=q('#tfPanel').inner_text()
                open_preview(p,q('#tfList .tf-open'),device)
                assert not q('#tfBody pre b,#tfBody pre strong,#tfBody pre [style]').count()
                e['preview']=q('#tfBody').inner_text()+' '+q('#tfDownload').inner_text()
                saved=root/'saved-original.docx';download(p,saved);q('#tfClose').click()
                q('#tfPanel').get_by_role('button',name='Выйти' if ru else 'Шығу',exact=True).click()
                expect(q('#tfLogin')).to_be_visible();expect(q('#tfList .tf-open')).to_have_count(0)
                assert p.evaluate("!localStorage.getItem('teacher-session')&&!sessionStorage.getItem('teacher-session')")
                assert saved.read_bytes()==DATA and archive.is_file()
            finally:c.close()
        with socket.socket() as s:assert s.connect_ex(('127.0.0.1',port))!=0
        c=H['open_ctx'](w,prof,lang,device,True)
        try:
            p=c.pages[0];r=p.goto(url+'&p=cold#files',wait_until='domcontentloaded');q=p.locator
            assert r and r.from_service_worker and r.headers.get('server-timing')=='ul-saved'
            expect(q('#tfReady')).to_have_class(re.compile('tf-ready'));expect(q('#matOfflineNote')).to_be_visible()
            e['coldNote']=q('#matOfflineNote').inner_text()
            assert p.evaluate("!navigator.onLine && !ULPrivate.verifiedId && !!localStorage.getItem('teacher-session')")
            expect(q('#tfLogin')).to_be_hidden();expect(q('#tfList .tf-open')).to_have_count(0)
            layout(p,q('#matOfflineNote'),WIDTHS)
            layout(p,q('#tfReady'),WIDTHS)
            q('#tfFolder summary').press('Enter');q('#tfArchive').set_input_files(archive);q('#tfKey').fill(PASS)
            q('#tfFolderForm button').press('Enter');expect(q('#tfResult .tf-open')).to_have_text(NAME)
            open_preview(p,q('#tfResult .tf-open'),device)
            layout(p,q('#tfDownload'),WIDTHS)
            download(p,root/'cold-folder.docx');q('#tfClose').press('Enter')
            p.evaluate("location.hash='#guide'")
            e['coldHelp']=link_help(p,q('#matTransfer a[href*="file-recovery"]'),lang,WIDTHS)
        finally:c.close()
        P['virgin_offline'](w,root/'virgin',url+'&p=new#files',lang,device)
        if os.getenv('R05_EVIDENCE'):
            dest=Path(os.environ['R05_EVIDENCE']);dest.mkdir(parents=True,exist_ok=True);(dest/(lang+'-'+str(device)+'.json')).write_text(json.dumps(e,ensure_ascii=False,indent=2))
        semantic('ready',e['ready'],lang);semantic('archive',e['archive'],lang);semantic('preview',e['preview'],lang);semantic('shared',e['shared'],lang)
        if not OBSERVE:
            semantic('shared',e['sharedAccount'],lang)
            for k in ('help','coldHelp'):
                for fact in ('ready','archive','preview'):semantic(fact,e[k],lang)
            for fact in ('ready','account','preview'):semantic(fact,e['checklist'],lang)
            assert re.search(r'скачан|загрузк' if ru else r'жүкт',e['exitNote'],re.I),e['exitNote']
            for k in ('ready','coldNote','intro','guide','help','coldHelp'):semantic('account',e[k],lang)
            # Original, demonstrated contradictions: first-login-only and account-copy cold promises.
            forbidden=r'для первого входа|без сети откройте «мои материалы»|открывайте их в том же браузере' if ru else r'алғашқы кіруге|желісіз сол браузерде «менің материалдарым»|сол браузерде ашыңыз'
            for k in ('intro','guide','help','coldHelp'):assert not re.search(forbidden,e[k],re.I),(k,e[k])
        print('PASS R05',lang,'device',device,'widths',WIDTHS,'SW',warm['version'],'cold shell + account lock / virgin no app / portable independent / preview vs exact DOCX / logout retains download','DOCX sha256',hashlib.sha256(DATA).hexdigest(),flush=True)

if __name__=='__main__':
    with sync_playwright() as w:
        for lang in os.getenv('TEST_LANGS','ru,kk').split(','):
            for device in map(int,os.getenv('TEST_DEVICES','390,1280').split(',')):run(w,lang,device)
