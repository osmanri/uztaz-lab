"""The five teacher pages end to end: /poll /quarter /parents /two-classes /homework, laptop and phone, RU and KK.
The poll uses the printed card drawings, turned and seen at an angle, as the picture of Chromium's fake camera;
a real camera, print-out and classroom are not checked here.
CHROME=/path/to/chromium python tests/teacher-tools-browser.py [poll quarter parents duo homework look]
"""
from pathlib import Path
import atexit,json,os,re,subprocess,sys,tempfile
from playwright.sync_api import sync_playwright,expect
sys.stdout.reconfigure(encoding='utf-8')
ROOT=Path(__file__).resolve().parents[1]
SHOTS=os.environ.get('SHOTS')
server=subprocess.Popen(['node',str(ROOT/'tests/drop-server.mjs')],stdout=subprocess.PIPE,text=True)
atexit.register(server.kill)
URL='http://127.0.0.1:'+server.stdout.readline().strip()
def shot(p,name,full=True):
    if SHOTS:p.screenshot(path=str(Path(SHOTS)/(name+'.png')),full_page=full)
def page(b,width=1280,height=800,lang='ru',**k):
    c=b.new_context(viewport={'width':width,'height':height},service_workers='block',**k)
    c.add_init_script(f"try{{localStorage.setItem('ul_lang','{lang}')}}catch{{}}")
    c.route(lambda u:not u.startswith(URL),lambda r:r.abort())
    p=c.new_page();p.errors=[]
    p.on('pageerror',lambda e:p.errors.append(str(e)));p.on('dialog',lambda d:d.accept())
    return p
def clean(p):
    assert not p.errors,p.errors
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),'horizontal scroll'
def prints(p):
    """Keeps the sheet instead of opening the system dialog"""
    p.context.add_init_script("window.print=()=>{parent.printed=(parent.printed||0)+1}")

def poll(w):
    pupils=18;turns={i:(i*7)%4 for i in range(1,pupils+1)}
    b=w.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    p=page(b,1280,720);p.goto(URL+'/poll')
    svgs=p.evaluate("""async n=>{const m=await import('/assets/js/marker.js?v=1');return Array.from({length:n},(_,i)=>m.cardSvg(i+1))}""",pupils)
    cards=''.join(f'<div style="position:absolute;left:{40+(i-1)%6*205}px;top:{30+(i-1)//6*225}px;width:{120+(i%4)*14}px;filter:blur(.5px);transform:perspective(500px) rotateY({(i%5-2)*13}deg) rotateX({(i%3-1)*14}deg) rotate({(i%7-3)*5}deg) rotate({turns[i]*90}deg)">{s}</div>' for i,s in enumerate(svgs,1))
    q=page(b,1280,720);q.goto(URL+'/404.html');q.set_content(f'<body style="margin:0;background:linear-gradient(90deg,#6d6a63,#b9b3a6 60%,#ece7dc)">{cards}')
    film=Path(tempfile.mkdtemp())/'class.mjpeg';film.write_bytes(q.screenshot(type='jpeg',quality=80)*4)
    if SHOTS:q.screenshot(path=str(Path(SHOTS)/'poll-class.png'))
    b.close()
    b=w.chromium.launch(executable_path=os.environ.get('CHROME') or None,args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+str(film)])
    p=page(b,390,844,'ru');prints(p);p.goto(URL+'/poll');clean(p);shot(p,'poll-phone-start')
    n=p.get_by_label('Сколько учеников');n.fill('20');n.press('Tab')
    p.get_by_role('button',name='Печать: 2 на листе').click()
    p.wait_for_function('window.printed===1');assert p.frame_locator('#kitPrint').locator('svg').count()==20
    p.get_by_label('Верный ответ').select_option('B')
    p.get_by_role('button',name='Открыть камеру').click()
    p.get_by_text(f'Ответили {pupils} из 20').wait_for(timeout=20000);shot(p,'poll-phone-live',False)
    p.get_by_role('button',name='Показать результат').click()
    want={i:'ABCD'[(4-t)%4] for i,t in turns.items()}
    got=p.evaluate("()=>{for(const s of [localStorage,sessionStorage])for(const k of Object.keys(s))if(k.endsWith('ul_poll'))return JSON.parse(s.getItem(k)).qs[0].got}")
    assert {int(k):v for k,v in got.items()}==want,got
    expect(p.locator('.poll-stage')).to_contain_text('Нет ответа: № 19, 20');clean(p);shot(p,'poll-phone-result')
    p.get_by_role('button',name='Новый вопрос').click();expect(p.locator('h2').first).to_have_text('Вопрос 2 / 2')
    p.reload();expect(p.locator('h2').first).to_have_text('Вопрос 2 / 2');clean(p);b.close()
    # The teacher refuses the camera: a plain sentence and a way to try again
    b=w.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    p=page(b,1280,800,'kk');p.add_init_script("navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException('','NotAllowedError'))")
    p.goto(URL+'/poll');p.get_by_role('button',name='Камераны ашу').click()
    expect(p.locator('.kit-bad')).to_contain_text('Камера қолжетімсіз');expect(p.get_by_role('button',name='Камераны ашу')).to_be_visible();clean(p);shot(p,'poll-pc-kk');b.close()

