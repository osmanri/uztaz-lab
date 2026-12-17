"""D04. Home -> checking chooser -> local demo, visible Word, actual DOCX content, print and edit."""
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlsplit
import importlib.util,os,re,sys,zipfile
from shutil import which
from subprocess import run as command
import xml.etree.ElementTree as ET
from playwright.sync_api import expect
here=Path(__file__).resolve().parent;root=Path(os.environ.get('D04_CHECKOUT',here.parent))
sp=importlib.util.spec_from_file_location('classroom',root/'tests/timeline-and-map-browser.py');h=importlib.util.module_from_spec(sp);sp.loader.exec_module(h)
ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
def read_docx(download):
    assert not download.failure() and download.suggested_filename.endswith('.docx')
    with zipfile.ZipFile(download.path()) as z:
        assert z.testzip() is None and {'word/document.xml','[Content_Types].xml','_rels/.rels'}<=set(z.namelist())
        raw=z.read('word/document.xml')
    tree=ET.fromstring(raw)
    def content(el):return ''.join(t.text or '' for t in el.findall('.//w:t',ns))
    tables=tree.findall('w:body/w:tbl',ns);assert len(tables)==1
    rows=dict([content(c) for c in row.findall('w:tc',ns)] for row in tables[0].findall('w:tr',ns))
    return rows,content(tree),sha256(raw).hexdigest()
