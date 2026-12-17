"""Master A06: XLSX XML -> real teacher grid -> class/school DOCX; class CSV when available.

Run with Playwright and openpyxl installed:
    CHROME=/path/to/chrome-headless-shell TEST_WIDTHS=390,1280 \
      A06_EVIDENCE=/tmp/score-a06 python3 -u tests/score-report-browser.py
Evidence uses only synthetic records. LibreOffice rendering is a separate check:
    soffice --headless --convert-to pdf --outdir /tmp/score-a06 /tmp/score-a06/*.docx
Requires neither a server account nor Microsoft Office.
"""
from collections import Counter, defaultdict
from decimal import Decimal, ROUND_HALF_UP
from hashlib import sha256
from http.server import ThreadingHTTPServer
from io import StringIO
from pathlib import Path
from runpy import run_path
from xml.etree import ElementTree as ET
from zipfile import ZipFile
import csv
import os
import re
import sys
import tempfile
from urllib.parse import urlsplit

from openpyxl import Workbook
from playwright.sync_api import expect

COMMON = run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
X = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
LONG = 'Қазақстан тарихы және мәдени мұра: өңірлердің әлеуметтік-экономикалық дамуы'
SUBJECT = 'Қазақстан тарихы'
SCORE = (0, 8, 13, 17, 20, 'Н', 'Ж')
SCORE25 = (20, 8, 13, 17, 0, 'Н', 'Ж') + SCORE + (0, 8, 13, 17, 20) * 2 + (12.5,)
CLASSES = ('7Ә', '5А', '5Б')
MARKER = 'A06_SYNTHETIC_NAME'
EVIDENCE = os.environ.get('A06_EVIDENCE')


def read_xlsx(path, number, width):
    """Parse the physical Excel XML, including numeric types and omitted blank cells."""
    with ZipFile(path) as z:
        assert z.testzip() is None
        raw = z.read(f'xl/worksheets/sheet{number}.xml')
    rows = []
    for row in ET.fromstring(raw).findall(f'{X}sheetData/{X}row'):
        vals = [''] * width
        for c in row.findall(f'{X}c'):
            idx = ord(c.attrib['r'][0]) - ord('A')
            if c.get('t') == 'inlineStr':
                vals[idx] = ''.join(t.text or '' for t in c.iter(X+'t'))
            elif c.find(X+'v') is not None:
                assert c.get('t') == 'n', c.attrib
                vals[idx] = Decimal(c.findtext(X+'v'))
        rows.append(vals)
    return rows


def fixtures(path):
    book = Workbook()
    a = book.active; a.title = 'Control'
    b = book.create_sheet('Class 25')
    school = book.create_sheet('School 25')
    tasks = book.create_sheet('Gaps by task')
    dense = book.create_sheet('School 25 groups')
    for val in SCORE: a.append([val])
    for i, val in enumerate(SCORE25):
        b.append([MARKER if i == 0 else None, val])
        # Optional names are actually blank on the 25-row school sheet.
        school.append([CLASSES[i % 3], LONG if i % 3 == 0 else SUBJECT, None, val])
    for vals in ((5, 5, 10), (0, 3, 7), (4, None, 9), ('Н', None, None)): tasks.append(vals)
    for i in range(1, 26):
        dense.append([CLASSES[i % 3], f'{LONG if i == 25 else SUBJECT} A06G{i:02}', None, 20 if i % 2 else 8])
    book.save(path)
    arrays = [read_xlsx(path, num, width) for num, width in enumerate([1, 2, 4, 3, 4], 1)]
    assert [len(x) for x in arrays] == [7, 25, 25, 4, 25]
    assert arrays[0][0][0] == Decimal(0) and arrays[1][-1][-1] == Decimal('12.5')
    assert all(r[2] == '' for r in arrays[2]) and arrays[3][2] == [4, '', 9]
    return arrays


def rounded(v, ndigits=1):
    return v.quantize(Decimal(1).scaleb(-ndigits), rounding=ROUND_HALF_UP)


def expected(scores):
    present = [v for v in scores if isinstance(v, Decimal)]
    marks = [2 + sum(v * 5 >= t for t in (40, 65, 85)) for v in present]
    hist = Counter(marks)
    n = len(present)
    return dict(n=n, absent=len(scores)-n, total=sum(present), avgScore=sum(present)/n,
                avgPercent=rounded(sum(present)*5/n), g=hist,
                passRate=rounded(Decimal(n-hist[2])*100/n),
                quality=rounded(Decimal(hist[4]+hist[5])*100/n),
                sou=rounded(Decimal(sum(hist[k] * wt for k, wt in [(2,16),(3,36),(4,64),(5,100)]))/n),
                avgMark=rounded(Decimal(sum(marks))/n, 2))


