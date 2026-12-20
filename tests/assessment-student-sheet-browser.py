"""R10 software preflight: the actual DOCX after switching key -> student A/B.
Uses synthetic tasks and loopback HTTP. Does not certify installed Word or a printer.
CHROME=/path/to/chromium python tests/assessment-student-sheet-browser.py
"""
from functools import partial
from http.server import ThreadingHTTPServer
import os
import re
from pathlib import Path
from runpy import run_path
from shutil import which
from threading import Thread
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
H = run_path(str(HERE / 'timeline-and-map-browser.py'))
W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
PROMPTS = ('Расположите фигуры по цвету.', 'Разложите фигуры по размеру.')
KEYS = ('Фиолетовый круг', 'Синий квадрат')
RUBRIC = ('Отличает признаки фигур', 'Правильно указывает признак')
LONG = 'Синтетическая работа по геометрии: сопоставление фигур и их признаков'

def doc_text(download):
    assert download.failure() is None and download.suggested_filename.endswith('.docx')
    with ZipFile(download.path()) as z:
        assert z.testzip() is None
        return ' '.join(node.text or '' for node in ET.fromstring(
            z.read('word/document.xml')).iter(W + 't'))

def run(page, lang, width):
    q = page.locator
    q('.td-more a[href="/sor-builder"]').click()
    expect(q('#sbImport')).not_to_have_text('')
    expect(q('html')).to_have_attribute('lang', re.compile(rf'^{lang}(?:-[A-Za-z]{{2}})?$'))
    q('#sbNew').click()
    q('#sbSubj').fill(LONG)
    q('#sbGrade').fill('7Ә')
    q('#sbSection').fill('Цвет и размер')
    fields = {'goal': 'Классификация фигур', 'criterion': RUBRIC[0], 'd': RUBRIC[1],
              'textA': PROMPTS[0], 'textB': PROMPTS[1], 'answerA': KEYS[0], 'answerB': KEYS[1]}
    for field, value in fields.items():
        q(f'#sbRows [data-f="{field}"][data-i="0"]').fill(value)

    def export(view):
        tab = q(f'#sbTabs [data-view="{view}"]')
        tab.click()
        expect(tab).to_have_attribute('aria-selected', 'true')
        screen = q('#sbPreview').inner_text()
        with page.expect_download() as event:
            q('#sbWord').click()
            confirm = q('dialog.ui-sheet[open]')
            if confirm.is_visible():
                confirm.locator('.ui-row').last.click()
        down = event.value
        evidence = os.environ.get('R10_EVIDENCE')
        if evidence:
            Path(evidence).mkdir(parents=True, exist_ok=True)
            down.save_as(Path(evidence) / f'{lang}-{width}-{view}.docx')
        return screen, doc_text(down)
    # Read a teacher sheet before each student sheet. Verify both actual document and visible preview,
    # and positively require the expected task to avoid a vacuous "empty output is safe" pass.
    for idx, variant in enumerate(('A', 'B')):
        for text in export('key'):
            assert all(s in text for s in (*KEYS, *RUBRIC, LONG)), text[:180]
        for text in export(variant):
            assert LONG in text and '7Ә' in text and PROMPTS[idx] in text, text[:180]
            assert all(s not in text for s in (*KEYS, *RUBRIC, PROMPTS[1-idx])), text[:180]
    print(f'PASS R10 {lang} {width} key→A, key→B: UI + four actual DOCX', flush=True)

if __name__ == '__main__':
    server = ThreadingHTTPServer(('127.0.0.1',0),partial(H['Quiet'],directory=str(H['ROOT'])))
    thread = Thread(target=server.serve_forever,daemon=True)
    thread.start()
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('CHROME') or which('chromium'),
                args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'])
            for lang in ('ru','kk'):
                for width in (390,1280):
                    ctx=browser.new_context(viewport={'width':width,'height':844},has_touch=width==390,
                                            reduced_motion='reduce',accept_downloads=True)
                    try:
                        page=ctx.new_page()
                        page.goto(f'http://127.0.0.1:{server.server_port}/?lang={lang}')
                        run(page,lang,width)
                    finally:
                        ctx.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()
        thread.join()
