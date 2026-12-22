"""The universal teacher tools end to end, plus the helper button of the /app tools. The microphone is Chromium's fake beep,
speech recognition is replaced by a stand-in: a real microphone and Google's or Microsoft's service are not checked here.
CHROME=/path/to/chromium python tests/universal-tools-browser.py [make cards lesson after files mic helper look]
"""
import atexit,io,json,os,re,struct,subprocess,sys,zlib
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
sys.stdout.reconfigure(encoding='utf-8')
ROOT=Path(__file__).resolve().parents[1];SHOTS=os.environ.get('SHOTS')
server=subprocess.Popen(['node',str(ROOT/'tests/drop-server.mjs')],stdout=subprocess.PIPE,text=True);atexit.register(server.kill)
URL='http://127.0.0.1:'+server.stdout.readline().strip()
PATHS=['/kit','/variants','/chain','/seating','/photo-pdf','/recall','/ask','/pace','/captions','/noise','/reading','/notebooks','/missed','/awards']
NAMES='Аида А.\nБолат К.\nВера С.\nГали Д.\nДана Е.\nЕркин Ж.\nЖанна З.\nЗарина И.'
def shot(p,n,full=True):
    if SHOTS:p.screenshot(path=str(Path(SHOTS)/(n+'.png')),full_page=full)
def page(b,w=1280,h=800,lang='ru',**k):
    c=b.new_context(viewport={'width':w,'height':h},service_workers='block',**k)
    c.add_init_script(f"try{{localStorage.setItem('ul_lang','{lang}')}}catch{{}};window.print=()=>{{parent.printed=(parent.printed||0)+1}}")
    c.route(lambda u:not u.startswith(URL),lambda r:r.abort())
    p=c.new_page();p.errors=[];p.on('pageerror',lambda e:p.errors.append(str(e)));p.on('dialog',lambda d:d.accept());return p
def clean(p):
    assert not p.errors,(p.url,p.errors);assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),p.url+' horizontal scroll'
def press(p,t,**k):p.get_by_role('button',name=t,exact=k.pop('exact',True),**k).click()
def printed(p,n=1):p.wait_for_function(f'window.printed==={n}');return p.frame_locator('#kitPrint')
def people(p):
    d=p.locator('details').filter(has_text='Список класса').first
    if d.count() and not d.evaluate('e=>e.open'):d.locator('summary').click()
    p.get_by_label('Список класса').fill(NAMES)
