"""R22 local practice link and teacher-approved reader; functional, synthetic data only."""
import os
import re
from pathlib import Path
from runpy import run_path
from playwright.sync_api import expect, sync_playwright

H = run_path(str(Path(__file__).with_name("file-cold-start-browser.py")))

def run(browser, origin, lang, width):
    def local_context():
        ctx = browser.new_context(viewport={"width": width, "height": 850},
            has_touch=width < 700, service_workers="block")
        ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin + "/") else r.abort())
        return ctx
    def act(el):
        el.tap() if width < 700 else el.press("Enter")
    teacher, guest = local_context(), local_context()
    try:
        p, student = teacher.new_page(), guest.new_page()
        p.set_default_timeout(7000)
        student.set_default_timeout(7000)
        q, g = p.locator, student.locator
        question = "2 + 3 = ?"
        p.goto(origin + "/constructor/?lang=" + lang)
        q("#qzTitle").fill("5А · 2 + 3")
        q(".qz-qt").fill(question)
        q(".qz-ot").nth(0).fill("5")
        q(".qz-ot").nth(1).fill("4")
        q("input[type=radio]").first.check()
        act(q("#qzMake"))
        link = q("#qzLink").input_value()
        assert link.startswith(origin + "/play#d=")
        # Recipient chooses their own UI language; follow the actual generated link.
        student.goto(origin + "/play/?lang=" + lang)
        student.goto(link)
        expect(g("html")).to_have_attribute("lang", re.compile("^"+lang+"(?:-|$)"))
        expect(g("#plName")).to_have_value("")
        act(g("#plStart"))
        expect(g(".pl-q")).to_have_text(question)
        act(g('[data-k="0"]'))
        act(g("#plNext"))
        assert g("#plCard h2").inner_text().strip().startswith("1")
        act(g("#plAgain"))
        act(g('[data-k="1"]'))
        act(g("#plNext"))
        assert g("#plCard h2").inner_text().strip().startswith("0")

        condition = "Сравни 3/4 и 1/2." if lang == "ru" else "3/4 пен 1/2 бөлшектерін салыстыр."
        selected = "Запиши результат." if lang == "ru" else "Нәтижесін жаз."
        unselected = "Шаг для сверки." if lang == "ru" else "Салыстыру қадамы."
        p.goto(origin + "/app/adapted-task-builder.html?lang=" + lang)
        q("#inputOriginalTask").fill(condition)
        q("#inputObjective").fill("Дроби" if lang == "ru" else "Бөлшектер")
        act(q("#btnGenerateAdapted"))
        q("#wsAdaptedText").fill(condition)
        steps = q(".step-title-input")
        steps.nth(0).fill(selected)
        steps.nth(1).fill(unselected)
        launch = q("#openTaskReader")
        expect(launch).to_be_disabled()
        q("#teacherReviewConfirm").check()
        q("#readerPickSteps input").nth(0).check()
        with teacher.expect_page() as opening:
            act(launch)
        reader = opening.value
        r = reader.locator
        expect(r("#readerBodyText")).to_have_text(condition)
        act(r("#taskNext"))
        expect(r("#readerBodyText")).to_have_text(selected)
        expect(r("#taskNext")).to_be_disabled()
        act(r("#taskAll"))
        expect(r("#readerBodyText")).to_have_text(condition + "\n\n" + selected, use_inner_text=False)
        expect(r("#readerBodyText")).not_to_contain_text(unselected)
        print("PASS", lang, width, "teacher link→separate guest: correct 1, repeat incorrect 0; approved reader: condition + one selected step", flush=True)
    finally:
        guest.close()
        teacher.close()

if __name__ == "__main__":
    with H["serve"]() as port, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox",
            "--disable-background-networking", "--no-proxy-server",
            "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"])
        try:
            for lang in ("ru", "kk"):
                for width in (390, 1280):
                    run(browser, f"http://127.0.0.1:{port}", lang, width)
        finally:
            browser.close()
