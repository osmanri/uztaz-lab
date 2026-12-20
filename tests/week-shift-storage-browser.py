"""A failed write must leave the current five-day plan visible and stored unchanged."""
from pathlib import Path
from runpy import run_path
from playwright.sync_api import expect

run = run_path(str(Path(__file__).with_name("timeline-and-map-browser.py")))["run_checks"]

def check(page, lang, offline):
    p = page.locator
    page.evaluate("location.hash = 'week'")
    for selector, value in [('#grade','5А'),('#subject','Математика'),('#topic','Дроби'),('#start','2026-12-31')]:
        p(selector).fill(value)
    p('#sample-week').click()
    out=p('#result-week')
    expect(out.locator('.result')).to_be_visible()
    rows=out.locator('.part h3')
    expect(rows).to_have_count(5)
    current=rows.all_text_contents()
    stored=lambda: page.evaluate("""async ()=>(await import('/lesson/common.js')).read('planner',[])[0]""")
    rec=stored()
    assert rec["start"]=="2026-12-31"
    p('#shift').evaluate("""button=>{let attempts=0;const saved=Storage.prototype.setItem;
        try{Storage.prototype.setItem=function(k,v){if(k.endsWith(':ul_planner')){attempts++;throw new DOMException('fixture','QuotaExceededError');}return saved.call(this,k,v);};button.click();}
        finally{Storage.prototype.setItem=saved;}
        if(!attempts)throw Error('no planner storage write');
    }""")
    expect(p('#notice')).to_contain_text('Не удалось сохранить' if lang=='ru' else 'сақтау мүмкін болмады')
    assert current==rows.all_text_contents() and stored()==rec
    p('#shift').click()
    assert stored()=={**rec,"start":"2027-01-01"}
    assert rows.all_text_contents()[:4]==current[1:]
    return 'Dec 31 → Jan 1 exactly once, and rejected write preserves date and all days'

if __name__=='__main__':
    raise SystemExit(run([('R18 week-shift storage', '/lesson/', check)]))
