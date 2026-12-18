"""Q05c synthetic local economic-game save states; no real account or server."""
from functools import partial
from pathlib import Path
from runpy import run_path
from threading import Thread
import json,socket,tempfile
from playwright.sync_api import sync_playwright,expect
H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')))
T=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
def verify(c,o,l,cold):
    p=c.pages[0];logs=[];p.on('dialog',lambda d:(logs.append(d.message),d.accept()))
    route='/app/economic-simulator.html';resp=p.goto(o+route+'?lang='+l+'&q05state='+str(cold))
    if cold:assert resp.from_service_worker and resp.headers.get('server-timing')=='ul-saved'
    else:T['wait_for_cache'](p,[route])
    action=lambda name:p.locator('button[onclick="'+name+'()"]:visible').first
    key='economicSimulatorSave';kk=l=='kk'
    p.evaluate('k=>window.ULPrivate.local.removeItem(k)',key)
    action('loadGame').press('Enter');assert logs.pop()==('Сақталған ойын табылмады.' if kk else 'Сохранённая игра не найдена.'),l
    assert p.evaluate('k=>window.ULPrivate.local.getItem(k)',key) is None
    action('startNewGame').press('Enter')
    p.locator('#econExpenseInput').fill('1937');p.locator('#econExpenseInput').press('Enter')
    action('saveGame').press('Enter')
    expect(p.locator('#notifications-list')).to_contain_text('Ойын сақталды' if kk else 'Игра сохранена')
    raw=p.evaluate('k=>window.ULPrivate.local.getItem(k)',key);assert json.loads(raw)['baseMonthlyExpense']==1937
    action('showMainMenu').press('Enter');p.evaluate('k=>window.ULPrivate.local.setItem(k,"?Книга Әғқңөұүһі")',key)
    action('loadGame').press('Enter');assert logs.pop()==('Ойынды жүктеу мүмкін болмады. Сақталған нұсқа өзгерген жоқ.' if kk else 'Не удалось загрузить игру. Сохранённая версия не изменена.')
    assert p.evaluate('k=>window.ULPrivate.local.getItem(k)',key)=='?Книга Әғқңөұүһі'
    p.evaluate('([k,s])=>window.ULPrivate.local.setItem(k,s)',[key,raw]);action('loadGame').press('Enter')
    expect(p.locator('#econExpenseInput')).to_have_value('1937')
    expect(p.locator('#notifications-list')).to_contain_text('Ойын жүктелді' if kk else 'Игра загружена')
    p.locator('#econExpenseInput').fill('2006');p.locator('#econExpenseInput').press('Enter')
    p.evaluate("""k=>{const save=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key.endsWith(':local:'+k))throw new DOMException('Fixture','QuotaExceededError');return save.call(this,key,value);};}""",key)
    action('saveGame').press('Enter');assert logs.pop()==('Ойынды сақтау мүмкін болмады. Ойын әлі ашық.' if kk else 'Не удалось сохранить игру. Игра остаётся открытой.')
    expect(p.locator('#econExpenseInput')).to_have_value('2006');assert p.evaluate('k=>window.ULPrivate.local.getItem(k)',key)==raw and not logs
    print('PASS Q05c',l,'closed origin' if cold else 'warm','missing, saved, corrupt, restored, denied; material unchanged')
def run(w,l):
    with tempfile.TemporaryDirectory() as pf:
        s=H['Server'](('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])));th=Thread(target=s.serve_forever,daemon=True);th.start();o=f'http://127.0.0.1:{s.server_port}'
        try:
            c=H['open_ctx'](w,pf,l,390,False)
            try:verify(c,o,l,False)
            finally:c.close()
        finally:s.shutdown();s.server_close();th.join()
        with socket.socket() as sk:assert sk.connect_ex(('127.0.0.1',s.server_port))!=0
        c=H['open_ctx'](w,pf,l,390,True)
        try:verify(c,o,l,True)
        finally:c.close()
if __name__=='__main__':
    with sync_playwright() as w:
        for l in ('ru','kk'):run(w,l)
