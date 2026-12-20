"""R19–R20 preflight: ordinary material labels, a 2/3 checklist and a prepared .ulab fallback.
No lesson attachment is inferred from class/date labels. All data and requests are synthetic.
CHROME=/path/to/chromium python3 tests/lesson-files-preflight-browser.py
"""
import base64
from os import environ
from pathlib import Path
import re
from runpy import run_path
import socket
import tempfile
from urllib.parse import unquote, urlsplit
from playwright.sync_api import expect, sync_playwright

H = run_path(str(Path(__file__).with_name("file-cold-start-browser.py")))
LOGIN, PASSWORD, OWNER, TOKEN = "demo_alpha", "local-fixture-demo", "r20-owner", "r20-token"
KEY = "Local lesson for 7A"
NAMES = ["7А-тема.txt", "7А-практика.txt", "7А-памятка.txt"]
PAYLOADS = ["Материал 1: бөлшектерді салыстыру.\r\n".encode(),
            "Материал 2: дайын тапсырма, №2.\n".encode(),
            b"Expected third material is not available for this run."]


def activate(el, width):
    el.tap() if width < 700 else el.press("Enter")


def mock_provider(ctx, origin):
    files = {f"00000000-0000-4000-8000-{i:012d}_" +
             base64.urlsafe_b64encode(name.encode()).decode().rstrip("="): (i, data)
             for i, (name, data) in enumerate(zip(NAMES, PAYLOADS))}
    labels, attempts = {}, set()
    user = {"id": OWNER, "email": LOGIN + "@users.ustaz.invalid"}

    def route(r):
        req, url = r.request, urlsplit(r.request.url)
        headers = {"Access-Control-Allow-Origin": origin,
                   "Access-Control-Allow-Headers": req.headers.get("access-control-request-headers", "authorization,apikey,content-type,x-client-info"),
                   "Access-Control-Allow-Methods": "GET,POST,OPTIONS"}
        if req.method == "OPTIONS":
            return r.fulfill(status=204, headers=headers)
        if url.path == "/auth/v1/token" and req.method == "POST":
            if req.post_data_json.get("password") == PASSWORD:
                return r.fulfill(headers=headers, json={"access_token": TOKEN, "refresh_token": "r20-refresh",
                                                        "token_type": "bearer", "expires_in": 3600, "user": user})
        if req.headers.get("authorization") != "Bearer " + TOKEN:
            return r.fulfill(status=401, headers=headers, json={})
        if url.path == "/auth/v1/user":
            return r.fulfill(headers=headers, json=user)
        if url.path == "/rest/v1/lesson_labels":
            if req.method == "POST":
                row = req.post_data_json
                if isinstance(row, list):
                    row, = row
                labels[row["file_id"]] = row
                return r.fulfill(status=201, headers=headers, json=[])
            return r.fulfill(headers=headers, json=list(labels.values()))
        if url.path == "/storage/v1/object/list/teacher-files" and req.post_data_json.get("prefix") == OWNER:
            return r.fulfill(headers=headers, json=[
                {"id": f"r20-{i}", "name": k, "metadata": {"size": len(data)}, "created_at": "2026-01-01T00:00:00Z"}
                for k, (i, data) in files.items()])
        key = unquote(url.path).rsplit("/", 1)[-1]
        if req.method == "GET" and key in files:
            i, data = files[key]
            attempts.add(i)
            if i < 2:
                return r.fulfill(headers=headers, content_type="text/plain", body=data)
            return r.fulfill(status=503, headers=headers, json={})
        return r.fulfill(status=404, headers=headers, json={})

    ctx.route("https://" + H["PROVIDER"] + "/**", route)
    return labels, attempts


