"""Q05 localized native accessibility, dynamic status/error and a real copied quiz score. No external shares."""
import base64,json,os,re,socket,tempfile
from functools import partial
from pathlib import Path
from threading import Thread
from runpy import run_path
from playwright.sync_api import expect,sync_playwright
H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')))
T=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
Q='Книга Ә Ғ Қ Ң Ө Ұ Ү Һ І';TITLE='−7,5 °C + ½'
def check(c,o,lang,cold):
    p=c.pages[0];q=p.locator;kk=lang=='kk'
    def go(path,fragment=''):
        r=p.goto(o+path+'?lang='+lang+'&phase='+('cold' if cold else 'warm')+fragment,wait_until='domcontentloaded')
        if cold:assert r.from_service_worker and r.headers.get('server-timing')=='ul-saved'
        else:T['wait_for_cache'](p,[path])
    go('/app/math-examples.html')
    for i,s in enumerate(('minA','maxA','minB','maxB')):
        expect(q('#'+s+'Input')).to_have_accessible_name((['Бірінші санның ең кіші мәні','Бірінші санның ең үлкен мәні','Екінші санның ең кіші мәні','Екінші санның ең үлкен мәні'] if kk else ['Минимум первого числа','Максимум первого числа','Минимум второго числа','Максимум второго числа'])[i])
    go('/app/kazakhstan-map.html');fav=q('#btnToggleFavorite');expect(q('#btnSoundToggle')).to_have_accessible_name('Дыбыс' if kk else 'Звук');q('#regionChooser').select_option('mangystau');q('#btnOpenRegionCard').press('Enter');expect(fav).to_have_accessible_name(re.compile('Таңдаулылар' if kk else 'избранно',re.I))
    old=fav.get_attribute('aria-pressed');fav.press('Enter');expect(fav).to_have_attribute('aria-pressed','false' if old=='true' else 'true')
    expect(q('#toastMsg')).to_contain_text('Таңдаулылар' if kk else 'избранно')
    for payload,expectText in [(b'not json','JSON файлын оқу мүмкін болмады.' if kk else 'Ошибка чтения JSON файла'),(b'{}','JSON файлының құрылымы дұрыс емес.' if kk else 'Некорректная структура файла JSON!')]:
        q('#importCustomQuizInput').set_input_files({'name':'synthetic.json','mimeType':'application/json','buffer':payload});expect(q('#toastMsg')).to_have_text(expectText)
    q('#btnCloseRegionCard').press('Enter');q('#mapSearchInput').fill('Строка Ә Ғ Қ Ң Ө Ұ Ү Һ І');expect(q('#mapSearchInput')).to_have_value('Строка Ә Ғ Қ Ң Ө Ұ Ү Һ І')
    go('/app/word-match.html');expect(q('[data-mode=drag]')).to_have_accessible_name('🖐️ Сүйреп апару' if kk else '🖐️ Перетаскивание')
    go('/app/adaptive-reader.html');expect(q('#btnToggleBionic')).to_have_accessible_name('Сөз басын қалыңдату' if kk else 'Бионик-акцент')
    go('/play/','#d='+base64.urlsafe_b64encode(json.dumps({'t':TITLE,'q':[{'q':Q,'o':['x','y'],'c':0}]}).encode()).decode().rstrip('='))
    q('#plStart').press('Enter');expect(q('.pl-q')).to_have_text(Q);q('[data-k="1"]').press('Enter');q('#plNext').press('Enter')
    c.grant_permissions(['clipboard-read','clipboard-write'],origin=o);q('#plCopy').click()
    expectScore=('0 / 1' if kk else '0 из 1')+' (0%) — «'+TITLE+'»'
    assert p.evaluate('navigator.clipboard.readText()')==expectScore;assert q('#plCard a[href^="https://wa.me"]').evaluate("e=>new URL(e.href).searchParams.get('text')")==expectScore
    print('PASS Q05',lang,'cold' if cold else 'warm','AX ranges, stateful favourite, both JSON errors, exact pupil fields/formula/title, clipboard and unvisited share text',flush=True)
def run(w,lang):
    with tempfile.TemporaryDirectory() as pf:
        srv=H['Server'](('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])));th=Thread(target=srv.serve_forever,daemon=True);th.start();o=f'http://127.0.0.1:{srv.server_port}'
        try:
            c=H['open_ctx'](w,pf,lang,390,False)
            try:check(c,o,lang,False)
            finally:c.close()
        finally:srv.shutdown();srv.server_close();th.join()
        with socket.socket() as s:assert s.connect_ex(('127.0.0.1',srv.server_port))!=0
        c=H['open_ctx'](w,pf,lang,390,True)
        try:check(c,o,lang,True)
        finally:c.close()
if __name__=='__main__':
    with sync_playwright() as w:
        for lang in ('ru','kk'):run(w,lang)
