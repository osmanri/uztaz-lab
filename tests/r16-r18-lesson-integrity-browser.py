"""R16–18: drafts by class/subject/topic; SOR deep copy; dates and failed week shifts.
Synthetic, loopback-only. No calendar or school acceptance implied.
CHROME=/path/to/chrome python3 tests/r16-r18-lesson-integrity-browser.py
"""
from datetime import date, timedelta
from pathlib import Path
from runpy import run_path
from os import environ
import re
from playwright.sync_api import sync_playwright, expect

t = run_path(str(Path(__file__).with_name("release-account-history-browser.py")))
def test(browser, origin, lang, width):
    ctx = browser.new_context(viewport={"width":width,"height":844}, has_touch=width<700,
                              service_workers="block",reduced_motion="reduce", timezone_id="Asia/Atyrau",
                              locale="ru-KZ" if lang=="ru" else "kk-KZ")
    t["mock_provider"](ctx, origin)
    p = ctx.new_page(); q=p.locator
    def go(path, frag=""): p.goto(origin+path+"?lang="+lang+frag)
    def act(el):
        if width>=700: return el.press("Enter")
        el.evaluate("el=>el.scrollIntoView({block:'center',behavior:'instant'})")
        el.tap()
    def saved(): expect(q("#sbSaved")).to_have_class(re.compile(r"\bok\b"))
    def grade(grade, subject):return p.get_by_role("button",name=f"{grade} · {subject}",exact=True)
    def snapshot():
        return p.evaluate("""()=>[...document.querySelectorAll('#sbKind,#sbSubj,#sbGrade,#sbSection,#sbMin,#sbRows [data-f]')].map(el=>[el.id||[el.dataset.i,el.dataset.f,el.dataset.j||''].join('/'),el.value])""")
    def stored(id):
        return p.evaluate("""async id=>(await import('/lesson/common.js')).read('planner',[]).find(r=>r.id===id)""",id)
    def headings(start):
        # Independent civil-date and day-of-week oracle (not imported from the app).
        # Russian browser locale abbreviations vary slightly; check numeric day + month + weekday.
        el=q("#result-week .part h3")
        expect(el).to_have_count(5)
        months=(["янв","фев","мар","апр","ма","июн","июл","авг","сен","окт","ноя","дек"] if lang=="ru"
                else ["қаң","ақп","нау","сәу","мам","мау","шіл","там","қыр","қаз","қар","жел"])
        days=(["понедельник","вторник","среда","четверг","пятница","суббота","воскресенье"] if lang=="ru"
              else ["дүйсенбі","сейсенбі","сәрсенбі","бейсенбі","жұма","сенбі","жексенбі"])
        for i, val in enumerate(el.all_text_contents()):
            day=start+timedelta(days=i);s=val.lower()
            assert re.search(r"(?<!\d)"+str(day.day)+r"(?!\d)",s) and months[day.month-1] in s and days[day.weekday()] in s,(day,val,lang)
    try:
        go("/my/", "#files"); q("#tfLogin").fill("demo_alpha");q("#tfPass").fill("local-fixture-demo");q("#tfTrust").check()
        act(q("#tfForm button[type=submit]"));expect(q("#tfUser")).to_have_text("demo_alpha")
        go("/lesson/","#memory")
        # Class and topic names deliberately collide; only the full triple distinguishes every draft.
        pairs=[("5А","Математика","Доли","A: 1/3"),("5Б","Математика","Доли","B: 3/5"),("5А","Физика","Доли","A: 12 В")]
        p.on("dialog",lambda d:d.accept())
        for a,b,c,n in pairs:
            act(q("#addClass"));q("#newGrade").fill(a);q("#newSubject").fill(b);act(q("#newClass .primary"));q("#topic").fill(c)
            expect(q("#note")).to_have_value("");q("#note").fill(n)
        for a,b,c,n in reversed(pairs):
            act(grade(a,b));expect(q("#topic")).to_have_value(c);expect(q("#note")).to_have_value(n)
        q("#topic").fill("Периметр");expect(q("#note")).to_have_value("");q("#note").fill("Четвёртый черновик")
        q("#topic").fill("Доли");expect(q("#note")).to_have_value("A: 1/3")
        p.reload()
        for a,b,c,n in pairs:
            act(grade(a,b));expect(q("#topic")).to_have_value(c);expect(q("#note")).to_have_value(n)
        act(grade("5А","Математика"));q("#topic").fill("Периметр");expect(q("#note")).to_have_value("Четвёртый черновик")
        print("PASS R16 four distinct drafts after reload",lang,width,flush=True)

        go("/sor-builder/");act(q("#sbExample"));q("#sbGrade").fill("5А");q("#sbSection").fill("Раздел I")
        q("#sbMin").fill("35");q('#sbRows [data-f=textB]').first.fill("Вариант B: 11+4");q('#sbRows [data-f=answerB]').first.fill("15")
        q("#sbSection").focus();saved()
        original=q("#sbWorks").input_value();before=snapshot();assert len(before)>40
        act(q("#sbDup"));expect(q("#sbGrade")).to_be_focused();copied=q("#sbWorks").input_value()
        assert original and copied and original!=copied and snapshot()==before
        q("#sbGrade").fill("5Б");q("#sbMin").fill("45");q('#sbRows [data-f=d]').first.fill("Новый критерий");q('#sbRows [data-f=p]').first.fill("4")
        q('#sbRows [data-f=answerB]').first.fill("17");q("#sbSection").focus();saved();after=snapshot()
        assert [a[0] for a,b in zip(before,after) if a!=b]==['sbGrade','sbMin','0/answerB/','0/d/0','0/p/0']
        q("#sbWorks").select_option(original);assert snapshot()==before
        q("#sbWorks").select_option(copied);assert snapshot()==after
        p.reload();q("#sbWorks").select_option(original);assert snapshot()==before
        q("#sbWorks").select_option(copied);assert snapshot()==after
        print("PASS R17 work/copy, all",len(before),"form fields including descriptors and both variants",lang,width,flush=True)

        go("/lesson/","#week")
        dates=[date(2026,12,31),date(2028,2,28),date(2027,2,28)]
        for start in dates:
            q("#start").fill(start.isoformat());act(q("#sample-week"));out=q("#result-week");expect(out.locator(".result")).to_be_visible()
            id=out.get_attribute("data-id");prev=stored(id);assert prev["start"]==start.isoformat()
            headings(start)
            act(q("#shift"));next_date=start+timedelta(days=1);headings(next_date)
            assert stored(id)=={**prev,"start":next_date.isoformat()} and out.get_attribute("data-id")==id
            go("/");go("/lesson/","#resume="+id);expect(out).to_have_attribute("data-id",id);headings(next_date)
        # During just one ordinary button action simulate a full browser store.
        prev=stored(id);assert prev["start"]==next_date.isoformat()
        q("#shift").evaluate("""b=>{const old=Storage.prototype.setItem;let n=0;try{
          Storage.prototype.setItem=function(){n++;throw new DOMException('Test only','QuotaExceededError')};b.click();
          }finally{Storage.prototype.setItem=old}if(!n)throw Error('No storage operation');}""")
        expect(q("#notice")).to_contain_text("Не удалось сохранить" if lang=="ru" else "сақтау мүмкін болмады")
        assert stored(id)==prev
        headings(next_date)
        # No phantom shift: a single successful retry moves exactly one day.
        act(q("#shift"));headings(next_date+timedelta(days=1))
        go("/");go("/lesson/","#resume="+id);headings(next_date+timedelta(days=1))
        print("PASS R18 3 dated plans × 5 headings; refused write / one-step retry",lang,width,flush=True)
    finally:ctx.close()

if __name__=="__main__":
    with t["H"]["serve"]() as port,sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ["CHROME"],args=["--no-sandbox","--no-proxy-server","--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"])
        for lang,width in [("ru",390),("ru",1280),("kk",390),("kk",1280)]:test(browser,f"http://127.0.0.1:{port}",lang,width)
        browser.close()