def prepare_author(w, profile, output, origin, lang, width):
    c = H["open_ctx"](w, profile, lang, width, False)
    try:
        labels, attempts = mock_provider(c, origin)
        p = c.pages[0]
        p.set_default_timeout(15000)
        q = p.locator
        hit = lambda loc: activate(loc, width)
        p.goto(origin + "/my/?lang=" + lang + "#files", wait_until="domcontentloaded")
        H["wait_prepared"](p)
        q("#tfLogin").fill(LOGIN)
        q("#tfPass").fill(PASSWORD)
        q("#tfTrust").check()
        hit(q("#tfForm button[type=submit]"))
        expect(q("#tfUser")).to_have_text(LOGIN)
        expect(q("#tfList .tf-item")).to_have_count(3)
        expect(q("#tfActions button").first).to_be_enabled()
        assert attempts == {0, 1, 2}, attempts

        # Ordinary material labels; this does not create an attachment to a particular lesson.
        row = q("#tfList .tf-item").filter(has_text=NAMES[0])
        button = row.locator(".lf-edit button").first
        ru = lang == "ru"
        unassigned, save = ("+ Класс", "Сохранить") if ru else ("+ Сынып", "Сақтау")
        expect(button).to_have_text(unassigned)
        for grade in ("7А", "7Ә", ""):
            hit(button)
            row.locator(".lf-edit input").fill(grade)
            hit(row.get_by_role("button", name=save, exact=True))
            expect(button).to_have_text(grade or unassigned)
        hit(row.get_by_role("button", name="+ На завтра" if ru else "+ Ертеңге", exact=True))
        tomorrow = row.locator(".lf-edit button").nth(1)
        expect(tomorrow).to_have_attribute("aria-pressed", "true")
        hit(tomorrow)
        expect(tomorrow).to_have_attribute("aria-pressed", "false")
        expect(row.locator(".tf-open")).to_have_count(1)
        print("PASS R19 adjacent material label add/change/clear and original remains", lang, width, flush=True)

        check = q(".lf-row .fa-check-circle >> ..")
        hit(check)
        expect(q(".lf-result strong")).to_contain_text("2 / 3")
        expect(q(".lf-checklist li")).to_have_count(3)
        missing = q(".lf-checklist li[data-copy-state=missing]")
        expect(missing).to_have_count(1)
        expect(missing.locator("b")).to_have_text(NAMES[2])
        expect(q(".lf-checklist li[data-copy-state=verified]")).to_have_count(2)
        expect(q(".lf-result button.tf-main")).to_have_count(0)

        # Explicitly choose those same two available originals through the real archive UI.
        hit(q("#tfFolder summary"))
        expect(q("#tfChoices input")).to_have_count(3)
        option = lambda name: q("#tfChoices label").filter(has_text=name).locator("input")
        option(NAMES[0]).check()
        option(NAMES[1]).check()
        option(NAMES[1]).uncheck()
        expect(q("#tfChoices input:checked")).to_have_count(1)
        option(NAMES[1]).check()
        expect(option(NAMES[2])).not_to_be_checked()
        expect(q("#tfFolder")).to_have_attribute("open", "")
        q("#tfKey").fill(KEY)
        q("#tfAgain").fill(KEY)
        expect(q("#tfKey")).to_have_value(KEY)
        expect(q("#tfAgain")).to_have_value(KEY)
        expect(q("#tfChoices input:checked")).to_have_count(2)
        submit = q("#tfFolderForm button[type=submit]")
        hit(submit)
        expect(q("#tfProgress")).to_contain_text(re.compile(r"^(Сохраните файл|\.ulab файлын сақтап)"), timeout=30000)
        with p.expect_download() as event:
            hit(q("#tfResult a[download]"))
        assert event.value.suggested_filename.endswith(".ulab")
        event.value.save_as(output)
        assert output.stat().st_size > 10
        print("PASS R20 real checklist 2 / 3, missing named, no ready-for-lesson claim, two-file archive saved", lang, width, flush=True)
    finally:
        c.close()


def open_cold(w, profile, output, origin, lang, width):
    c = H["open_ctx"](w, profile, lang, width, True)
    try:
        p = c.pages[0]
        p.set_default_timeout(15000)
        q = p.locator
        hit = lambda loc: activate(loc, width)
        response = p.goto(origin + "/my/?lang=" + lang + "&case=r20#files", wait_until="domcontentloaded")
        assert response.from_service_worker and response.headers.get("server-timing") == "ul-saved"
        assert p.evaluate("!navigator.onLine && !!navigator.serviceWorker.controller")
        expect(q("#matOfflineNote")).to_be_visible()
        expect(q("#tfList .tf-open")).to_have_count(0)
        hit(q("#tfFolder summary"))
        q("#tfArchive").set_input_files(output)
        q("#tfKey").fill(KEY)
        hit(q("#tfFolderForm button[type=submit]"))
        rows = q("#tfResult button.tf-open")
        expect(rows).to_have_count(2)
        for name, data in zip(NAMES[:2], PAYLOADS[:2]):
            hit(rows.get_by_text(name, exact=True))
            expect(q("#tfName")).to_have_text(name)
            expect(q("#tfBody pre")).to_contain_text(data.decode().strip())
            with p.expect_download() as event:
                hit(q("#tfDownload"))
            assert event.value.suggested_filename == name
            assert event.value.path().read_bytes() == data
            hit(q("#tfClose"))
        expect(rows.get_by_text(NAMES[2], exact=True)).to_have_count(0)
        print("PASS R20 cold local .ulab fallback, both exact originals, no third file", lang, width, flush=True)
    finally:
        c.close()


def run(w, lang, width):
    with tempfile.TemporaryDirectory(prefix="r20-ordinary-") as folder:
        tmp = Path(folder)
        guest, output = tmp / "guest", tmp / "fixture.ulab"
        with H["serve"]() as port:
            origin = f"http://127.0.0.1:{port}"
            prepare_author(w, tmp / "author", output, origin, lang, width)
            c = H["open_ctx"](w, guest, lang, width, False)
            try:
                p = c.pages[0]
                p.goto(origin + "/my/?lang=" + lang + "#files", wait_until="domcontentloaded")
                H["wait_prepared"](p)
                expect(p.locator("#tfList .tf-open")).to_have_count(0)
            finally:
                c.close()
        with socket.socket() as probe:
            assert probe.connect_ex(("127.0.0.1", port)) != 0
        open_cold(w, guest, output, origin, lang, width)


if __name__ == "__main__":
    with sync_playwright() as w:
        for lang in environ.get("TEST_LANGS", "ru,kk").split(","):
            for width in map(int, environ.get("TEST_WIDTHS", "390,1280").split(",")):
                run(w, lang, width)
