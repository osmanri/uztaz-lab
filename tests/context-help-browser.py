"""U08 actual popup/return from 3 local cases. No real teacher, account, attachment or AI service."""
import os,socket,tempfile
from functools import partial
from pathlib import Path
from threading import Thread
from runpy import run_path
from urllib.parse import urlsplit
from playwright.sync_api import Error,expect,sync_playwright
D=run_path(str(Path(__file__).with_name('failure-recovery-browser.py')))
R=run_path(str(Path(__file__).with_name('file-rows-browser.py')))
H,T=D['H'],D['T']

def verify(c,o,s,lang,w,cold):
    p=c.pages[0];p.set_default_timeout(10000);q=p.locator;ru=lang=='ru'
    phase='u08-cold' if cold else 'u08-warm';fragment='?lang='+lang+'&case='+phase
    go=lambda path:p.goto(o+path,wait_until='domcontentloaded')
    r=go('/ai/'+fragment)
    if cold:assert r.from_service_worker and r.headers.get('server-timing')=='ul-saved'
    else:T['wait_for_cache'](p,['/ai/','/my/','/for-teachers/app/','/help/','/contacts/'])
    def help(link,topic):
        with c.expect_page() as pop:link.click()
        h=pop.value;h.set_default_timeout(8000);detail=h.locator('#'+topic)
        expect(detail).to_have_attribute('open','');expect(detail.locator('p .lesson-'+lang)).to_be_visible()
        assert urlsplit(h.url).fragment==topic and h.evaluate('window.opener===null')
        assert h.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        with h.expect_event('close'):
            try:h.locator('#helpReturn button').press('Enter')
            except Error:
                if not h.is_closed():raise  # the window can close before Chromium sends key-up
        p.bring_to_front()
    q('[name=subject]').fill('Informatics');q('#aiTopic').fill(D['SOURCE']);q('#aiNotes').fill(D['NOTE'])
    before=len(s.posts);s.reply=429;q('#aiGo').click()
    expect(q('#aiDiagnosis')).to_contain_text(('Нет сети' if ru else 'Интернет жоқ') if cold else ('Сервис занят' if ru else 'Сервис бос емес'))
    help(q('#aiIssue a[href*="#ai-recovery"]'),'ai-recovery')
    expect(q('#aiTopic')).to_have_value(D['SOURCE']);expect(q('#aiNotes')).to_have_value(D['NOTE']);assert len(s.posts)==before+(0 if cold else 1)
    go('/for-teachers/app/'+fragment);box=q('#catalogSearchInput');box.fill(D['QUERY'])
    help(q('#catalogEmptyState a[href*="search-recovery"]'),'search-recovery')
    expect(box).to_have_value(D['QUERY']);expect(q('#catalogEmptyResetBtn')).to_be_visible()
    go('/my/'+fragment)
    if not cold:R['seed'](p,False);p.reload(wait_until='domcontentloaded')
    expect(q('#tfList .tf-item')).to_have_count(7);search=q('#tfSearch');search.fill('Без плана');expect(q('#tfList .tf-item')).to_have_count(1)
    help(q('#missingCopyHelp a'),'file-recovery');expect(search).to_have_value('Без плана')
    go('/my/'+fragment+'#guide');help(q('#matTransfer a[href*="file-recovery"]'),'file-recovery')
    expect(q('details.lf-guide')).to_have_attribute('open','')
    go('/contacts/'+fragment);q('main a[href="/help/#quick-help"]').click()
    expect(q('#quick-help-title')).to_be_visible();expect(q('#helpReturn')).to_be_hidden()
    print('PASS U08',lang,w,'closed origin' if cold else 'warm','3 contextual returns with original draft, exact catalog and library searches; device guide; contacts points to help not sales',flush=True)

def run(w,lang,width):
    with tempfile.TemporaryDirectory() as pf:
        s=H['Server'](('127.0.0.1',0),partial(D['Fixture'],directory=str(H['ROOT'])));s.posts=[]
        th=Thread(target=s.serve_forever,daemon=True);th.start();o=f'http://127.0.0.1:{s.server_port}'
        try:
            c=H['open_ctx'](w,pf,lang,width,False)
            try:verify(c,o,s,lang,width,False)
            finally:c.close()
        finally:s.shutdown();s.server_close();th.join()
        with socket.socket() as sock:assert sock.connect_ex(('127.0.0.1',s.server_port))!=0
        c=H['open_ctx'](w,pf,lang,width,True)
        try:verify(c,o,s,lang,width,True)
        finally:c.close()
if __name__=='__main__':
    with sync_playwright() as w:
        for lang in ('ru','kk'):
            for width in map(int,os.environ.get('TEST_WIDTHS','390,1280').split(',')):run(w,lang,width)
