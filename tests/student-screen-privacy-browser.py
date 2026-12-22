"""P07: test only toy local data and the normal teacher→student UI (no auth service).
CHROME=/path/to/chromium python tests/student-screen-privacy-browser.py
Needs Playwright, PyMuPDF, reportlab, python-docx, python-pptx and Pillow.
"""
import base64, io, os, re, shutil
from pathlib import Path
from threading import Thread
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
import fitz
from PIL import Image
from reportlab.pdfgen import canvas
from pptx import Presentation
from pptx.util import Inches
from docx import Document

ROOT=Path(os.getenv('ROOT',Path(__file__).resolve().parents[1]))
CHROME=os.getenv('CHROME') or shutil.which('chromium')
TOKENS=['P07-PRIVATE-NAME','P07-PRIVATE-KEY','P07-PRIVATE-GRADES','P07-PRIVATE-NOTE','P07-PRIVATE-FILENAME','P07-PRIVATE-NEXT']
TASK,BOARD,FILE='P07-SHARED-TASK','P07-SHARED-BOARD','P07-SHARED-FILE'
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

def ui(p,selector):
    b=p.locator(selector);expect(b).to_be_visible();expect(b).to_be_enabled()
    if p.viewport_size['width']<700: b.tap()
    else: b.focus(); expect(b).to_be_focused(); b.press('Enter')
def ax(p):
    cd=p.context.new_cdp_session(p)
    try:
        nodes=cd.send('Accessibility.getFullAXTree')['nodes']
        return '\n'.join(str(n.get(k,{}).get('value','')) for n in nodes if not n.get('ignored') for k in ('name','description','value'))
    finally: cd.detach()
def clean_print(p):
    r=p.pdf(print_background=True,format='A4')
    with fitz.open(stream=r,filetype='pdf') as doc:
        text='\n'.join(page.get_text() for page in doc)
    return text,r