def png(w,h):
    rows=b''.join(b'\0'+b''.join(struct.pack('3B',*([(40,40,60) if y%24<4 and 20<x<w-20 and x%11<7 else (110+x*110//w,)*3][0])) for x in range(w)) for y in range(h))
    c=lambda t,d:struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d));return b'\x89PNG\r\n\x1a\n'+c(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+c(b'IDAT',zlib.compress(rows))+c(b'IEND',b'')

def make(b):
    p=page(b);p.goto(URL+'/variants');p.get_by_label('Текст задачи 1').fill('В 6 коробках по 12 карандашей. Сколько всего?')
    press(p,'A = 6');press(p,'×');press(p,'B = 12');expect(p.get_by_text('Для вашей задачи ответ: 72')).to_be_visible()
    press(p,'Сделать варианты');expect(p.get_by_text('Готово: 25 вариантов')).to_be_visible();shot(p,'variants');clean(p)
    press(p,'Печать для класса');f=printed(p);f.locator('section').first.wait_for();assert f.locator('section').count()==25
    texts=f.locator('li').all_inner_texts();assert len(set(texts))==25
    press(p,'Печать ответов');f=printed(p,2);f.locator('table').wait_for();keys=[int(x) for x in f.locator('td:nth-child(2)').all_inner_texts()]
    assert keys==[int(a)*int(c) for a,c in (re.findall(r'\d+',t) for t in texts)]
    p.reload();expect(p.get_by_label('Текст задачи 1')).to_have_value(re.compile('карандашей'))
    p.goto(URL+'/seating');people(p);expect(p.locator('.seat-grid')).to_be_visible(timeout=4000)
    p.get_by_label('Сидит впереди').select_option('Вера С.');p.get_by_label('Не рядом 1').select_option('Аида А.');p.get_by_label('Не рядом 2').select_option('Болат К.')
    press(p,'Рассадить');expect(p.get_by_text('Все правила соблюдены')).to_be_visible()
    seats=p.locator('.seat-desk button');a,z=seats.nth(0).inner_text(),seats.nth(7).inner_text();seats.nth(0).click();seats.nth(7).click();assert [seats.nth(0).inner_text(),seats.nth(7).inner_text()]==[z,a]
    assert sorted(t for t in seats.all_inner_texts() if t!='·')==NAMES.split('\n');shot(p,'seating');clean(p);press(p,'Распечатать');printed(p)

def cards(b):
    p=page(b);p.goto(URL+'/chain');press(p,'Пример');expect(p.get_by_text('Карточек: 8')).to_be_visible();shot(p,'chain')
    press(p,'Распечатать карточки');f=printed(p);f.locator('main div').first.wait_for();assert f.locator('main div').count()==8
    press(p,'Найди пару');expect(p.get_by_text('Карточек: 16')).to_be_visible();press(p,'Домино');clean(p)
    p.get_by_label('Пары: вопрос').fill('a = 1\nb = 1\nошибка');expect(p.get_by_text('Не вижу пару в строке 3')).to_be_visible();expect(p.get_by_text('Ответ повторяется')).to_be_visible()
    p.goto(URL+'/recall');p.get_by_label('Класс и предмет').fill('7А');p.get_by_label('Вопрос = ответ').fill('Столица? = Астана\nРека? = Есиль');press(p,'Добавить')
    expect(p.get_by_text('Добавлено: 2')).to_be_visible();expect(p.get_by_text('На сегодня вопросов нет')).to_be_visible()
    p.clock.install();p.clock.set_fixed_time(__import__('datetime').datetime.now()+__import__('datetime').timedelta(days=1));p.reload()
    expect(p.get_by_text('Сегодня спросить: 2')).to_be_visible();press(p,'Начать повторение');assert not p.locator('.big-a').is_visible()
    press(p,'Показать ответ');expect(p.locator('.big-a')).to_have_text('Астана');shot(p,'recall-board',False);press(p,'Помнят');press(p,'Показать ответ');press(p,'Забыли')
    p.clock.run_for(2000);expect(p.get_by_text('На сегодня вопросов нет')).to_be_visible();clean(p)

def lesson(b):
    p=page(b);p.goto(URL+'/ask');people(p);press(p,'Кого спросить?');seen=[]
    for i in range(8):
        go=p.get_by_role('button',name='Ответил',exact=True);go.wait_for();seen.append(p.locator('.big-name').inner_text())
        if not i:shot(p,'ask-board',False)
        go.click();go.wait_for(state='detached')
    assert sorted(seen)==NAMES.split('\n'),seen
    p.get_by_role('button',name='Ответил',exact=True).wait_for();press(p,'Закрыть');expect(p.locator('td[data-kind=bad]')).to_have_count(0);shot(p,'ask');clean(p)
    p=page(b);p.clock.install();p.goto(URL+'/pace');expect(p.get_by_text('Всего: 45 мин')).to_be_visible();press(p,'Начать урок');end=re.search(r'\d\d:\d\d',p.locator('.pace-after').inner_text())[0]
    expect(p.locator('.pace-clock')).to_have_text('5:00');p.clock.run_for(8*60000);expect(p.get_by_text('Пора переходить дальше')).to_be_visible();expect(p.locator('.pace-clock')).to_have_text('+3:00');shot(p,'pace-board',False)
    press(p,'Дальше');t=p.locator('.pace-clock').inner_text();assert t.startswith('11:0'),t
    p.reload();press(p,'Вернуться на экран');expect(p.locator('.big-q')).to_have_text('Новая тема');assert end in p.locator('.pace-after').inner_text();clean(p)

def after(b):
    p=page(b);p.clock.install();p.goto(URL+'/reading');people(p);p.get_by_label('Текст',exact=True).fill(' '.join(f'слово{i}' for i in range(120)));press(p,'Аида А.')
    press(p,'Старт');w=p.locator('.read-text button');w.nth(3).click();w.nth(9).click();w.nth(9).click();w.nth(12).click();shot(p,'reading-live')
    p.clock.run_for(60500);expect(p.get_by_text('Нажмите последнее прочитанное слово')).to_be_visible();w.nth(81).click()
    expect(p.locator('.qr-sum')).to_contain_text('80');expect(p.locator('.qr-sum')).to_contain_text('98%');press(p,'Следующий ученик');expect(p.locator('.kit-table')).to_contain_text('80');clean(p)
    p=page(b);p.goto(URL+'/notebooks');people(p);p.get_by_role('button',name='Вычисления').first.wait_for();k=lambda t:p.locator('.note-kind button:first-child').filter(has_text=t)
    k('Вычисления').click();k('Вычисления').click();k('Чертёж').click();press(p,'Убрать: Чертёж');press(p,'Следующая тетрадь');k('Вычисления').click();press(p,'Назад')
    expect(k('Вычисления')).to_contain_text('2');expect(p.locator('.note-top')).to_have_count(1);expect(p.locator('.note-top')).to_contain_text('Аида А., Болат К.');shot(p,'notebooks')
    press(p,'Печать полосок в тетради');f=printed(p);f.locator('section').first.wait_for();assert f.locator('section').count()==2;clean(p)
    p=page(b);p.goto(URL+'/missed');people(p);press(p,'Записать');expect(p.get_by_text('Нажмите на имена')).to_be_visible();press(p,'Вера С.');p.get_by_label('Тема').fill('Дроби');p.get_by_label('Задание на дом').fill('№ 7');press(p,'Записать')
    expect(p.get_by_text('Нужно догнать: 1')).to_be_visible();p.locator('.miss-one summary').click();expect(p.locator('.miss-text')).to_contain_text('Тема: Дроби');assert '%D0%94%D1%80%D0%BE%D0%B1%D0%B8' in p.locator('.kit-wa').get_attribute('href');shot(p,'missed')
    p.reload();p.locator('.miss-one summary').click();press(p,'Передано');expect(p.locator('.miss-one')).to_have_count(0);clean(p)

def files(b):
    p=page(b);p.goto(URL+'/awards');people(p);p.get_by_label('За что').fill('за победу <b>в игре</b>');expect(p.get_by_text('Будет листов: 8')).to_be_visible();expect(p.frame_locator('.award-view').locator('.t')).to_have_text('за победу <b>в игре</b>');shot(p,'awards')
    press(p,'Печать или PDF для всех');f=printed(p);f.locator('section').first.wait_for();assert f.locator('section').count()==8;clean(p)
    html=p.locator('#kitPrint').get_attribute('srcdoc');q=page(b);q.set_content(html);n=q.pdf(prefer_css_page_size=True,print_background=True);assert len(re.findall(rb'/Type\s*/Page\b',n))==8,'one sheet for each pupil';q.context.close()
    p.goto(URL+'/photo-pdf');pic=lambda n,w,h:{'name':n,'mimeType':'image/png','buffer':png(w,h)}
    p.locator('input[type=file]').first.set_input_files([pic('1.png',300,420),pic('2.png',420,300),{'name':'bad.png','mimeType':'image/png','buffer':b'no'}])
    expect(p.get_by_text('Страниц: 2')).to_be_visible(timeout=15000);expect(p.get_by_text('Не удалось открыть: bad.png')).to_be_visible();shot(p,'photo-pdf')
    p.get_by_role('button',name='Повернуть 1').click();expect(p.get_by_role('button',name='Скачать PDF')).to_be_enabled()
    with p.expect_download() as d:press(p,'Скачать PDF')
    data=Path(d.value.path()).read_bytes();assert data[:5]==b'%PDF-' and data.count(b'/DCTDecode')==2 and data.count(b'MediaBox[0 0 842 595]')==2,'turned page';assert d.value.suggested_filename.endswith('.pdf')
    if SHOTS:(Path(SHOTS)/'photo.pdf').write_bytes(data)
    clean(p)

def mic(b):
    p=page(b);p.goto(URL+'/noise');press(p,'Включить шумомер');expect(p.locator('.noise-quiet')).to_contain_text('Тишина держится');p.wait_for_function("+document.querySelector('.noise-ring').style.getPropertyValue('--v')>.56");shot(p,'noise-board',False);press(p,'Закрыть');clean(p)
    p=page(b);p.add_init_script("navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException('','NotAllowedError'))");p.goto(URL+'/noise');press(p,'Включить шумомер');expect(p.get_by_text('Микрофон недоступен')).to_be_visible();clean(p)
    p=page(b);p.add_init_script("""window.SpeechRecognition=window.webkitSpeechRecognition=class{start(){window.starts=(window.starts||0)+1;window.rec=this}abort(){window.stopped=1}}""");p.goto(URL+'/captions');press(p,'Понятно, начать')
    say="(t,f)=>{const r=[Object.assign([{transcript:t}],{isFinal:f})];rec.onresult({resultIndex:0,results:r})}"
    p.evaluate(f"({say})('сегодня новая',false)");expect(p.locator('.cap-now')).to_have_text('сегодня новая ');p.evaluate(f"({say})('сегодня новая тема',true)");expect(p.locator('.cap-old')).to_have_text('Сегодня новая тема');shot(p,'captions-board',False)
    p.evaluate('rec.onend()');p.wait_for_function('starts===2');press(p,'Закрыть');expect(p.locator('.cap-text')).to_contain_text('Сегодня новая тема');assert p.evaluate('stopped')==1;clean(p)

def helper(b):
    p=page(b);p.goto(URL+'/app/randomizer.html');h=p.get_by_role('button',name='Помощник урока');h.click();press(p,'Вставить список класса');p.get_by_label('Список класса',exact=True).fill(NAMES);press(p,'Вставить')
    expect(p.locator('#groupParticipantsInput')).to_have_value(NAMES);h.click();press(p,'Открыть на телефонах учеников');expect(p.locator('.tp-code canvas[role=img]')).to_be_visible();shot(p,'helper-qr',False)
    p.keyboard.press('Escape');expect(p.locator(".tp-code")).to_have_count(0);h.click();press(p,"1 мин");expect(p.locator('.tp-clock')).to_have_text(re.compile(r'0:5\d|1:00'));p.locator('.tp-clock').click();expect(p.locator('.tp-clock')).to_be_hidden()
    h.click();p.locator('.tp-panel').get_by_role('button',name='На весь экран').click();p.wait_for_function('!!document.fullscreenElement');expect(h).to_be_visible();clean(p)
    q=page(b);q.goto(URL+'/app/spinner.html?embed=1');q.wait_for_timeout(400);assert q.locator('.tp-root').count()==0
    q=page(b,390,844,'kk');q.goto(URL+'/app/periodic-table.html');q.get_by_role('button',name='Сабақ көмекшісі').click();expect(q.get_by_text('Толық экран',exact=True)).to_be_visible();shot(q,'helper-phone-kk',False);clean(q)

def look(b):
    for w,h,lang in ((390,844,'kk'),(1366,768,'ru')):
        p=page(b,w,h,lang)
        for x in PATHS:
            p.goto(URL+x);p.locator('.kit-app .kit-card:visible').first.wait_for();clean(p);shot(p,f'look-{x[1:]}-{w}')
            small=p.evaluate("""()=>[...document.querySelectorAll('.kit-app :is(button,a,input:not([type=checkbox],[type=range]),select)')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&Math.min(r.width,r.height)<40}).map(e=>e.outerHTML.slice(0,90))""");assert not small,(x,small)
            if lang=='kk':
                t=p.locator('#mainContent').inner_text();assert not re.search(r'\b(Список|Нажмите|Скачать|Печать|Добавить|Выберите|ученик)\b',t),(x,t[:400])
    p=page(b);p.goto(URL+'/kit');links=[a.get_attribute('href') for a in p.locator('.set-grid a').all()];assert len(set(links))==18
    for l in links:assert p.request.get(URL+l).ok,l
    p.goto(URL+'/');expect(p.locator('.td-new a')).to_have_count(8);shot(p,'home-new')

ALL=dict(make=make,cards=cards,lesson=lesson,after=after,files=files,mic=mic,helper=helper,look=look)
with sync_playwright() as w:
    b=w.chromium.launch(executable_path=os.environ.get('CHROME') or None,args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    for n in sys.argv[1:] or ALL:ALL[n](b);print('PASS',n,flush=True)
    b.close()
