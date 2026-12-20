"""R16–R18 partial baseline; normal UI flows on synthetic account, no external services."""
from pathlib import Path
from runpy import run_path
from os import environ
import re
from playwright.sync_api import sync_playwright, expect

T = run_path(str(Path(__file__).with_name("release-account-history-browser.py")))
with T["H"]["serve"]() as port, sync_playwright() as w:
    origin = f"http://127.0.0.1:{port}"
    browser = w.chromium.launch(executable_path=environ["CHROME"], args=[
        "--no-sandbox", "--disable-background-networking", "--no-proxy-server",
        "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"])
    for lang, width in [("ru",390), ("ru",1280), ("kk",390), ("kk",1280)]:
        ctx = browser.new_context(viewport={"width":width, "height":844}, has_touch=width<700,
                                  service_workers="block", timezone_id="Asia/Atyrau")
        T["mock_provider"](ctx, origin)
        p = ctx.new_page()
        q = p.locator

        def go(path, frag=""):
            p.goto(origin + path + "?lang=" + lang + frag)

        def act(el):
            el.tap() if width<700 else el.press("Enter")

        go("/my/", "#files")
        q("#tfLogin").fill("demo_alpha")
        q("#tfPass").fill("local-fixture-demo")
        q("#tfTrust").check()
        act(q("#tfForm button[type=submit]"))
        expect(q("#tfUser")).to_have_text("demo_alpha")
        go("/lesson/", "#memory")
        pairs = [("5А","Математика","Доли"), ("5А","Физика","Физические явления"),
                 ("5Б","Математика","Периметр"), ("7Ә","Қазақстан тарихы","Қалалар")]
        for grade, subject, topic in pairs:
            act(q("#addClass"))
            q("#newGrade").fill(grade)
            q("#newSubject").fill(subject)
            act(q("#newClass .primary"))
            q("#topic").fill(topic)
        p.reload()
        expect(q("#classChoices button")).to_have_count(4)
        for grade, subject, topic in pairs:
            act(p.get_by_role("button", name=f"{grade} · {subject}", exact=True))
            expect(q("#topic")).to_have_value(topic)
        print("PASS class pairs", lang, width, flush=True)

        go("/sor-builder/")
        act(q("#sbExample"))
        q("#sbSection").fill("Учебный раздел 5А")
        q("#sbGrade").fill("5А")
        q("#sbSection").focus()
        expect(q("#sbSaved")).to_have_class(re.compile(r"\bok\b"))
        source = q("#sbWorks").input_value()
        assert source
        act(q("#sbDup"))
        expect(q("#sbGrade")).to_be_focused()
        q("#sbGrade").fill("5Б")
        q("#sbSection").fill("Раздел 5Б")
        q("#sbGrade").focus()
        expect(q("#sbSaved")).to_have_class(re.compile(r"\bok\b"))
        copy = q("#sbWorks").input_value()
        assert copy and copy != source
        q("#sbWorks").select_option(source)
        expect(q("#sbGrade")).to_have_value("5А")
        expect(q("#sbSection")).to_have_value("Учебный раздел 5А")
        q("#sbWorks").select_option(copy)
        expect(q("#sbGrade")).to_have_value("5Б")
        expect(q("#sbSection")).to_have_value("Раздел 5Б")
        print("PASS sbDup", lang, width, flush=True)

        go("/lesson/", "#week")
        q("#start").fill("2027-01-31")
        act(q("#sample-week"))
        first = q("#result-week .part h3").first
        expect(first).to_be_visible()
        before = first.inner_text()
        row_id = q("#result-week").get_attribute("data-id")
        act(q("#shift"))
        after = first.inner_text()
        assert "31" in before and "1" in after and row_id == q("#result-week").get_attribute("data-id") and before != after, (before, after, row_id)
        print("PASS week shift", lang, width, before, "→", after, flush=True)
        ctx.close()
    browser.close()