def observed(p,positive=None,forbidden=(),picture=False):
    on_screen=p.locator('body').inner_text()
    a=ax(p)
    pdf,raw=clean_print(p)
    for word in [*TOKENS,*forbidden]:
        assert all(word not in v for v in [on_screen,a,pdf,p.title(),p.url]),(word,on_screen,a,pdf,p.url)
    if positive:
        assert all(positive in v for v in [on_screen,a,pdf]),(positive,on_screen,a,pdf)
    assert not any(x in pdf for x in ['Печать задания','Тапсырманы басып шығару','К рабочему месту учителя','Мұғалімнің жұмыс орнына']),pdf
    if picture:
        img=p.locator('.p07-pages img')
        img.evaluate('i=>i.decode()')
        c=img.evaluate("""i=>{const c=document.createElement('canvas');c.width=10;c.height=10;const ctx=c.getContext('2d');ctx.drawImage(i,0,0,10,10);return [...ctx.getImageData(5,5,1,1).data]}""")
        assert c[1]>120 and c[1]>c[0]*1.3,c
        with fitz.open(stream=raw,filetype='pdf') as doc:
            assert len(doc)==1 and len(doc[0].get_images())==1
            img=doc.extract_image(doc[0].get_images()[0][0])
            im=Image.open(io.BytesIO(img['image'])).convert('RGB');x=im.getpixel((im.width//2,im.height//2))
            assert x[1]>120 and x[1]>1.3*x[0],x
    return pdf
def active(p):
    p.wait_for_function("document.fullscreenElement?.id==='p07Surface'")
    assert p.evaluate("location.pathname==='/student-screen.html' && JSON.stringify(history.state)==='{\"p07\":true}'")
def neutral(p,lang,forbidden):
    p.locator('#p07Neutral').wait_for();p.wait_for_function('!document.fullscreenElement')
    observed(p,'Показ завершён' if lang=='ru' else 'Көрсетілім аяқталды',forbidden)
def lesson(b,o,lang,width):
    c=context(b,o,width);p=c.new_page();errs=[];p.on('pageerror',lambda e:errs.append(str(e)));p.set_default_timeout(15000)
    p.goto(o+'/lesson/?sample=bundle&lang='+lang+'#bundle')
    p.wait_for_selector('#to-bundle')
    ui(p,'#to-board');ui(p,'#board details summary')
    p.fill('#names','P07-PRIVATE-NAME1\nP07-PRIVATE-NAME2');ui(p,'#split');ui(p,'#plus0')
    assert 'P07-PRIVATE-NAME' in p.locator('#teams').inner_text()
    p.fill('#instruction',BOARD)
    ui(p,'#to-memory');p.fill('#note','P07-PRIVATE-NOTE');ui(p,'#to-bundle')
    s='#result-bundle '
    ui(p,s+'[data-view=key]');p.locator(s+'[data-part=key]').wait_for(state='visible');p.locator(s+'#edit-key').wait_for(state='visible');ui(p,s+'#edit-key');p.fill(s+'[data-part=key] textarea','P07-PRIVATE-KEY P07-PRIVATE-GRADES');ui(p,s+'#edit-key')
    assert 'P07-PRIVATE-KEY' in p.locator(s+'[data-part=key]').inner_text()
    # Avoid opening the OS print dialog while keeping the real private print DOM.
    p.evaluate('window.print=()=>{window.printRequested=true}');ui(p,s+'#print-key')
    assert p.evaluate("window.printRequested&&document.querySelector('#print').innerText.includes('P07-PRIVATE-KEY')")
    ui(p,s+'.p07-publish summary');p.fill(s+'.p07-task',TASK);ui(p,s+'.p07-project');active(p)
    ui(p,'#p07Print');observed(p,TASK,[BOARD]);ui(p,'#p07Number');assert re.search(r'№\s*\d+',p.locator('#p07Surface [role=status]').inner_text())
    if width<700: ui(p,'#p07End')
    else: p.evaluate('document.exitFullscreen()') # actual browser API event.
    neutral(p,lang,[TASK,BOARD]);ui(p,'#p07Return')
    assert p.locator(s+'[data-part=key]').is_visible()
    # On the learner sheet side, explicitly approve the visible slide, not its
    # caption or the next slide. Exit first reaches neutral, not the open key.
    ui(p,s+'[data-view=student]');ui(p,s+'#edit-slides')
    p.fill(s+'[data-part=slides] textarea','P07-SHARED-SLIDE\nP07-PRIVATE-NEXT');ui(p,s+'#edit-slides')
    ui(p,s+'#show-slides');p.locator('#show[open]').wait_for()
    ui(p,'#next');assert 'P07-PRIVATE-NEXT' in p.locator('#stage .screen').inner_text()
    ui(p,'#prev');ui(p,'#projectShown');active(p);observed(p,'P07-SHARED-SLIDE',[TASK,BOARD])
    p.keyboard.press('Escape');neutral(p,lang,['P07-SHARED-SLIDE',TASK,BOARD]);ui(p,'#p07Return')
    p.locator('#show[open]').wait_for();ui(p,'#closeShow')
    # Select another class through a second ordinary page; shared class context changes.
    other=c.new_page();other.goto(o+'/lesson/?lang='+lang+'#memory');other.wait_for_selector('#grade')
    p.bring_to_front();ui(p,'#to-board');p.fill('#instruction',BOARD);ui(p,'#time3');ui(p,'#expand');active(p);observed(p,BOARD,[TASK]);assert '3:00' in p.locator('.p07-clock').inner_text()
    other.fill('#grade','P07-Class-B');p.locator('#p07Neutral').wait_for(timeout=6000);neutral(p,lang,[TASK,BOARD]);other.close()
    # Reopen ordinary teacher workspace expressly; expiry is a simulated local clock boundary.
    p.goto(o+'/lesson/?lang='+lang+'#board');p.wait_for_selector('#expand');p.fill('#instruction',BOARD)
    p.evaluate("localStorage.setItem('teacher-session',JSON.stringify({user:{id:'P07-demo'},expires_at:Date.now()+3500}))")
    ui(p,'#expand');active(p);observed(p,BOARD);p.locator('#p07Neutral').wait_for(timeout=6500);neutral(p,lang,[BOARD])
    ui(p,'#p07Return');p.wait_for_url(o+'/**');assert '/lesson/' not in p.url and not p.locator('#expand').count()
    # From active pupil route a real reload opens the standalone data-free document.
    p.evaluate("localStorage.removeItem('teacher-session')");p.goto(o+'/lesson/?lang='+lang+'#board');p.wait_for_selector('#expand');p.fill('#instruction',BOARD);ui(p,'#expand');active(p)
    p.reload();p.locator('main h1').wait_for();assert not p.locator('#mainContent').count()
    observed(p,'Показ завершён' if lang=='ru' else 'Көрсетілім аяқталды',[BOARD,TASK]);assert not errs,errs
    print('PASS lesson',lang,width,'key/roster/grade/note + stale key print; fullscreen/AX/PDF; exit/return; second-tab class, time expiry, reload',flush=True);c.close()

def document(fmt):
    f=io.BytesIO()
    a=FILE+' '+('w ' * 340);z='P07-PRIVATE-NEXT P07-PRIVATE-KEY'
    if fmt=='txt':return (a[:600]+' '+z).encode()
    if fmt=='docx':
        d=Document();d.add_paragraph(a[:600]);d.add_paragraph(z);d.save(f)
    elif fmt=='pptx':
        d=Presentation()
        for t in (FILE,z):
            s=d.slides.add_slide(d.slide_layouts[6]);s.shapes.add_textbox(Inches(1), Inches(1), Inches(7), Inches(1)).text=t
        d.save(f)
    elif fmt=='pdf':
        d=canvas.Canvas(f,pagesize=(300,220))
        for red,green,t in ((0,0.8,FILE),(0.9,0,z)):
            d.setFillColorRGB(red,green,0);d.rect(0,0,300,220,stroke=0,fill=1)
            d.setFillColorRGB(1,1,1);d.drawString(8,195,t);d.showPage()
        d.save()
    else: Image.new('RGB',(100,80),(10,200,20)).save(f,'JPEG' if fmt in ('jpg','jpeg') else fmt.upper())
    return f.getvalue()
def context(b,o,width):
    c=b.new_context(viewport={'width':width,'height':850},has_touch=width<700,service_workers='block',reduced_motion='reduce')
    c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(o+'/') else r.abort())
    return c
def file_case(b,o,lang,width,fmt):
    c=context(b,o,width);p=c.new_page();p.set_default_timeout(9000);errs=[];p.on('pageerror',lambda e:errs.append(str(e)))
    p.goto(o+'/my/?lang='+lang+'#files');p.wait_for_selector('#tfLogin')
    p.evaluate("""async ([encoded,ext])=>{const {stored}=await import('/assets/js/files-store.js?v=1');const blob=new Blob([Uint8Array.from(atob(encoded),x=>x.charCodeAt(0))]);
    await stored('readwrite',s=>s.put({path:'demo/a',id:'demo',date:Date.now(),name:'P07-PRIVATE-FILENAME.'+ext,size:blob.size,blob}));
    localStorage.setItem('teacher-session',JSON.stringify({user:{id:'demo'}}));}""",[base64.b64encode(document(fmt)).decode(),fmt])
    c.add_init_script("Object.defineProperty(navigator,'onLine',{get:()=>false})");p.reload();ui(p,'#tfList .tf-open');p.wait_for_selector('.lf-preview')
    ui(p,'.lf-preview');p.wait_for_selector('.lf-present:enabled')
    assert not p.evaluate('Boolean(document.fullscreenElement)')
    if fmt in ('pptx','txt','docx','pdf'):
        p.keyboard.press('ArrowRight');p.wait_for_selector('.lf-present:enabled')
        if fmt!='pdf':assert 'P07-PRIVATE-NEXT' in p.locator('.lf-screen').inner_text()
        p.keyboard.press('ArrowLeft');p.wait_for_selector('.lf-present:enabled')
    picture=fmt in ('pdf','png','jpg','jpeg','webp')
    ui(p,'.lf-present');active(p);p.keyboard.press('ArrowRight');observed(p,None if picture else FILE,picture=picture)
    assert p.locator('#p07Surface button').count()==4
    ui(p,'#p07Timer');p.wait_for_selector('.p07-clock')
    p.keyboard.press('Escape');neutral(p,lang,[FILE]);ui(p,'#p07Return');p.wait_for_selector('#tfDialog[open]');assert p.locator('#tfDownload').is_visible() and 'P07-PRIVATE-FILENAME' in p.locator('#tfName').inner_text();assert not errs,errs
    print('PASS file',fmt,lang,width,'single explicitly reviewed page + actual fullscreen/AX/PDF, no filename/adjacent key; neutral exit + private return',flush=True);c.close()

def shared_school_session(b,o):
    """Offline toy school login: the shipped 15-minute idle handler runs normally."""
    c=context(b,o,390);p=c.new_page();p.set_default_timeout(8000);p.clock.install()
    p.goto(o+'/lesson/?lang=kk#board');p.wait_for_selector('#expand')
    p.evaluate("""sessionStorage.setItem('teacher-session',JSON.stringify({user:{id:'P07-school'}}));
      sessionStorage.setItem('teacher-last-active',String(Date.now()))""")
    p.fill('#instruction',BOARD);ui(p,'#expand');active(p)
    observed(p,BOARD);c.set_offline(True);p.clock.fast_forward(16*60*1000)
    neutral(p,'kk',[BOARD]);assert not p.evaluate("sessionStorage.getItem('teacher-session')")
    print('PASS actual school shared-PC idle handler with synthetic session, advanced browser clock; neutral AX/PDF, no network',flush=True)
    c.close()

def main():
    s=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)));Thread(target=s.serve_forever,daemon=True).start();o='http://127.0.0.1:'+str(s.server_port)
    try:
        with sync_playwright() as w:
            b=w.chromium.launch(executable_path=CHROME,args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
            mode=os.getenv('P07_CASE','all')
            if mode in ('all','lesson'):
                for lang,width in [('ru',390),('kk',390),('ru',1280),('kk',1280)]:lesson(b,o,lang,width)
            if mode in ('all','idle'):shared_school_session(b,o)
            if mode in ('all','files'):
                for i,fmt in enumerate(['txt','pdf','pptx','docx','png','jpg','webp']):file_case(b,o,('ru','kk')[i%2],(390,1280)[i%2],fmt)
            b.close()
    finally:s.shutdown()
if __name__=='__main__':main()
