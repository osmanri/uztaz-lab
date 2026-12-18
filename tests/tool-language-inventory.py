"""Q05 actual AX on all 47 initial routes. OUT optional JSON; it contains only fresh synthetic defaults."""
import json,os,sys,tempfile,re
from functools import partial
from pathlib import Path
from runpy import run_path
from threading import Thread
from playwright.sync_api import sync_playwright
S=Path(os.environ.get('ROOT',Path(__file__).resolve().parents[1]));OUT=os.getenv('OUT')
H=run_path(str(S/'tests/file-cold-start-browser.py'))
ROLES={'button','link','textbox','searchbox','combobox','spinbutton','slider','checkbox','radio','tab','switch','listbox','menuitem','heading'}
def val(prop):return (prop or {}).get('value','')
def collect(page):
    ses=page.context.new_cdp_session(page)
    try:
        dom=ses.send('DOMSnapshot.captureSnapshot',{'computedStyles':[]})
        strings=dom['strings'];d=dom['documents'][0]['nodes'];attrs={}
        for i,bi in enumerate(d['backendNodeId']):
            vals=d['attributes'][i];a={strings[vals[j]]:strings[vals[j+1]] for j in range(0,len(vals),2)}
            attrs[bi]={k:a[k] for k in ('id','class','type','role','title','aria-label','placeholder','data-i18n') if a.get(k)}
        tree=ses.send('Accessibility.getFullAXTree')['nodes']
        rows=[]
        for node in tree:
            role=val(node.get('role'))
            if node.get('ignored') or role not in ROLES:continue
            name=' '.join(str(val(node.get('name'))).split())
            rows.append([role,name[:250],attrs.get(node.get('backendDOMNodeId'),{})])
        return {'htmlLang':page.locator('html').get_attribute('lang'),'title':page.title(),'rows':rows}
    finally:ses.detach()
def main():
    server=H['Server'](('127.0.0.1',0),partial(H['Quiet'],directory=str(S)));thread=Thread(target=server.serve_forever,daemon=True);thread.start();o=f'http://127.0.0.1:{server.server_port}'
    out={};errors=[]
    try:
        with sync_playwright() as w:
            for lang in ('ru','kk'):
                with tempfile.TemporaryDirectory() as profile:
                    ctx=H['open_ctx'](w,profile,lang,1280,False)
                    try:
                        page=ctx.pages[0];page.set_default_timeout(4500)
                        for fn in sorted((S/'app').glob('*.html')):
                            slug=fn.stem
                            try:
                                page.goto(o+'/app/'+fn.name+'?lang='+lang,wait_until='domcontentloaded',timeout=15000)
                                page.wait_for_function("() => document.readyState==='complete'",timeout=6500)
                                page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
                                out.setdefault(slug,{})[lang]=collect(page)
                                data=out[slug][lang];rows=data['rows'];assert data['htmlLang']==lang and rows
                                for role,n,a in rows:
                                    if role!='heading' and not n:errors.append((slug,lang,role,a.get('id'),'missing name'))
                                    if (a.get('title') and role in ('button','link') and not re.search(r'[\w]',n) and this_icon(slug,a)):
                                        errors.append((slug,lang,role,a.get('id'),n))
                                print('OK',slug,lang,len(rows),flush=True)
                            except Exception as e:
                                errors.append((slug,lang,str(e)[:180]));out.setdefault(slug,{})[lang]={'error':str(e)[:600]};print('ERR',slug,lang,str(e)[:120],flush=True)
                            if OUT:Path(OUT).write_text(json.dumps(out,ensure_ascii=False))
                    finally:ctx.close()
    finally:server.shutdown();server.server_close();thread.join()
    for slug,d in out.items():
        if d.get('ru',{}).get('title')==d.get('kk',{}).get('title'):errors.append((slug,'tab title not localized'))
    print('Q05:',len(out),'tools;',sum(len(d.get('rows',[])) for v in out.values() for d in v.values()),'initial names/headings; failures:',errors)
    assert len(out)==47 and not errors
def this_icon(slug,attrs):
    classes=set(attrs.get('class','').split());identifier=attrs.get('id')
    return (slug in ('board-game','quiz-battle','detective-game') and 'btn-icon' in classes) or (slug in ('escape-room','grammar-trainer','history-timeline','kazakhstan-map') and bool({'icon-ctrl-btn','hud-btn'} & classes)) or identifier in ('btnUndo','btnRedo','btnRestartSession','btnRestartGame','btnToggleFavorite')
if __name__=='__main__':main()