def quarter(w):
    b=w.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    p=page(b);p.goto(URL+'/quarter');clean(p)
    p.get_by_label('Ученик, 1').click()
    p.evaluate("""()=>{const d=new DataTransfer();d.setData('text','Аида\\t8\\t15\\t14\\t\\nБолат\\t5\\t8\\t7\\t12\\nВера\\t9 10 9\\t19\\t18\\t28\\nГали\\t11\\t1\\t1\\t1\\nДана\\t8\\t14\\t15\\t16\\nЕркин\\t7\\t14\\t15\\t16\\nЖанна\\t7\\t14\\t15\\t16');document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))}""")
    cell=lambda r,c:p.locator('.kit-sheet tbody tr').nth(r).locator('.kit-out').nth(c)
    expect(cell(0,2)).to_contain_text('«5» 28');expect(cell(0,2)).to_contain_text('«4» 16')
    expect(cell(1,1)).to_have_text('3');expect(cell(2,1)).to_have_text('5');expect(cell(3,2)).to_contain_text('Проверьте балл')
    expect(cell(4,1)).to_have_text('4' if 20+18.125+16/30*50>=64.5 else '3')
    expect(p.get_by_label('Ученик, 8')).to_be_visible();clean(p);shot(p,'quarter-pc')
    p.reload();expect(p.get_by_label('Ученик, 1',exact=True)).to_have_value('Аида')
    p.get_by_role('button',name='Сообщения родителям').click();p.wait_for_url('**/parents')
    expect(p.locator('.kit-msg').first).to_contain_text('для «5» нужно 28');expect(p.locator('.kit-msg')).to_have_count(6);clean(p);shot(p,'parents-from-quarter')
    p=page(b,390,844,'kk');p.goto(URL+'/quarter');p.get_by_role('button',name='2–4 сынып').click();p.get_by_role('button',name='Үлгі').click()
    expect(p.locator('.kit-out').nth(1)).to_have_text('5');clean(p);shot(p,'quarter-phone-kk')
    p.get_by_role('button',name='Аптасына 1 сағат').click();clean(p);b.close()