def run(page,lang,offline):
    q=page.locator;touch=page.evaluate('navigator.maxTouchPoints>0');w=page.viewport_size['width'];api=[]
    requests=[];downloads=[]
    page.on('response',lambda r:requests.append(r) if r.request.is_navigation_request() else None)
    page.on('request',lambda r:api.append(r.url) if urlsplit(r.url).path.startswith('/api/') and r.request.method=='POST' else None)
    page.on('download',lambda d:downloads.append(d))
    def act(node):
        if touch:node.tap()
        else:node.press('Enter')
    # This is the scores demo, not a lesson bundle and not the photo scanner.
    act(q('.td-check'));expect(q('#tdChoose')).to_be_visible();act(q('#tdChoose a.td-try'))
    expect(page).to_have_url(re.compile('/sor-analysis/?\\?demo=1$'))
    expect(q('#anRes')).to_be_visible();expect(q('#anReadyTitle')).to_be_focused()
    if offline:assert requests[-1].from_service_worker and not page.evaluate('navigator.onLine')
    expect(q('#anLang')).to_have_value(lang);expect(q('#anReadyTitle')).to_contain_text('7 «А»')
    # Do not scroll or click Word until its actual initial coordinates have been measured.
    expect(q('#anCountVal')).to_have_text('5');expect(q('#anSuccessVal')).to_have_text('80%');expect(q('#anQualityVal')).to_have_text('40%')
    word=q('#anWord');expect(word).to_have_count(1);expect(q('#anLongSummary')).to_be_visible()
    expect(q('#anAnalysisDetails')).not_to_have_attribute('open','')
    expect(q('#anAnalysisDetails #anText')).not_to_be_visible()
    dims=page.evaluate("""()=>{const r=id=>document.getElementById(id).getBoundingClientRect(),b=r('anWord'),x=b.x+b.width/2,y=b.y+b.height/2;return {top:Math.round(b.y),bottom:Math.round(b.bottom),ready:Math.round(r('anReadyTitle').y),hit:document.elementFromPoint(x,y)?.closest('#anWord')!==null && !!document.elementFromPoint(x,y),viewport:innerHeight,wide:document.documentElement.scrollWidth<=innerWidth+1}}""")
    assert dims['hit'] and dims['wide'] and 0<=dims['ready']<dims['top'] and dims['bottom']<dims['viewport'],dims
    # Exact public synthetic demo source: no real pupil records or names.
    assert q('#anSheet tbody tr').evaluate_all("rows=>rows.slice(0,5).map(row=>[...row.querySelectorAll('.sg-score')].map(v=>v.value))")==[['4','4','8'],['3','3','5'],['2','2','4'],['5','5','10'],['1','1','2']]
    def file_for_double():
        n=len(downloads)
        with page.expect_download() as ref:word.dblclick(delay=30)
        result=read_docx(ref.value);page.wait_for_timeout(190);assert len(downloads)==n+1,('duplicate downloads',n,len(downloads));return result
    rows,txt,digest=file_for_double()
    # The shared secondary PDF button calls Word internally; it must neither trigger a second DOCX nor be blocked by Word's double-activation guard.
    secondary=q('#anReady [data-action=download-pdf]');expect(secondary).to_have_count(1)
    with page.expect_download() as pdf_ref:act(secondary)
    assert pdf_ref.value.suggested_filename.endswith('.pdf') and Path(pdf_ref.value.path()).read_bytes().startswith(b'%PDF-')
    def verify(rows,lang,usp,kach):
        keys=['Жұмысты жазғандар','Үлгерім','Білім сапасы','Келмеді'] if lang=='kk' else ['Писали работу','Успеваемость','Качество знаний','Отсутствовали']
        assert [rows[k] for k in keys]==['5',usp,kach,'0'],rows
    verify(rows,lang,'80%','40%');assert [rows['«'+str(n)+'»'] for n in [5,4,3,2]]==['1','1','2','1']
    assert '7 «А»' in txt and '59%' in rows.values() and '№3' in txt
    assert ('ТЖБ' if lang=='kk' else 'СОЧ') in txt and ('Әрі қарай' if lang=='kk' else 'Что делать дальше') in txt
    assert all(t not in txt for t in ['Скачать в Word','Word файлын жүктеу','Код Pro','Жоба ЖИ-сіз','Черновик собран'])
    # Optional verification against the exact pre-change source captured during this design pass.
    reference=os.environ.get('D04_BASELINE_XML')
    if reference:assert digest==sha256((Path(reference)/('d04-reference-'+lang+'.xml')).read_bytes()).hexdigest()
    # Keep the text folded until asked. Its print version must contain the actual report, not its controls.
    act(q('#anLongSummary'));expect(q('#anText')).to_be_visible();act(q('#anLongSummary'));expect(q('#anText')).not_to_be_visible()
    page.emulate_media(media='print');expect(q('#anReady')).not_to_be_visible();expect(q('#anNums table')).to_be_visible()
    assert q('#anText').evaluate("e=>e.getBoundingClientRect().height>0")
    pdf=page.pdf(format='A4');assert pdf.startswith(b'%PDF-') and len(pdf)>5000
    if which('pdftotext'):
        printed=command(['pdftotext','-','-'],input=pdf,capture_output=True,check=True).stdout.decode()
        compact=' '.join(printed.split())
        assert '7 «А»' in compact and '80%' in compact and '40%' in compact and ('Әрі қарай' if lang=='kk' else 'Что делать дальше') in compact
        assert all(t not in compact for t in ['Скачать в Word','Word файлын жүктеу','Жүктеу басталды','Начато скачивание','Код Pro','Написать текст анализа','Жоба ЖИ-сіз']),compact
    if os.environ.get('D04_PRINT_DIR'):
        (Path(os.environ['D04_PRINT_DIR'])/f'd04-{lang}-{w}-{int(offline)}.pdf').write_bytes(pdf)
    page.emulate_media(media='screen');expect(q('#anAnalysisDetails')).not_to_have_attribute('open','')
    # Return to an editable cell, change one synthetic row, and verify that an old Word cannot be downloaded.
    act(q('#anBackToScores'));expect(q('#anSheet .sg-score').first).to_be_focused()
    for fld in q('#anSheet tbody tr').nth(3).locator('.sg-score').all():fld.fill('0')
    expect(q('#anChanged')).to_be_visible();expect(q('#anRes')).not_to_be_visible();expect(word).not_to_be_visible()
    act(q('#anGo'));expect(q('#anReadyTitle')).to_be_focused();expect(q('#anChanged')).not_to_be_visible()
    expect(q('#anSuccessVal')).to_have_text('60%');expect(q('#anQualityVal')).to_have_text('20%')
    with page.expect_download() as edit:act(word)
    updated,_,_=read_docx(edit.value);verify(updated,lang,'60%','20%')
    # Interface and document language remain separate; switch only the report and check its real rows.
    alt='ru' if lang=='kk' else 'kk';q('#anLang').select_option(alt)
    with page.expect_download() as altd:act(word)
    translated,_,_=read_docx(altd.value);verify(translated,alt,'60%','20%')
    assert not api,api
    return 'Word top='+str(dims['top'])+' bottom='+str(dims['bottom'])+'; XML '+digest[:16]+'; edits 80/40 -> 60/20, one download/double click, accessible print'
if __name__=='__main__':
    sys.exit(h.run_checks([('D04','/',run)]))
