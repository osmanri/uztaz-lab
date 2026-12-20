"""R21 preparatory check, local student/teacher card only, not the full next-lesson journey."""
from pathlib import Path
from runpy import run_path
from os import environ
from playwright.sync_api import sync_playwright, expect

T = run_path(str(Path(__file__).with_name("release-account-history-browser.py")))
with T["H"]["serve"]() as port, sync_playwright() as w:
    origin = f"http://127.0.0.1:{port}"
    browser = w.chromium.launch(executable_path=environ["CHROME"], args=[
        "--no-sandbox", "--disable-background-networking", "--no-proxy-server",
        "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"])
    for lang, width in [("ru",390), ("ru",1280), ("kk",390), ("kk",1280)]:
        c = browser.new_context(viewport={"width":width, "height":844},
                                has_touch=width<700, service_workers="block")
        c.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin+"/") else r.abort())
        p = c.new_page()
        p.goto(origin + "/lesson/?lang=" + lang + "#memory")
        q = p.locator
        for field, value in [("grade","5А"), ("subject","Математика"),
                             ("topic","Сравнение дробей" if lang=="ru" else "Бөлшектерді салыстыру"),
                             ("note","1/3 и 1/7")]:
            q("#"+field).fill(value)

        def act(el):
            el.tap() if width<700 else el.press("Enter")

        act(q("#quick"))
        out = q("#result-bridge")
        retry = out.locator('[data-part="retry"] .content')
        key = out.locator('[data-part="key"] .content')
        expect(retry).to_be_visible()
        expect(retry).to_contain_text("1/5 □ 1/9")
        expect(retry).not_to_contain_text("1/5 > 1/9")
        expect(key).to_be_hidden()
        act(out.locator('[data-view="key"]'))
        expect(key).to_be_visible()
        expect(key).to_contain_text("1/5 > 1/9")
        expect(retry).to_be_hidden()
        act(out.locator('[data-view="student"]'))
        expect(retry).to_be_visible()
        expect(key).to_be_hidden()
        print("PASS local fraction retry / teacher key / student view", lang, width, flush=True)
        c.close()
    browser.close()