def parents(w):
    b=w.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    p=page(b);prints(p);p.goto(URL+'/parents');p.get_by_role('button',name='Пример').click()
    expect(p.locator('.kit-msg')).to_have_count(3);expect(p.locator('.kit-msg').nth(1)).to_contain_text('Стоит повторить')
    link=p.locator('.kit-msg a').first.get_attribute('href');assert link.startswith('https://wa.me/?text=%D0')
    p.get_by_label('Ученик 1',exact=False)
    p.get_by_role('button',name='Распечатать полоски').click();p.wait_for_function('window.printed===1')
    p.get_by_label('Язык сообщений').select_option('both');expect(p.locator('.kit-msg').first).to_contain_text('Сәлеметсіз бе');clean(p);shot(p,'parents-pc')
    p=page(b);p.goto(URL+'/sor-analysis?demo=1');go=p.locator('#anParents');go.click(timeout=15000);p.wait_for_url('**/parents')
    expect(p.get_by_label('Предмет')).to_have_value('Математика');assert p.locator('.kit-msg').count()>3;clean(p)
    p=page(b,390,844,'kk');p.goto(URL+'/parents');p.get_by_role('button',name='Үлгі').click();clean(p);shot(p,'parents-phone-kk');b.close()

def duo(w):
    b=w.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    p=page(b);prints(p);p.clock.install();p.goto(URL+'/two-classes')
    p.get_by_label('Предмет и тема').first.fill('Математика. Умножение на 3');p.get_by_label('Сами, пока учитель').nth(1).fill('Учебник, стр. 48, № 3 и 4')
    p.get_by_label('Вместе с учителем').first.fill('Таблица умножения на 3');clean(p);shot(p,'duo-pc')
    p.get_by_role('button',name='Распечатать план').click();p.wait_for_function('window.printed===1')
    p.get_by_role('button',name='Начать урок').click();d=p.locator('.duo-live')
    expect(d).to_contain_text('Все вместе');p.clock.run_for(3*60*1000+500)
    expect(d.locator('.duo-half')).to_have_count(2);expect(d.locator('.is-t')).to_contain_text('Таблица умножения на 3');expect(d).to_contain_text('стр. 48');shot(p,'duo-live',False)
    d.get_by_role('button',name='Пауза').click();t=d.locator('.duo-clock').first.inner_text();p.clock.run_for(60000);assert d.locator('.duo-clock').first.inner_text()==t
    d.get_by_role('button',name='Продолжить').click();d.get_by_role('button',name='Дальше').click();expect(d.locator('.is-t h2')).to_have_text('4 класс')
    d.get_by_role('button',name='Назад').click();expect(d.locator('.is-t h2')).to_have_text('2 класс')
    p.clock.run_for(4*60*1000);p.reload();p.get_by_role('button',name=re.compile('Вернуться к уроку, минута (7|8)')).click();expect(d.locator('.is-t h2')).to_have_text('2 класс')
    p.clock.fast_forward(9*60*1000);expect(d.locator('.is-t h2')).to_have_text('4 класс');p.clock.fast_forward(40*60*1000);p.clock.run_for(1000);expect(d).to_contain_text('Урок окончен');d.get_by_role('button',name='Завершить').click();expect(d).to_have_count(0);expect(p.get_by_role('button',name='Вернуться к уроку')).to_have_count(0)
    p.get_by_label('Сколько классов').select_option('3');expect(p.locator('.duo-cls .kit-card')).to_have_count(3);clean(p)
    p=page(b,390,844,'kk');p.goto(URL+'/two-classes');clean(p);shot(p,'duo-phone-kk')
    p.get_by_role('button',name='Сабақты экранда').click();p.get_by_role('button',name='Келесі').click();expect(p.locator('.duo-half')).to_have_count(2);shot(p,'duo-live-phone',False);b.close()

