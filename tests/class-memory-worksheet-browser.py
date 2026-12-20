"""Class-memory student and teacher variants via the normal lesson entry, with toy data."""
from functools import partial
from http.server import ThreadingHTTPServer
from io import BytesIO
import os
from pathlib import Path
from runpy import run_path
from shutil import which
from threading import Thread
from xml.etree import ElementTree as ET
from zipfile import ZipFile

import fitz
from playwright.sync_api import expect, sync_playwright

S = run_path(str(Path(__file__).with_name("timeline-and-map-browser.py")))
ROOT = Path(os.getenv("TEST_WEB_ROOT", S["ROOT"]))
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
NOTE = "TEACHER-ONLY-SYNTHETIC-REVIEW-NOTE"
TASK = "PUPIL-SYNTHETIC-WORKSHEET-TASK"
KEY = "TEACHER-SYNTHETIC-KEY"
EXPLAIN = "TEACHER-SYNTHETIC-INSTRUCTIONS"


def exercise(browser, origin, lang, width, offline):
    ctx = browser.new_context(viewport={"width": width, "height": 844}, has_touch=width == 390,
                              service_workers="allow", reduced_motion="reduce", accept_downloads=True)
    try:
        page = ctx.new_page()
        page.add_init_script("window.print = () => { window.printInvocations = (window.printInvocations || 0) + 1; }")
        q = page.locator
        url = f"{origin}/lesson/?lang={lang}"
        if offline:
            page.goto(url + "#memory")
            S["wait_for_cache"](page, ["/lesson/"])
            ctx.set_offline(True)
            response = page.goto(url + "&round=prepared#memory")
            assert response.from_service_worker and response.headers.get("server-timing") == "ul-saved"
        else:
            page.goto(url + "#memory")
        for key, val in {"subject": "Math", "grade": "7A", "topic": "Дроби" if lang == "ru" else "Бөлшектер",
                         "note": NOTE}.items():
            q("#" + key).fill(val)
        q("#quick").click()
        panel = q("#result-bridge")
        selected = panel.locator('[role="tab"][aria-selected="true"]')
        expect(selected).to_have_attribute("data-view", "student")
        for part in ("resume", "explain", "key"):
            expect(panel.locator(f'[data-part="{part}"]')).to_be_hidden()
            expect(q("#print-" + part)).to_be_hidden()
        expect(panel.locator("[data-bridge-note]")).to_be_hidden()
        for part in ("retry", "before", "home"):
            expect(panel.locator(f'[data-part="{part}"]')).to_be_visible()

        def set_part(part, marker):
            q("#edit-" + part).click()
            panel.locator(f'[data-part="{part}"] textarea').fill(marker)
            q("#edit-" + part).click()
            expect(panel.locator(f'[data-part="{part}"] .content')).to_have_text(marker)

        def word():
            with page.expect_download() as download:
                q("#word-bridge").click()
            assert download.value.failure() is None and download.value.suggested_filename.endswith(".docx")
            with ZipFile(download.value.path()) as z:
                assert z.testzip() is None
                return " ".join(node.text or "" for node in ET.fromstring(z.read("word/document.xml")).iter(W + "t"))

        def print_text(part):
            count = page.evaluate("window.printInvocations || 0")
            q("#print-" + part).click()
            assert page.evaluate("window.printInvocations") == count + 1
            print_markup = q("#print").inner_html()
            with fitz.open(stream=page.pdf(format="A4"), filetype="pdf") as pdf:
                text = "\n".join(pg.get_text() for pg in pdf)
            return print_markup, text

        set_part("retry", TASK)
        panel.locator('[role="tab"][data-view="key"]').click()
        expect(selected).to_have_attribute("data-view", "key")
        recorded = panel.locator("[data-bridge-note]")
        recorded.locator("summary").click()
        expect(recorded).to_contain_text(NOTE)
        expect(panel.locator('[data-part="resume"] .content')).to_contain_text(NOTE)
        set_part("key", KEY)
        set_part("explain", EXPLAIN)
        teacher = word()
        assert all(x in teacher for x in (NOTE, KEY, EXPLAIN)) and TASK not in teacher
        for form in print_text("resume"):
            assert NOTE in form and TASK not in form
        panel.locator('[role="tab"][data-view="student"]').click()
        expect(q("#print")).to_be_empty()
        expect(selected).to_have_attribute("data-view", "student")
        expect(recorded).to_be_hidden()
        for part in ("resume", "explain", "key"):
            expect(q("#print-" + part)).to_be_hidden()
        for form in (panel.inner_text(), word(), *print_text("retry")):
            assert TASK in form and not any(x in form for x in (NOTE, KEY, EXPLAIN)), form[:350]
        print("PASS", lang, width, "prepared-offline" if offline else "local-online",
              "teacher/student screen, real DOCX and A4 PDF; only intended content", flush=True)
    finally:
        ctx.close()


if __name__ == "__main__":
    s = ThreadingHTTPServer(("127.0.0.1", 0), partial(S["Quiet"], directory=str(ROOT)))
    t = Thread(target=s.serve_forever, daemon=True)
    t.start()
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path=os.getenv("CHROME") or which("chromium"),
                args=["--no-sandbox", "--no-proxy-server", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"])
            for lang in os.getenv("TEST_LANGS", "ru,kk").split(","):
                for width in map(int, os.getenv("TEST_WIDTHS", "390,1280").split(",")):
                    for offline in (False, True) if not os.getenv("TEST_ONLINE_ONLY") else (False,):
                        exercise(b, f"http://127.0.0.1:{s.server_port}", lang, width, offline)
            b.close()
    finally:
        s.shutdown()
        s.server_close()
        t.join()
