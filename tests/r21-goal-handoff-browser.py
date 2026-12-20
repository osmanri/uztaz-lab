"""R21: actual teacher-selected goal -> memory -> editable local retry/teacher key for two classes.
Synthetic, loopback only. Not R21 human timing, school acceptance or 3-minute mode.
"""
from os import environ
from pathlib import Path
from runpy import run_path
from playwright.sync_api import sync_playwright, expect

T = run_path(str(Path(__file__).with_name("release-account-history-browser.py")))

def exercise(browser,origin,lang,width):
    c=browser.new_context(viewport={"width":width,"height":844},has_touch=width<700,service_workers="block",reduced_motion="reduce",timezone_id="Asia/Atyrau",locale="kk-KZ" if lang=="kk" else "ru-KZ")
    T["mock_provider"](c,origin);p=c.new_page();q=p.locator
    def go(path,anchor=""):p.goto(origin+path+"?lang="+lang+anchor)
    def act(el):
        if width>=700:return el.press("Enter")
        el.evaluate("el=>el.scrollIntoView({block:'center',behavior:'instant'})")
        el.tap()
    try:
        go("/my/","#files")
        q("#tfLogin").fill("demo_alpha");q("#tfPass").fill("local-fixture-demo");q("#tfTrust").check()
        act(q("#tfForm button[type=submit]"));expect(q("#tfUser")).to_have_text("demo_alpha")
        goals=(["Сравнение дробей","Вычитание десятичных дробей","Углы"] if lang=="ru" else ["Бөлшектерді салыстыру","Ондық бөлшектерді азайту","Бұрыштар"])
        manual=["1/5 □ 1/9 · □", "1,1 − 0,36 · □"]
        examples=[("1/5 □ 1/9","1/5 > 1/9"),("1,1 − 0,36","1,10 − 0,36 = 0,74")]
        refs=[]
        for i,grade in enumerate(["5А","5Б"]):
            go("/sor-analysis/");q("#anSubj").fill("Математика");q("#anGrade").fill(grade);q("#anPeriod").fill("2");q("#anMode").select_option("tasks")
            for j,goal in enumerate(goals):q("#anSheet .sg-goals input").nth(j).fill(goal)
            row=q("#anSheet tbody tr").first
            for j,v in enumerate(["1","2","10"]):row.locator(".sg-score").nth(j).fill(v)
            act(q("#anGo"));expect(q("#anCountVal")).to_have_text("1")
            opts=q("#anGoalChoice option");expect(opts).to_have_count(2)
            assert set(opts.evaluate_all("xs=>xs.map(x=>x.value)"))=={"1","2"}
            q("#anGoalChoice").select_option(str(i+1))
            act(q("#anRemedy"));expect(q("#topic")).to_have_value(goals[i])
            expect(q("#grade")).to_have_value(grade);note=q("#note").input_value()
            assert goals[i] in note and goals[1-i] not in note and goals[2] not in note
            act(q("#quick"));out=q("#result-bridge");student=out.locator('[data-part="retry"] .content');key=out.locator('[data-part="key"] .content');rid=out.get_attribute("data-id");assert rid and rid not in refs;refs.append(rid)
            prompt,answer=examples[i];expect(student).to_contain_text(prompt);expect(student).not_to_contain_text(answer);expect(key).to_be_hidden()
            act(q("#edit-retry"));field=student.locator("textarea")
            field.fill(manual[i]);act(q("#edit-retry"));expect(student).to_have_text(manual[i])
            act(out.locator('[data-view="key"]'));expect(key).to_contain_text(answer);expect(student).to_be_hidden()
            act(out.locator('[data-view="student"]'));expect(key).to_be_hidden()
        for i,rid in enumerate(refs):
            go("/");go("/lesson/","#resume="+rid);out=q("#result-bridge")
            expect(out).to_have_attribute("data-id",rid);expect(out.locator('.result h2')).to_contain_text(["5А","5Б"][i]);expect(out.locator('[data-part="retry"] .content')).to_have_text(manual[i])
            expect(out.locator('[data-part="key"] .content')).to_be_hidden()
        print("PASS R21 teacher-selected goals from two synthetic score grids, independent hand-edited retry records, student/teacher views",lang,width,flush=True)
    finally:c.close()

if __name__=="__main__":
    with T["H"]["serve"]() as port,sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=environ["CHROME"],args=["--no-sandbox","--no-proxy-server","--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"])
        for lang,width in [("ru",390),("ru",1280),("kk",390),("kk",1280)]:exercise(b,f"http://127.0.0.1:{port}",lang,width)
        b.close()