def homework(w):
    b=w.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    p=page(b,permissions=['clipboard-read','clipboard-write']);p.goto(URL+'/homework');clean(p);shot(p,'homework-pc-empty')
    p.get_by_role('button',name='Новое задание').click();p.get_by_label('Тема и класс').fill('Дроби, 5 «А»')
    p.get_by_role('button',name='Готово, получить ссылку').click();expect(p.locator('.kit-bad')).to_contain_text('Вопрос 1: напишите текст')
    p.get_by_text('Вставить готовый тест').click();p.get_by_label('Текст из Word').fill('1. 1/2 + 1/4 = ?\nA) 3/4 *\nB) 2/6\n2. Переведите 1/2 в десятичную дробь\nОтвет: 0,5')
    p.get_by_role('button',name='Разобрать').click();expect(p.locator('.hw-q')).to_have_count(2);shot(p,'homework-pc-edit')
    p.get_by_role('button',name='Готово, получить ссылку').click()
    p.get_by_role('button',name='Сохранить на этом устройстве').click();expect(p.locator('.kit-good')).to_contain_text('Сохранено')
    task=p.get_by_role('link',name='Посмотреть как ученик').get_attribute('href')
    chat=[]
    for name,pick,text,lang in [('Аманова Аида','3/4','0.5','ru'),('Ким Денис','2/6','','ru')]:
        c=page(b,360,740,lang);c.goto(task);expect(c.locator('h1:visible')).to_have_text('Дроби, 5 «А»')
        c.get_by_role('button',name='Готово').click();expect(c.locator('.kit-bad')).to_contain_text('Напишите фамилию')
        c.get_by_label('Фамилия и имя').fill(name);c.get_by_text(pick,exact=True).click()
        if text:c.get_by_label('Ответ 2').fill(text)
        c.get_by_role('button',name='Готово').click();wa=c.get_by_role('link',name='WhatsApp');clean(c);shot(c,'homework-pupil-'+str(len(chat)))
        import urllib.parse;chat.append(urllib.parse.unquote(wa.get_attribute('href').split('text=')[1]));c.context.close()
    # One answer opened from the chat in a new tab, the other pasted
    t=p.context.new_page();t.goto(re.search(r'http\S+#r=\S+',chat[0])[0]);expect(t.locator('.kit-table tbody tr')).to_have_count(1);expect(t.locator('.kit-table tbody')).to_contain_text('2/2')
    t.get_by_label('Ответы учеников').fill('[22.12, 09:14] Мама: '+chat[1]+'\nСпасибо');t.get_by_role('button',name='Проверить').click()
    expect(t.locator('.kit-table tbody tr')).to_have_count(2);expect(t.locator('.kit-lead')).to_contain_text('1, 2');shot(t,'homework-pc-results')
    t.get_by_role('button',name='Скопировать для Excel').click();assert t.evaluate('navigator.clipboard.readText()').splitlines()[1]=='Аманова Аида\t2\tA\t0.5'
    t.get_by_text('Проверять на другом').click();t.get_by_role('button',name='Скопировать мою ссылку').click();key=t.evaluate('navigator.clipboard.readText()')
    ph=page(b,390,844,'kk');ph.goto(key);expect(ph.locator('.kit-good')).to_contain_text('ашылды')
    ph.get_by_label('Оқушылардың жауаптары').fill('\n'.join(chat));ph.get_by_role('button',name='Тексеру',exact=True).click();expect(ph.locator('.kit-table tbody tr')).to_have_count(2);clean(ph);shot(ph,'homework-phone-kk')
    ph.goto(task[:-6]);ph.reload();expect(ph.locator('.kit-bad')).to_be_visible();b.close()

def look(w):
    b=w.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    for width,lang in [(1280,'ru'),(390,'kk'),(320,'ru')]:
        p=page(b,width,800,lang);p.goto(URL+'/');links=p.locator('.td-new a');expect(links).to_have_count(8);clean(p);shot(p,f'home-{width}-{lang}')
        hrefs=[x.get_attribute('href') for x in links.all()]+['/two-classes']
        for h in hrefs:
            p.goto(URL+h);p.locator('.kit-app > *:visible').first.wait_for();clean(p)
            small=p.evaluate("[...document.querySelectorAll('.kit-app :is(button,a,input,select)')].filter(e=>e.offsetParent&&e.type!=='radio'&&e.getBoundingClientRect().height<40).map(e=>e.outerHTML.slice(0,90))")
            assert not small,(h,small)
    b.close()

ALL=dict(poll=poll,quarter=quarter,parents=parents,duo=duo,homework=homework,look=look)
with sync_playwright() as w:
    for name in sys.argv[1:] or ALL:
        ALL[name](w);print('PASS',name,flush=True)
