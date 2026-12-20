"""Explicit own-file deletion: local UI, made-up data, no cloud access. Set CHROME to Chromium."""
import base64
import os
from pathlib import Path
from runpy import run_path
from shutil import which
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import expect, sync_playwright

R = run_path(str(Path(__file__).with_name("release-account-history-browser.py")))
H = R["H"]

def case(browser, origin, lang, width):
    owner = "demo_alpha"
    uid = R["USERS"][owner]["id"]
    fid = "fixture-only-file"
    name = "Lesson-example.txt"
    key = "00000000-0000-4000-8000-000000000007_" + base64.urlsafe_b64encode(name.encode()).decode().rstrip("=")
    ctx = browser.new_context(service_workers="block", viewport={"width":width, "height":840}, has_touch=width<700)
    R["mock_provider"](ctx, origin)
    present = {"file":True, "label":True}
    sequence = []
    def route(r):
        q = r.request
        u = urlsplit(q.url)
        base = u.path
        if u.hostname != H["PROVIDER"] or not (base == "/rest/v1/lesson_labels" or base.startswith("/storage/v1/object/")):
            return r.fallback()
        hdr = {"Access-Control-Allow-Origin":origin, "Access-Control-Allow-Methods":"GET,POST,DELETE,OPTIONS",
               "Access-Control-Allow-Headers":q.headers.get("access-control-request-headers","authorization,apikey,content-type")}
        if q.method == "OPTIONS":
            return r.fulfill(status=204, headers=hdr)
        assert q.headers.get("authorization") == "Bearer fixture-" + owner
        if base == "/rest/v1/lesson_labels":
            if q.method == "GET":
                labels = [{"file_id":fid,"classroom":"7Z","planned":None}] if present["label"] else []
                return r.fulfill(headers=hdr,json=labels)
            assert q.method == "DELETE" and parse_qs(u.query)=={"user_id":["eq."+uid],"file_id":["eq."+fid]}
            sequence.append("label")
            if len(sequence)==1:
                return r.fulfill(status=503,headers=hdr,json={"message":"fixture unavailable"})
            present["label"]=False
            return r.fulfill(status=204,headers=hdr)
        if base == "/storage/v1/object/list/teacher-files":
            assert q.method=="POST" and q.post_data_json["prefix"]==uid
            data=[{"id":fid,"name":key,"created_at":"2026-01-01T00:00:00Z","metadata":{"size":4}}] if present["file"] else []
            return r.fulfill(headers=hdr,json=data)
        assert base=="/storage/v1/object/teacher-files" and q.method=="DELETE"
        assert q.post_data_json["prefixes"]==[uid+"/"+key]
        sequence.append("file")
        if sequence.count("file")==1:
            return r.fulfill(status=503,headers=hdr,json={"message":"fixture unavailable"})
        present["file"]=False
        return r.fulfill(headers=hdr,json=[{"name":uid+"/"+key}])
    ctx.route("**/*",route)
    p=ctx.new_page()
    p.on("dialog",lambda d:d.accept())
    try:
        p.goto(origin+"/my/?lang="+lang+"#files")
        p.locator("#tfLogin").fill(owner)
        p.locator("#tfPass").fill("local-fixture-demo")
        p.locator("#tfForm button[type=submit]").click()
        row=p.locator("#tfList .tf-item")
        delete=row.locator(".tf-delete")
        expect(row).to_contain_text(name)
        def press():
            expect(delete).to_be_enabled()
            delete.tap() if width<700 else delete.press("Enter")
        press()
        expect(p.locator("#tfStatus")).to_contain_text("Файл не удаляли" if lang=="ru" else "Файлды өшіру сұралған жоқ")
        assert present=={"file":True,"label":True} and sequence==["label"]
        press()
        expect(p.locator("#tfStatus")).to_contain_text("Удаление самого файла не подтверждено" if lang=="ru" else "Файлдың өшірілгені расталмады")
        assert present=={"file":True,"label":False} and sequence==["label","label","file"]
        expect(row).not_to_contain_text("7Z")
        # No label remains. Reloading the page still leaves the ordinary own-file delete action.
        p.reload()
        expect(row).to_contain_text(name)
        press()
        expect(row).to_have_count(0)
        assert present=={"file":False,"label":False} and sequence==["label","label","file","label","file"]
        print("PASS",lang,width,"label refusal preserves file, file refusal shown after removing label, reload + absent-label retry succeeds",flush=True)
    finally:
        ctx.close()

def exit_during_label(browser, origin):
    ctx=browser.new_context(service_workers="block", viewport={"width":1280,"height":840})
    R["mock_provider"](ctx, origin)
    held, removals = [], []
    def route(r):
        q,u=r.request,urlsplit(r.request.url)
        if u.hostname!=H["PROVIDER"] or not (u.path=="/rest/v1/lesson_labels" or u.path=="/storage/v1/object/teacher-files"):
            return r.fallback()
        headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"GET, POST, DELETE, OPTIONS",
                 "Access-Control-Allow-Headers":q.headers.get("access-control-request-headers","apikey,authorization")}
        if q.method=="OPTIONS":return r.fulfill(status=204,headers=headers)
        if q.method!="DELETE":return r.fallback()
        if u.path=="/storage/v1/object/teacher-files":
            removals.append(True)
            return r.fulfill(status=200,headers=headers,json=[{}])
        if q.headers.get("authorization")=="Bearer fixture-demo_alpha":
            held.append((r,headers))
            return # fulfilled after the user exits and signs in again
        assert q.headers.get("authorization")=="Bearer fixture-demo_beta"
        return r.fulfill(status=503,headers=headers,json={"message":"fixture unavailable"})
    ctx.route("**/*",route)
    p=ctx.new_page()
    p.on("dialog",lambda d:d.accept())
    def sign_in(name):
        p.locator("#tfLogin").fill(name)
        p.locator("#tfPass").fill("local-fixture-demo")
        p.locator("#tfForm button[type=submit]").click()
        expect(p.locator("#tfList")).to_contain_text("R06-"+name+".txt")
        expect(p.locator(".tf-delete")).to_be_enabled()
    try:
        p.goto(origin+"/my/?lang=ru#files")
        sign_in("demo_alpha")
        with p.expect_request(lambda q:q.method=="DELETE" and "/lesson_labels" in q.url):
            p.locator(".tf-delete").click()
        p.locator("#tfUser + button").click()
        sign_in("demo_beta")
        assert len(held)==1
        request,headers=held[0]
        request.fulfill(status=204,headers=headers)
        p.locator(".tf-delete").click()
        expect(p.locator("#tfStatus")).to_contain_text("Файл не удаляли")
        assert not removals
        expect(p.locator("#tfUser")).to_have_text("demo_beta")
        print("PASS shared exit during A's label request: B remains usable; no object removal follows A's response",flush=True)
    finally:
        ctx.close()

if __name__=="__main__":
    with H["serve"]() as port,sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv("CHROME") or which("chromium"),args=["--disable-background-networking","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"])
        try:
            for lang in ("ru","kk"):
                for width in (390,1280):
                    case(b,"http://127.0.0.1:"+str(port),lang,width)
            exit_during_label(b,"http://127.0.0.1:"+str(port))
        finally:
            b.close()
