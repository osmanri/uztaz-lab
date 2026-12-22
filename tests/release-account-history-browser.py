"""R06: normal personal/shared-PC sign in, exit and browser history with synthetic users.
Run CHROME=/path/to/chromium python tests/release-account-history-browser.py
All app files are served from loopback. Auth and the empty cloud file lists are
test doubles; no external requests, production accounts or hardware are used.
"""
import base64
import json
import os
import re
from pathlib import Path
from runpy import run_path
from shutil import which
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

H = run_path(str(Path(__file__).with_name("file-cold-start-browser.py")))
USERS = {x: {"id": "test-r06-" + x, "email": x + "@users.ustaz.invalid"}
         for x in ("demo_alpha", "demo_beta")}

def mock_provider(ctx, origin):
    log = []
    def route(r):
        req, u = r.request, urlsplit(r.request.url)
        if req.url.startswith(origin + "/"):
            return r.continue_()
        if u.hostname != H["PROVIDER"]:
            return r.abort()
        headers = {"Access-Control-Allow-Origin": origin,
                   "Access-Control-Allow-Headers": req.headers.get("access-control-request-headers", "apikey, authorization, content-type, x-client-info"),
                   "Access-Control-Allow-Methods": "GET, POST, OPTIONS"}
        if req.method == "OPTIONS":
            return r.fulfill(status=204, headers=headers)
        if u.path == "/auth/v1/token" and req.method == "POST":
            body = req.post_data_json
            name = body.get("email", "").split("@")[0]
            if name in USERS and body.get("password") == "local-fixture-demo":
                log.append(("sign-in", name))
                return r.fulfill(headers=headers, json={"access_token": "fixture-" + name,
                    "token_type":"bearer", "refresh_token":"fixture-refresh-" + name,
                    "expires_in":3600, "user":USERS[name]})
        owner = next((name for name in USERS if req.headers.get("authorization") == "Bearer fixture-" + name), None)
        if owner and u.path == "/auth/v1/user":
            log.append(("verified", owner))
            return r.fulfill(headers=headers, json=USERS[owner])
        if owner and u.path == "/auth/v1/logout":
            return r.fulfill(headers=headers, json={})
        if owner and u.path=="/rest/v1/lesson_labels":
            return r.fulfill(headers=headers, json=[])
        if owner and u.path=="/storage/v1/object/list/teacher-files":
            if req.post_data_json.get("prefix")!=USERS[owner]["id"]:
                return r.fulfill(status=403,headers=headers,json={})
            stem="00000000-0000-4000-8000-000000000006_"
            fname="R06-"+owner+".txt"
            key=stem+base64.urlsafe_b64encode(fname.encode()).decode().rstrip("=")
            return r.fulfill(headers=headers,json=[dict(id="r06-file-"+owner,name=key,
                created_at="2026-01-01T00:00:00Z",metadata={"size":len(owner)})])
        if owner and u.path.startswith("/storage/v1/object/") and "/"+USERS[owner]["id"]+"/" in u.path:
            return r.fulfill(headers=headers,content_type="text/plain",body=owner)
        return r.fulfill(status=404, headers=headers, json={})
    ctx.route("**/*", route)
    return log

