"""D10 live button inventory on every tool; only click first-screen local exports/print, never share/import."""
import csv,io,json,os,re,tempfile,zipfile
from functools import partial
from pathlib import Path
from threading import Thread
from time import monotonic
from runpy import run_path
import xml.etree.ElementTree as ET
import fitz
from PIL import Image
from playwright.sync_api import sync_playwright
H=run_path(str(Path(__file__).with_name('file-cold-start-browser.py')));S=H['ROOT']
FMT=re.compile(r'(?<![a-z])(pdf|docx?|word|xlsx?|csv|json|png|svg|jpeg|jpg|txt|экспорт|экспорттау|експорт|скачать|распечатать|распечат|печат(?:ь|ать|ный)|басып шығар|жүктеп алу|жүктеу)(?![a-z])',re.I)
EXCLUDE=re.compile(r'импорт|import|сценарий құрастыр|файлдан|жүктеп сал|загрузить|ворд матч|word match|сөзді импорт|добавить файл',re.I)
def check_file(d,mime):
    name=d.suggested_filename;ext=Path(name).suffix.lower();data=Path(d.path()).read_bytes();basis={'ext':ext,'mime':mime,'bytes':len(data)}
    try:
        if ext=='.png':
            im=Image.open(io.BytesIO(data));assert im.format=='PNG';im.verify()
        elif ext in ('.jpeg','.jpg'):
            im=Image.open(io.BytesIO(data));assert im.format=='JPEG';im.verify()
        elif ext=='.svg':assert ET.fromstring(data).tag.split('}')[-1]=='svg'
        elif ext=='.json':json.loads(data.decode('utf-8-sig'))
        elif ext=='.csv':
            txt=data.decode('utf-8-sig');assert txt.strip();sep=';' if ';' in txt.splitlines()[0] else ',';rows=list(csv.reader(io.StringIO(txt),delimiter=sep));assert len(rows[0])>=2;basis['rows']=len(rows)
        elif ext=='.docx':
            with zipfile.ZipFile(io.BytesIO(data)) as f:
                assert '[Content_Types].xml' in f.namelist();assert ET.fromstring(f.read('word/document.xml')).tag.endswith('}document')
        elif ext=='.pdf':
            doc=fitz.open(stream=data,filetype='pdf');assert data.startswith(b'%PDF-') and doc.page_count;basis['pages']=doc.page_count;doc.close()
        elif ext=='.txt':assert data.decode('utf-8-sig').strip()
        elif ext=='.doc':assert data.startswith(bytes.fromhex('D0CF11E0'))
        else:raise ValueError('unverified extension')
        basis['parsed']=True
    except Exception as e:basis['parsed']=False;basis['why']=str(e)[:80]
    return basis
HOOK="""(()=>{const old=URL.createObjectURL.bind(URL);window.__mime=new Map();URL.createObjectURL=b=>{const u=old(b);window.__mime.set(u,b.type);return u;};window.print=()=>window.__d10Print();const open=window.open;window.open=function(url,...rest){if(url&&!String(url).startsWith('/')&&!String(url).startsWith(location.origin)&&url!=='about:blank')return null;const w=open.call(window,url,...rest);if(w)w.print=()=>window.__d10Print();return w;};})();"""
def run(w,lang):
    s=H['Server'](('127.0.0.1',0),partial(H['Quiet'],directory=str(S)));th=Thread(target=s.serve_forever,daemon=True);th.start();o=f'http://127.0.0.1:{s.server_port}'
    out={}
    try:
        with tempfile.TemporaryDirectory() as pf:
            c=H['open_ctx'](w,pf,lang,1280,False);p=c.pages[0];state={'print':0};c.expose_function('__d10Print',lambda:state.update(print=state['print']+1));c.add_init_script(HOOK)
            dl=[];dialogs=[];p.on('download',lambda d:dl.append(d));p.on('dialog',lambda d:(dialogs.append(d.message[:140]),d.dismiss()))
            for file in sorted((S/'app').glob('*.html')):
                p.goto(o+'/app/'+file.name+'?lang='+lang,wait_until='domcontentloaded');p.wait_for_function("document.readyState==='complete'");p.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
                b=p.locator('button,a,input[type=button],input[type=submit]');records=[];out[file.stem]=records
                metadata=b.evaluate_all("""els=>els.map(e=>({text:(e.innerText||e.value||'').trim(),title:e.title||'',aria:e.getAttribute('aria-label')||'',id:e.id,action:e.getAttribute('onclick')||'',tab:e.hasAttribute('data-tab')||e.role==='tab'||/^tab|tab$/i.test(e.id),href:e.getAttribute('href')||'',cls:e.className,visible:e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden',disabled:!!e.disabled}))""")
                for idx,m in enumerate(metadata):
                    label=' '.join(filter(None,[m['text'],m['aria'],m['title']])).strip()
                    if EXCLUDE.search(label) or not FMT.search(label) or (m['href'] and not m['href'].startswith(('#','blob:','data:'))) or re.search('Экспорт.{0,8}импорт|export.{0,8}import',label,re.I):continue
                    if 'опечатка' in label.lower() or '\n' in m['text'] and len(m['text'])>180:continue
                    name=' '.join(label.split())[:125];row={'id':m['id'],'label':name,'visible':m['visible'],'state':'hidden'};records.append(row)
                    if not m['visible']:continue
                    if m['tab'] or m['id']=='btnTabPrint' or re.search('(?:tab-|tab-btn|btn-tab|nav-link)',str(m['cls'])):row['state']='preview/tab';continue
                    if m['disabled']:row['state']='disabled';continue
                    ctl=b.nth(idx);start=len(dl);prin=state['print'];dlg=len(dialogs);pages=len(c.pages)
                    try:
                        ctl.click(timeout=1700)
                        until=monotonic()+1.1
                        while monotonic()<until and len(dl)==start and state['print']==prin and len(dialogs)==dlg:p.wait_for_timeout(50)
                        if len(dl)>start:
                            d=dl[-1];mime=p.evaluate('url=>window.__mime?.get(url)||null',d.url) if d.url.startswith('blob:') else d.url.split(':',1)[1].split(';')[0] if d.url.startswith('data:') else ''
                            row.update(state='download',file=check_file(d,mime))
                        elif state['print']>prin:row['state']='browser print'
                        elif len(dialogs)>dlg:row.update(state='reported prerequisite',message=dialogs[-1])
                        else:row['state']='no direct file/dialog; inspect state'
                    except Exception as e:row.update(state='could not activate',reason=str(e).splitlines()[0][:120])
                    for pop in list(c.pages)[pages:]:pop.close()
                print(file.stem,lang,len(records),'/ downloads',sum(i['state']=='download' for i in records),flush=True)
                if os.getenv('OUT'):Path(os.environ['OUT']+'.'+lang+'.json').write_text(json.dumps(out,ensure_ascii=False,indent=1))
            c.close()
    finally:s.shutdown();s.server_close();th.join()
    assert len(out)==47
    files=[r['file'] for rows in out.values() for r in rows if r['state']=='download']
    assert files and all(f['parsed'] for f in files) and all(f['mime'].split(';')[0]=='application/json' for f in files if f['ext']=='.json'),files
if __name__=='__main__':
    with sync_playwright() as w:
        for lang in os.getenv('LANGS','ru,kk').split(','):run(w,lang)
