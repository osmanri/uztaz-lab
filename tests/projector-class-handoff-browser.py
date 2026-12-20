"""P07: an explicit handoff between two fictional classes on one local browser.

CHROME=/path/to/chromium python tests/projector-class-handoff-browser.py
Native touch/keyboard; visible student screen, Chromium accessibility and A4 PDF.
No real users, providers, accounts, school files, or hardware projector.
"""
import os
from pathlib import Path
from runpy import run_path
from shutil import which

from playwright.sync_api import expect, sync_playwright

P = run_path(str(Path(__file__).with_name("student-screen-privacy-browser.py")))
R = run_path(str(Path(__file__).with_name("release-account-history-browser.py")))


def exercise(browser, origin, lang, width, personal):
    ctx = browser.new_context(
        viewport={"width": width, "height": 850}, has_touch=width < 700,
        service_workers="block", reduced_motion="reduce",
    )
    R["mock_provider"](ctx, origin)
    ctx.set_default_timeout(12000)
    try:
        a = ctx.new_page()
        if personal:
            # Use the normal login form against the existing loopback mock.
            a.goto(f"{origin}/my/?lang={lang}#files")
            a.locator("#tfTrust").check()
            a.locator("#tfLogin").fill("demo_alpha")
            a.locator("#tfPass").fill("local-fixture-demo")
            P["ui"](a, "#tfForm button[type=submit]")
            expect(a.locator("#tfUser")).to_have_text("demo_alpha")

        lesson = f"{origin}/lesson/?lang={lang}#memory"
        b = ctx.new_page()
        for page in (a, b):
            page.goto(lesson)
            expect(page.locator("#grade")).to_be_visible()
            # A teacher requesting reduced motion must not be moved through animated tab scrolling.
            assert page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches && "
                                 "getComputedStyle(document.documentElement).scrollBehavior === 'auto'")
            page.wait_for_function(
                "personal => ULPrivate.mode === (personal ? 'verified' : 'temporary')"
                " && Boolean(ULPrivate.verifiedId) === personal", arg=personal,
            )
        if personal:
            ids = [page.evaluate("ULPrivate.verifiedId") for page in (a, b)]
            assert ids == [R["USERS"]["demo_alpha"]["id"]] * 2

        task_a, task_b = (
            ("P07-A: Сравни две дроби", "P07-B: Найди общий знаменатель")
            if lang == "ru" else
            ("P07-A: Екі бөлшекті салыстыр", "P07-B: Ортақ бөлімді тап")
        )

        def show(page, class_label, task, forbidden):
            page.bring_to_front()
            expect(page.locator("#grade")).to_be_visible()
            page.locator("#grade").fill(class_label)
            P["ui"](page, "#to-board")
            page.locator("#instruction").fill(task)
            P["ui"](page, "#expand")
            P["active"](page)
            P["observed"](page, task, forbidden)

        def end_and_return(page, forbidden):
            if width < 700:
                P["ui"](page, "#p07End")
            else:
                page.keyboard.press("Escape")
            P["neutral"](page, lang, forbidden)
            P["ui"](page, "#p07Return")
            expect(page.locator("#to-memory")).to_be_visible()

        # Intentional handoff: neutralize the displayed tab before moving to
        # another class. This does not assume cross-tab mixing or interruption.
        show(a, "5А", task_a, [task_b])
        end_and_return(a, [task_a, task_b])
        show(b, "5Б", task_b, [task_a])
        end_and_return(b, [task_a, task_b])
        expect(a.locator("#to-memory")).to_be_visible()
        assert not a.locator("#p07Surface").count()
        assert not b.locator("#p07Surface").count()
        print("PASS P07 manual two-tab handoff", lang, width,
              "same verified fixture owner" if personal else "separate temporary tabs",
              "active A → explicit neutral → active B → neutral; DOM/AX/A4", flush=True)
    finally:
        ctx.close()


if __name__ == "__main__":
    h = R["H"]
    with h["serve"]() as port, sync_playwright() as w:
        origin = f"http://127.0.0.1:{port}"
        browser = w.chromium.launch(
            executable_path=os.getenv("CHROME") or which("chromium"),
            args=["--no-sandbox", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
        )
        for lang in os.getenv("TEST_LANGS", "ru,kk").split(","):
            for width in map(int, os.getenv("TEST_DEVICES", "390,1280").split(",")):
                for personal in (False, True):
                    exercise(browser, origin, lang, width, personal)
        browser.close()