def dc(v):
    return format(v.normalize(), 'f').replace('.', ',') if isinstance(v, Decimal) else str(v)


def cell_text(elem):
    return ''.join(x.text or '' for x in elem.iter(W+'t'))


def parse_docx(path):
    with ZipFile(path) as z:
        assert z.testzip() is None
        assert {'word/document.xml', 'word/styles.xml', '[Content_Types].xml', '_rels/.rels'} <= set(z.namelist())
        doc = ET.fromstring(z.read('word/document.xml'))
    body = doc.find(W+'body')
    first = body.find(W+'p')
    assert first.find(f'{W}pPr/{W}pStyle').get(W+'val') == 'Title'
    tables = body.findall(W+'tbl')
    assert len(tables) == 1
    tab = tables[0]
    rows = tab.findall(W+'tr')
    assert all(r.find(f'{W}trPr/{W}cantSplit') is not None for r in rows)
    pg = body.find(f'{W}sectPr/{W}pgSz')
    assert [pg.get(W+k) for k in ['w','h']] == ['11906','16838']
    matrix = [[cell_text(c) for c in r.findall(W+'tc')] for r in rows]
    return cell_text(first), matrix, cell_text(doc), tab, sha256(path.read_bytes()).hexdigest()[:12]


def verify(page, lang, offline):
    q = page.locator
    kk = lang == 'kk'
    width = page.viewport_size['width']
    dest = Path(EVIDENCE or tempfile.mkdtemp(prefix='score-a06-'))
    dest.mkdir(exist_ok=True, parents=True)
    lane = f'{lang}-{width}-{"cold" if offline else "warm"}'
    arrays = fixtures(dest/f'{lane}-synthetic.xlsx')
    reqs, nav = [], []
    page.on('request', lambda r: reqs.append(r.url) if r.method != 'GET' or urlsplit(r.url).path.startswith('/api/') else None)
    page.on('response', lambda r: nav.append(r) if r.request.is_navigation_request() else None)
    touch = page.evaluate('navigator.maxTouchPoints>0')
    def act(s):
        e = q(s)
        if touch: e.tap()
        else: e.press('Enter')
    act('.td-check')
    expect(q('#tdChoose')).to_be_visible()
    act('#tdChoose a[href="/sor-analysis"]')
    expect(q('#anSheet .sg-score').first).to_be_visible()
    if offline:
        assert nav[-1].from_service_worker and not page.evaluate('navigator.onLine')
        # The real link above is exercised. Cache proof also uses an unseen URL,
        # so an HTTP disk-cache response cannot satisfy the cold case by accident.
        origin = re.match(r'^https?://[^/]+',page.url)[0]
        fresh = page.goto(origin+f'/sor-analysis?lang={lang}&a06_cold={width}',wait_until='domcontentloaded')
        assert fresh.from_service_worker and fresh.headers.get('server-timing')=='ul-saved', fresh.headers
        source = Path(__file__).resolve().parents[1]/'sor-analysis/index.html'
        assert sha256(fresh.body()).digest() == sha256(source.read_bytes()).digest()
        expect(q('#anSheet .sg-score').first).to_be_visible()
    assert q('#anLang').input_value()==lang

    def snapshot(prefix):
        return q(f'#{prefix}Sheet tbody tr').evaluate_all("rows=>rows.map(r=>Array.from(r.querySelectorAll('input'),e=>e.value))")

    def paste(prefix, matrix, col=0, approve=None):
        text = '\n'.join('\t'.join(dc(v) for v in row) for row in matrix)
        observed = []
        def answer(dialog):
            observed.append(dialog.message)
            dialog.accept() if approve else dialog.dismiss()
        page.on('dialog',answer)
        try:
            # The OS clipboard is not connected to the cloud driver. Only transport is emulated;
            # run the page's actual paste handler on the focused, rendered cell.
            f = q(f'#{prefix}Sheet tbody tr').first.locator('input').nth(col)
            f.focus()
            f.evaluate("""(el,text)=>{const dt=new DataTransfer();dt.setData('text/plain',text);el.dispatchEvent(
              new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:dt}));}""", text)
        finally:
            page.remove_listener('dialog',answer)
        assert bool(observed) == (approve is not None), observed

    def doc(button, label):
        with page.expect_download() as d: act(button)
        assert d.value.failure() is None and d.value.suggested_filename.endswith('.docx')
        path = dest/f'{lane}-{label}.docx'
        d.value.save_as(path)
        return parse_docx(path)

    def dom_table(sel):
        return q(sel).evaluate('t=>[...t.rows].map(r=>[...r.cells].map(c=>c.textContent.trim()))')

    def class_report(expectation, label):
        expect(q('#anReadyTitle')).to_be_focused()
        title, rows, content, _, digest = doc('#anWord',label)
        assert title == q('#anPrintHeading').text_content(), title
        assert rows == dom_table('#anNums table')
        matrix = dict(rows)
        keys = ('Жұмысты жазғандар','Келмеді','Орындаудың орташа пайызы','Үлгерім','Білім сапасы','ОДД','Орташа баға') if kk else (
            'Писали работу','Отсутствовали','Средний процент выполнения','Успеваемость','Качество знаний','СОУ','Средняя оценка')
        vals = [dc(expectation[k])+('%' if i in (2,3,4,5) else '')
                for i,k in enumerate(['n','absent','avgPercent','passRate','quality','sou','avgMark'])]
        assert [matrix[k] for k in keys] == vals, matrix
        assert [matrix[f'«{v}»'] for v in (5,4,3,2)] == [str(expectation['g'][v]) for v in (5,4,3,2)]
        assert MARKER not in content and 'Код Pro' not in content
        return title,digest

    # Exact master control 0/8/13/17/20 plus Cyrillic Н and Ж.
    expect(q('#anSubj')).to_have_value('')
    expect(q('#anGrade')).to_have_value('')
    expect(q('#anPeriod')).to_have_value('')
    assert [q(f'#anT{i}').input_value() for i in (3,4,5)] == ['40','65','85']
    assert q('#anMax').input_value() == '20'
    act('#anGo')
    expect(q('#anRes')).to_be_hidden()
    paste('an',arrays[0],col=1)
    act('#anGo')
    control = expected([r[0] for r in arrays[0]])
    assert tuple(control[k] for k in ['n','absent','total','avgScore','avgPercent','passRate','quality','sou','avgMark']) == (
        5,2,58,Decimal('11.6'),58,80,60,Decimal('63.2'),Decimal('3.8'))
    title,digest = class_report(control,'class-blank')
    assert title == ('Талдау ТЖБ' if kk else 'Анализ СОЧ'),repr(title)

    previous = snapshot('an')
    paste('an',arrays[1],approve=False); assert snapshot('an') == previous
    paste('an',arrays[1],approve=True)
    expect(q('#anSheet tbody tr')).to_have_count(25)
    act('#anSheet [data-do=undo]'); assert snapshot('an') == previous
    paste('an',arrays[1],approve=True)
    assert snapshot('an') == [[dc(v) for v in row] for row in arrays[1]]
    last = q('#anSheet tbody tr').last
    expect(last.locator('.sg-percent')).to_have_text('62,5%')
    q('#anSubj').fill(LONG);q('#anGrade').fill('7Ә')
    act('#anGo')
    class25 = expected([r[-1] for r in arrays[1]])
    class_title,class_hash = class_report(class25,'class-long')
    assert class_title.endswith(' · '+LONG+' · 7Ә') and ', ' not in class_title
    with page.expect_download() as dl: act('#anCsv')
    assert dl.value.suggested_filename.endswith('.csv')
    raw = Path(dl.value.path()).read_bytes()
    (dest/f'{lane}-class.csv').write_bytes(raw)
    assert raw.startswith(b'\xef\xbb\xbf') and MARKER.encode() not in raw
    rows = list(csv.reader(StringIO(raw.decode('utf-8-sig')),delimiter=';'))
    assert len(rows) == 26 and rows[-1] == ['25','12,5','62,5','3'], rows[-1]
    for i,(_,score) in enumerate(arrays[1],1):
        expected_row = [str(i),'','', 'Ж' if kk else 'Н'] if isinstance(score,str) else [
            str(i), dc(score), dc(score*5), str(2+sum(score*5>=t for t in [40,65,85]))]
        assert rows[i]==expected_row, (rows[i],expected_row)
    assert sum(Decimal(r[1].replace(',','.')) for r in rows[1:] if r[1]) == class25['total']

    def school_report(sheet, label, period):
        q('#scPeriod').fill(period)
        paste('sc',sheet,approve=True if label=='school-25-groups' else None)
        assert snapshot('sc') == [[dc(v) for v in row] for row in sheet]
        act('#scGo')
        expect(q('#scRes')).to_be_visible()
        title, rows, content, tab, digest = doc('#scWord',label)
        assert title == (('Жиынтық есеп ТЖБ' if kk else 'Сводный отчёт по итогам СОЧ') + (' '+period.strip() if period.strip() else '')), repr(title)
        assert rows == dom_table('#scOut table') and all(MARKER not in t for t in (title,content))
        grouped = defaultdict(list)
        for cls,subject,_,score in sheet:
            if isinstance(score,Decimal): grouped[(cls,subject)].append(score)
        assert len(rows) == len(grouped)+2
        def school_values(s):
            return [str(s['n']),*[str(s['g'][v]) for v in (5,4,3,2)],*[dc(s[k])+'%' for k in ('passRate','quality','sou')],dc(s['avgMark'])]
        for cls,subject,*vals in rows[1:-1]:
            assert vals == school_values(expected(grouped[(cls,subject)])), (cls,subject,vals)
        total = expected([r[-1] for r in sheet])
        assert rows[-1] == ['Мектеп бойынша' if kk else 'По школе',*school_values(total)]
        assert ('Келмегендер саны' if kk else 'Пропущено по отсутствию')+' — '+str(total['absent']) in content
        grid = [int(c.get(W+'w')) for c in tab.findall(f'{W}tblGrid/{W}gridCol')]
        assert len(grid)==11 and sum(grid)==9600 and grid[0]>=765 and grid[1]>=3*grid[3], grid
        assert tab.find(f'{W}tr/{W}trPr/{W}tblHeader') is not None
        assert tab.findall(W+'tr')[-1].find(f'{W}tc/{W}tcPr/{W}gridSpan').get(W+'val')=='2'
        return digest

    act('#scGo');expect(q('#scRes')).to_be_hidden()
    school_hash = school_report(arrays[2],'school-long','  ')
    if not offline:
        school_report(arrays[4],'school-25-groups',' 2-тоқсан ' if kk else ' 2 четверть ')

    # The contiguous Excel transfer keeps the middle blank; no shifting 9 left.
    if not offline:
        q('#anMode').select_option('tasks')
        assert [f.input_value() for f in q('#anSheet .sg-config input').all()] == [str(v) for v in arrays[3][0]]
        paste('an',arrays[3][1:],col=1)
        assert snapshot('an')[1][1:] == ['4','','9']
        act('#anGo')
        missing = q('#anSheet tbody tr').nth(1).locator('.sg-score').nth(1)
        expect(missing).to_have_attribute('aria-invalid','true');expect(missing).to_be_focused()
        expect(q('#anRes')).to_be_hidden()
        missing.fill('6');act('#anGo')
        expect(missing).to_have_attribute('aria-invalid','true');expect(q('#anRes')).to_be_hidden()
        assert snapshot('an')[1][1:] == ['4','6','9']
        missing.fill('5')
        expect(q('#anSheet .sg-notice')).to_have_text('')
        expect(q('#anGo')).to_be_enabled()
        # Exercise the keyboard recovery path after the input error.
        q('#anGo').press('Enter')
        expect(q('#anGo')).to_have_attribute('data-state','done')
        expect(q('#anRes')).to_be_visible()
        expect(q('#anCountVal')).to_have_text('2')
    assert not reqs, reqs
    assert page.locator('html').evaluate('e=>e.scrollWidth<=innerWidth+1')
    if not EVIDENCE:
        import shutil
        shutil.rmtree(dest)
    return f'control 5/2/58/11,6/58%/80%/60%/63,2%/3,8; 25 rows; 12,5→62,5%; XLSX XML, CSV, DOM, DOCX {digest}/{class_hash}/{school_hash}'


class FixtureServer(ThreadingHTTPServer):
    active = None
    disconnected = False

    def __init__(self,*args,**kwargs):
        super().__init__(*args,**kwargs)
        FixtureServer.active = self

    def process_request(self,request,client_address):
        # Context offline alone may not stop a service worker's attempt at the origin.
        if self.disconnected: self.shutdown_request(request)
        else: super().process_request(request,client_address)


def verify_disconnected(page,lang,offline):
    fixture = FixtureServer.active
    fixture.disconnected = offline
    try: return verify(page,lang,offline)
    finally: fixture.disconnected = False


if __name__ == '__main__':
    # Home is the entry point; require the analysis route in the prepared cache.
    original = COMMON['wait_for_cache']
    run = COMMON['run_checks']
    run.__globals__['ThreadingHTTPServer'] = FixtureServer
    run.__globals__['wait_for_cache'] = lambda page,routes:original(page,[*routes,'/sor-analysis/'])
    sys.exit(run([('A06','/',verify_disconnected)]))
