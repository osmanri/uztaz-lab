"""F11: real scan controls; generated PNGs only, no actual photo/pupil/provider."""
from runpy import run_path
from pathlib import Path
from tempfile import TemporaryDirectory
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright,expect
from PIL import Image, ImageDraw, ImageOps, ImageChops, ImageFont
import io,base64,socket,json,os,re
ROOT=Path(os.getenv('ROOT',Path(__file__).resolve().parents[1])).resolve()
H=run_path(str(ROOT/'tests/file-cold-start-browser.py'));T=run_path(str(ROOT/'tests/timeline-and-map-browser.py'))
def raster(p,source=None):
    b=p.locator('#blank svg').evaluate("""async (svg,source)=>{let s=source?new DOMParser().parseFromString(source,'image/svg+xml').documentElement:svg.cloneNode(true);s.setAttribute('width','400');s.setAttribute('height','500');let im=new Image();im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(s));await im.decode();let cv=document.createElement('canvas');cv.width=400;cv.height=500;cv.getContext('2d').drawImage(im,0,0);return cv.toDataURL('image/png').split(',')[1]}""",source)
    return Image.open(io.BytesIO(base64.b64decode(b))).convert('RGB')
def paint(im,inks):
    d=ImageDraw.Draw(im)
    for i,row in enumerate(inks):
        for a in row:
            x,y=110+75*'ABCD'.index(a),90+39*i;d.ellipse((x-9,y-9,x+9,y+9),fill='black')
    return im
def gen(page):
    sheet=raster(page)
    clean=paint(sheet.copy(),['A','B','C','D'])
    ambiguous=paint(sheet.copy(),['AC','','C','D'])
    mildshadow=Image.new('RGB',clean.size);mildshadow.putdata([(int(130+120*x/399),)*3 for y in range(500) for x in range(400)])
    darkshadow=Image.new('RGB',clean.size);darkshadow.putdata([(int(45+200*x/399),)*3 for y in range(500) for x in range(400)])
    cropped=clean.copy();ImageDraw.Draw(cropped).rectangle((0,0,58,65),fill='white')
    # A different three-option synthetic form uses B in column 1: wrong template can look convincing.
    wrong=Image.new('RGB',(400,500),'white');dw=ImageDraw.Draw(wrong)
    for x in (10,370):
        for y in (10,470):dw.rectangle((x,y,x+19,y+19),fill='black')
    dw.text((85,23),'OTHER SYNTHETIC FORM - layout B, C, A',fill='black')
    for i in range(4):
        for j,letter in enumerate('BCA'):
            x,y=110+j*75,90+i*39;dw.text((x-14,y-20),letter,fill='black');dw.ellipse((x-12,y-12,x+12,y+12),outline='black')
    paint(wrong,['A','A','A','A'])
    legacy=paint(raster(page,(ROOT/'tests/fixtures/scan-before-f11.svg').read_text()),['A','B','C','D'])
    swapped=sheet.copy();d=ImageDraw.Draw(swapped);d.rectangle((72,0,356,70),fill='white')
    f=ImageFont.truetype('DejaVuSans.ttf',16);d.text((105,10),'OTHER: math / B A D C',fill='black',font=f)
    for j,col in enumerate('BADC'):d.text((110+j*75,58),col,font=f,fill='black',anchor='mm')
    paint(swapped,['A','B','C','D'])
    shifted=sheet.copy();row=sheet.crop((66,76,355,105));d=ImageDraw.Draw(shifted);d.rectangle((65,76,380,105),fill='white')
    shifted.paste(row,(91,76));paint(shifted,['A','B','C','D'])
    return {'legacy_unchanged_v1':legacy,'swapped_header':swapped,'shifted_first_row':shifted,'clean':clean,'double_and_omitted':ambiguous,'shadow':ImageChops.multiply(clean,mildshadow),'dark_shadow':ImageChops.multiply(clean,darkshadow),'rotated_6deg':clean.rotate(6,Image.Resampling.BICUBIC,expand=True,fillcolor='white'),'rotated_180':clean.rotate(180,expand=True),'cropped_corner':cropped,'wrong_three_option_template':wrong}
def encoded(im):
    f=io.BytesIO();im.save(f,'PNG');return f.getvalue()
