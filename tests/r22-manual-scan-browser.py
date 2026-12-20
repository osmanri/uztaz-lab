"""R22 preflight: only explicitly accepted sheets may enter the teacher's score table.
Uses the ordinary scan tab and locally rasterized fake marks, not real school records.
CHROME=/path/to/chromium python tests/r22-manual-scan-browser.py
"""
import os
from pathlib import Path
from runpy import run_path
from playwright.sync_api import sync_playwright, expect

F = run_path(str(Path(__file__).with_name("scan-sheet-fixtures-baseline.py")))

def run(browser, origin, lang, width, include_second):
    ctx = browser.new_context(viewport={"width": width, "height": 850},
                              has_touch=width < 700, service_workers="block")
    def local(route):
        if route.request.url.startswith(origin + "/"):
            return route.continue_()
        return route.abort()
    ctx.route("**/*", local)
    try:
        p = ctx.new_page()
        p.set_default_timeout(7500)
        q = p.locator
        def act(el):
            el.tap() if width < 700 else el.press("Enter")
        p.goto(origin + "/lesson/?lang=" + lang)
        expect(q("html")).to_have_attribute("lang", lang)
        act(q("#to-scan"))
        expect(q("#scan")).to_be_visible()
        q("#key").fill("ABCD")
        form = F["raster"](p)
        def upload(name, rows):
            q("#photo").set_input_files({"name": name, "mimeType": "image/png",
                "buffer": F["encoded"](F["paint"](form.copy(), rows))})
            expect(q("#review")).to_be_visible()
        marks, confirm = q("#marks select"), q("#confirmScan")
        batch = q("#batch > div:not(.actions)")
        upload("first.png", ["B", "C", "C", "D"])
        expect(confirm).to_be_enabled()
        expect(batch).to_have_count(0)
        expect(q("#analyze")).to_have_count(0)
        act(confirm)
        expect(batch).to_have_text(["№1 · 0 0 1 1 · 2/4"])
        upload("second.png", ["AD", "", "A", "D"])
        assert marks.evaluate_all("(xs) => xs.map(x => x.value)") == ["?", "?", "A", "D"]
        expect(q("#marks canvas")).to_have_count(2)
        for i in range(2):
            label = ("Фрагмент строки " if lang == "ru" else "Жол үзіндісі ") + str(i+1) + " · A B C D"
            expect(q("#marks canvas").nth(i)).to_have_accessible_name(label)
            expect(marks.nth(i)).to_have_accessible_description(label)
        expect(confirm).to_be_disabled()
        marks.nth(0).select_option("A")
        expect(confirm).to_be_disabled()
        marks.nth(1).select_option("-")
        expect(confirm).to_be_enabled()
        expect(batch).to_have_count(1)
        if include_second:
            # A teacher can revise a provisional answer and require review again.
            marks.nth(0).select_option("?")
            expect(confirm).to_be_disabled()
            marks.nth(0).select_option("A")
            expect(confirm).to_be_enabled()
            act(confirm)
            expect(batch).to_have_text(["№1 · 0 0 1 1 · 2/4", "№2 · 1 0 0 1 · 2/4"])
        # Without clicking confirm on the second sheet, the first result is still
        # transferable; the second, even though ready and worth the same total, is not.
        with p.expect_navigation(wait_until="domcontentloaded"):
            act(q("#analyze"))
        expect(q("#anSheet .sg-score").first).to_have_value("0")
        def table():
            return q("#anSheet tr").evaluate_all("""rs => rs.map(r => [...r.querySelectorAll('input.sg-score')].map(x=>x.value)).filter(xs=>xs.some(x=>x!==''))""")
        expected = [["0","0","1","1"]] + ([["1","0","0","1"]] if include_second else [])
        assert table() == expected, (table(), expected)
        print("PASS", lang, width, "confirmed" if include_second else "left unconfirmed", expected, flush=True)
    finally:
        ctx.close()

if __name__ == "__main__":
    with F["H"]["serve"]() as port, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ["CHROME"], args=[
            "--no-sandbox", "--disable-background-networking", "--no-proxy-server",
            "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"])
        try:
            for lang in ("ru", "kk"):
                for width in (390, 1280):
                    for confirm_second in (False, True):
                        run(browser, f"http://127.0.0.1:{port}", lang, width, confirm_second)
        finally:
            browser.close()