def exercise(browser, origin, lang, width, personal=True):
    ctx = browser.new_context(service_workers="block", has_touch=width<700,
                              viewport={"width":width,"height":850}, locale="ru-RU" if lang=="ru" else "kk-KZ")
    ctx.set_default_timeout(10000)
    log = mock_provider(ctx, origin)
    # Keep only navigation mechanism, never any application content.
    ctx.add_init_script("""addEventListener('pageshow',e=>{if(location.protocol==='http:'){
      console.info('R06-PAGESHOW '+JSON.stringify([location.pathname,e.persisted,performance.getEntriesByType('navigation')[0]?.type]));}},true)""")
    p = ctx.new_page()
    navs=[]
    p.on("console",lambda msg:navs.append(json.loads(msg.text[13:])) if msg.text.startswith("R06-PAGESHOW ") else None)
    q = p.locator
    def act(control):
        control.tap() if width<700 else control.press("Enter")
    def who(name=None):
        p.wait_for_function("([id,mode])=>window.ULPrivate?.mode===mode && ULPrivate.verifiedId===id",
                            arg=[USERS[name]["id"] if name else None, "verified" if personal and name else "temporary"])
    def sign_in(name):
        expect(q("#tfLogin")).to_be_visible()
        expect(q("#tfTrust")).not_to_be_checked() # Shared school PC, default.
        if personal: q("#tfTrust").check()
        q("#tfLogin").fill(name)
        q("#tfPass").fill("local-fixture-demo")
        act(q("#tfForm button[type=submit]"))
        expect(q("#tfUser")).to_have_text(name)
        who(name)
        expect(q("#tfList .tf-open")).to_have_count(1)
        expect(q("#tfList")).to_contain_text("R06-"+name+".txt")
        assert ("sign-in", name) in log and ("verified", name) in log
    def sign_out():
        act(q("[data-profile]:visible").first); act(q("#pfLogout"))
        label = "Выйти из аккаунта" if lang=="ru" else "Аккаунттан шығу"
        confirm = q("dialog.ui-sheet[open]").get_by_role("button", name=label, exact=True)
        with p.expect_navigation(wait_until="commit"):
            act(confirm)
        who()
    def ordinary_lesson(name, mark):
        p.goto(origin + "/lesson/?lang=" + lang + "#memory")
        who(name)
        expect(q("#note")).to_be_visible()
        for field, value in (("grade","8"),("subject","Математика"),("topic",mark),("note",mark+" / заметка")):
            q("#"+field).fill(value)
        act(q("#quick"))
        expect(q("#history")).to_contain_text(mark)
    def sor(name,expected=None,write=None):
        p.goto(origin+"/sor-builder/?lang="+lang)
        who(name); expect(q("#sbSection")).to_have_value(expected or "")
        if expected: expect(q("#sbPreview")).to_contain_text(expected)
        if write:
            act(q("#sbExample")); q("#sbSection").fill(write); q("#sbGrade").focus()
            expect(q("#sbSaved")).to_have_class(re.compile(r"\bok\b"))
            expect(q("#sbPreview")).to_contain_text(write)
            p.reload();who(name);expect(q("#sbSection")).to_have_value(write)
    def history_home(name, mark):
        who(name); expect(q(".td-act.td-run")).to_be_visible()
        if mark: expect(q("#tdContinueTopic")).to_contain_text(mark)
    def history_lesson(name, mark):
        who(name); expect(q("#note")).to_be_visible()
        if mark: expect(q("#history")).to_contain_text(mark)
        else:
            expect(q("#note")).to_have_value(""); expect(q("#topic")).to_have_value("")
            expect(q("#history [data-open]")).to_have_count(0)
    def history(direction):
        getattr(p, "go_"+direction)(wait_until="commit")
    try:
        a,b = USERS.keys()
        ma, mb = "R06 / Тема A", "R06 / Тема B"
        # Seed only this disposable, initially empty test profile with an invented
        # pre-v2 record. Use the same JS strings throughout (no reserialization).
        legacy={"ul_planner":' [ { "id":"demo-L", "topic":"R06 LEGACY" } ] ',
                "ul_notedraft":'"R06 LEGACY NOTE"'}
        p.goto(origin+"/robots.txt")
        p.evaluate("d=>Object.entries(d).forEach(([k,v])=>localStorage.setItem(k,v))",legacy)
        p.goto(origin+"/lesson/?lang="+lang+"#memory"); history_lesson(None,None)
        p.goto(origin + "/?lang=" + lang)
        # The profile menu is available at both sizes, including without JS scroll aids.
        act(q("[data-profile]:visible").first); act(q("#pfFiles"))
        sign_in(a)
        observer=ctx.new_page(); observer.goto(origin+"/my/?lang="+lang+"#files")
        def second(name):
            if name and personal:
                expect(observer.locator("#tfUser")).to_have_text(name)
                expect(observer.locator("#tfList .tf-open")).to_have_count(1)
                expect(observer.locator("#tfList")).to_contain_text("R06-"+name+".txt")
            else:
                # Signed out, "Мои материалы" opens the work kept here; the cloud has its own tab.
                observer.locator('#matNav [data-view="files"]').click()
                expect(observer.locator("#tfLogin")).to_be_visible()
                expect(observer.locator("#tfList")).to_be_empty()
        second(a)
        # A tab opened separately on a school PC does not share the first tab's session.
        p.bring_to_front()
        sor(a,write="R06 СОР · A")
        ordinary_lesson(a,ma)
        act(q("a.brand-logo:visible").first)
        history_home(a,ma if personal else None)
        # Non-destructive exit, not deletion. Back and Forward are the browser's actual buttons.
        sign_out(); second(None)
        history("back"); history_lesson(None,None)
        history("forward"); history_home(None,None)
        act(q("[data-profile]:visible").first);act(q("#pfFiles"))
        sign_in(b); second(b)
        history("back"); history_home(b,None)
        history("back"); history_lesson(b,None)
        sor(b,write="R06 СОР · B")
        ordinary_lesson(b,mb)
        act(q("a.brand-logo:visible").first)
        history_home(b,mb if personal else None)
        sign_out()
        # Positive control: signing back in recovers A's own saved entry.
        act(q("[data-profile]:visible").first);act(q("#pfFiles")); sign_in(a)
        p.goto(origin+"/lesson/?lang="+lang+"#memory")
        history_lesson(a,ma if personal else None)
        assert q("#history [data-open]").count()==int(personal)
        sor(a,"R06 СОР · A" if personal else None)
        assert p.evaluate("ks=>Object.fromEntries(ks.map(k=>[k,localStorage.getItem(k)]))",list(legacy))==legacy


        print("PASS R06",lang,width,"personal" if personal else "shared","UI A → exit → Back/Forward → B → Back/Back → save B → exit → reenter A;",
              "recorded history navigations:",sum(1 for _,v,t in navs if v or t=="back_forward"),
              "actual persisted pageshows:",sum(1 for _,v,_ in navs if v),flush=True)
    finally:
        ctx.close()