def audit(c,o,lang,cold):
    p=c.pages[0];q=p.locator
    r=p.goto(o+'/lesson/?lang='+lang+'&mode='+('cold' if cold else 'warm')+'#scan',wait_until='domcontentloaded')
    if cold:assert r.from_service_worker and r.headers.get('server-timing')=='ul-saved'
    else:T['wait_for_cache'](p,['/lesson/','/sor-analysis/'])
    expect(q('#photo')).to_be_visible();fixtures=gen(p);q('#key').fill('ABCD')
    requests=[];posts=[]
    c.on('request',lambda r:requests.append((r.method,r.url,r.post_data_buffer)))
    p.on('request',lambda r:posts.append((r.method,r.resource_type)) if r.method not in ('GET','HEAD') else None)
    def upload(im):
        if q('#photoPanel').is_visible():q('#forget').click()
        q('#photo').set_input_files({'name':'fictional.png','mimeType':'image/png','buffer':encoded(im)});expect(q('#photoPanel')).to_be_visible()
        return q('#marks select').evaluate_all('(ss)=>ss.map(x=>x.value)')
    for name,im in fixtures.items():
        values=upload(im);print('SCAN',lang,p.viewport_size['width'],'cold' if cold else 'warm',name,values,'confirm?',q('#confirmScan').is_enabled(),'canvases',q('#scan canvas').count(),'rowFragments',q('#marks img,#marks canvas').count(),flush=True)
        if name in ('legacy_unchanged_v1','swapped_header'):
            assert not values and not q('#confirmScan').is_enabled();expect(q('#scanLegacyCheck')).not_to_be_checked()
            if name=='legacy_unchanged_v1':
                q('#scanLegacyCheck').check();expect(q('#confirmScan')).to_be_enabled()
                assert q('#marks select').evaluate_all('(ss)=>ss.map(e=>e.value)')==list('ABCD')
        if name=='shifted_first_row':
            assert values==['?','B','C','D'] and not q('#confirmScan').is_enabled();expect(q('#marks canvas')).to_have_count(1)
        if name in ('clean','shadow','rotated_6deg'):assert values==list('ABCD')
        if name in ('cropped_corner','rotated_180','wrong_three_option_template','dark_shadow'):assert not q('#confirmScan').is_visible() or not q('#confirmScan').is_enabled()
        if name=='double_and_omitted':
            expect(q('#marks canvas')).to_have_count(2)
            dark=q('#marks canvas').evaluate_all('''xs=>xs.map(c=>{const g=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
              return [85,160,235,310].map(x=>g[4*(17*c.width+x)]<100)})''')
            assert dark==[[True,False,True,False],[False,False,False,False]],dark
        if name=='double_and_omitted':assert values==['?','?','C','D'] and not q('#confirmScan').is_enabled()
    # Manual geometry on a known, intact generated sheet. Corner selection alone cannot verify template identity.
    upload(fixtures['clean']);q('#correct').click();expect(q('#review')).to_be_hidden()
    canvas=q('#canvas');canvas.scroll_into_view_if_needed();box=canvas.bounding_box()
    for x,y in [(20,20),(380,20),(20,480),(380,480)]:
        canvas.click(position={'x':x*box['width']/400,'y':y*box['height']/500})
    assert q('#marks select').evaluate_all('(s)=>s.map(v=>v.value)')==list('ABCD')
    # Only confirmed results can cross: resolve the first two ambiguous rows manually.
    vals=upload(fixtures['double_and_omitted']);q('#marks select').nth(0).select_option('A');assert not q('#confirmScan').is_enabled()
    q('#marks select').nth(1).select_option('-');expect(q('#confirmScan')).to_be_enabled();assert not q('#batch div:not(.actions)').count();assert not p.evaluate("sessionStorage.getItem('ul_toAnalysis')")
    q('#confirmScan').click();rows=lambda:q('#batch > div:not(.actions)').count()
    assert rows()==1 and not q('#photoPanel').is_visible()
    q('#confirmScan').evaluate("b=>{b.click();b.click()}");assert rows()==1
    # Re-select identical pixels even with the same filename. This is not double-clicking confirm.
    upload(fixtures['double_and_omitted']);q('#marks select').nth(0).select_option('A');q('#marks select').nth(1).select_option('-');expect(q('#confirmScan')).to_be_disabled();n=rows();assert n==1
    assert not posts,posts
    assert all(m in ('GET','HEAD') and b is None and 'fictional.png' not in u and 'data:image' not in u for m,u,b in requests),[(m,u.split('?')[0][:60]) for m,u,b in requests]
    print('SCAN idempotence',lang,'cold' if cold else 'warm','rapid confirm=1','same PNG re-selected count',n,'mutating requests before transfer',posts,flush=True)
    with p.expect_navigation(wait_until='domcontentloaded'):q('#analyze').click()
    expect(q('#anSheet .sg-score').first).to_have_value('1')
    for i in range(n):
        vals=q('#anSheet tr').filter(has=q('input.sg-score')).nth(i).locator('.sg-score').evaluate_all('(ss)=>ss.map(x=>x.value)');assert vals==['1','0','1','1'],vals
    count=lambda:p.evaluate("""()=>[...document.querySelectorAll('#anSheet tr')].filter(r=>[...r.querySelectorAll('.sg-score')].some(v=>v.value!=='')).length""")
    assert count()==n and not p.evaluate("sessionStorage.getItem('ul_toAnalysis')")
    p.reload(wait_until='domcontentloaded');again=count()
    assert again<=n;print('SCAN transferred',lang,n,'rows, reload',again,'pending handoff absent; not a physical sheet',flush=True)
    assert not posts,posts
def pair(w,lang,width):
    with TemporaryDirectory() as pf:
        s=H['Server'](('127.0.0.1',0),partial(H['Quiet'],directory=str(ROOT)));th=Thread(target=s.serve_forever,daemon=True);th.start();o=f'http://127.0.0.1:{s.server_port}'
        try:
            c=H['open_ctx'](w,pf,lang,width,False)
            try:audit(c,o,lang,False)
            finally:c.close()
        finally:s.shutdown();s.server_close();th.join()
        with socket.socket() as sk:assert sk.connect_ex(('127.0.0.1',s.server_port))!=0
        c=H['open_ctx'](w,pf,lang,width,True)
        try:audit(c,o,lang,True)
        finally:c.close()
if __name__=='__main__':
    with sync_playwright() as w:
        for lang in ('ru','kk'):
            for width in map(int,os.environ.get('TEST_WIDTHS','390,1280').split(',')):pair(w,lang,width)