def blocked_storage(browser,origin,lang):
    # Simulate the documented storage-unavailable browser setting in a blank profile.
    c=browser.new_context(service_workers="block")
    mock_provider(c,origin)
    c.add_init_script("""for(const key of ['localStorage','sessionStorage'])
      Object.defineProperty(window,key,{get(){throw new DOMException('Disabled in fixture','SecurityError')}});""")
    try:
        p=c.new_page();p.goto(origin+"/lesson/?lang="+lang+"#memory")
        expect(p.locator("#privacyMode")).to_contain_text("Хранилище недоступно" if lang=="ru" else "Сақтау қолжетімсіз")
        p.locator("#note").fill("R06 · temporary note")
        expect(p.locator("#note")).to_have_value("R06 · temporary note")
        p.reload();expect(p.locator("#note")).to_have_value("")
        print("PASS R06",lang,"storage disabled: visible warning, edit works in memory, no durable save",flush=True)
    finally:c.close()

if __name__=="__main__":
    with H["serve"]() as port, sync_playwright() as w:
        browser = w.chromium.launch(executable_path=os.environ.get("CHROME") or which("chromium"),
           ignore_default_args=["--disable-back-forward-cache"],
           args=["--no-sandbox","--no-proxy-server","--disable-background-networking",
                 "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"])
        try:
            for lang in os.getenv("TEST_LANGS","ru,kk").split(","):
                blocked_storage(browser,f"http://127.0.0.1:{port}",lang)
                for width in map(int,os.getenv("TEST_WIDTHS","390,1280").split(",")):
                    for mode in os.getenv("TEST_MODES","personal,shared").split(","):
                        exercise(browser,f"http://127.0.0.1:{port}",lang,width,personal=mode=="personal")
        finally: browser.close()
