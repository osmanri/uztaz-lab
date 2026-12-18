"""Synthetic app-level privacy gate: old drafts hidden, active temporary scope works, cross-tab logout/account changes clear visible content."""
from pathlib import Path
from runpy import run_path
import json,sys
from playwright.sync_api import expect
H=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))
L='LEGACY_PRIVATE_6782'; A='A_PRIVATE_8317'; B='B_PRIVATE_9428'; AUTH='teacher-session'
CASES={
 'T13':('/app/word-cloud.html','ustazlab_word_cloud_v1',{'rawText':L},'#rawTextInput'),
 'T11':('/app/idea-board.html','ustazlab_ideaboard_state',{'title':L,'desc':L,'notes':[],'mode':'free'},'#boardTitle'),
 'T47':('/app/visual-schedule.html','ustazlab_visual_schedules',[{'id':'legacy-t47','titleRu':L,'titleKz':L,'items':[]}],'#boardScheduleTitle'),
}
def ready(p):
 p.wait_for_function("window.ULPrivate && ULPrivate.mode==='temporary' && document.documentElement.style.visibility !== 'hidden'")
 return p.evaluate('ULPrivate.scopeId()')
def text(p,selector):
 e=p.locator(selector)
 return e.input_value() if e.evaluate('el=>el.matches("textarea,input")') else e.inner_text()
def assert_secret_absent(p,selector,*markers):
 value=text(p,selector)
 assert not any(m in value for m in markers),(selector,value,markers)
 # No visible text, hidden form value, or rendered print content with the private marker.
 got=p.evaluate(r'''()=>document.body.innerText+'\n'+[...document.querySelectorAll('input,textarea')].map(e=>e.value).join('\n')''')
 assert not any(m in got for m in markers),(selector,markers)
def edit(p,code,mark):
 if code=='T13':p.locator('#rawTextInput').fill(mark+' тест тест');p.locator('#btnBuildCloud').press('Enter')
 elif code=='T11':p.locator('#boardTitle').fill(mark);p.locator('#boardTitle').press('Tab')
 else:
  p.once('dialog',lambda d:d.accept(mark));p.locator('#btnNewSchedule').press('Enter');expect(p.locator('#boardScheduleTitle')).to_have_text(mark)
def scenario(code):
 route,key,legacy,selector=CASES[code];raw=json.dumps(legacy,ensure_ascii=False)
 def check(p,lang,offline):
  ready(p)
  # A valid old-format record is deliberately stored at the historical raw key, not in the new private namespace.
  p.evaluate('([k,v])=>localStorage.setItem(k,v)',[key,raw]);p.reload();initial=ready(p)
  active=p.evaluate('k=>ULPrivate.local.getItem(k)',key);assert active is None or L not in active,('legacy active',active)
  assert_secret_absent(p,selector,L,A,B)
  edit(p,code,A)
  p.wait_for_function('([k,m])=>String(ULPrivate.local.getItem(k)).includes(m)',arg=[key,A])
  p.reload();assert ready(p)==initial,('scope after reload',initial,ready(p))
  assert A in text(p,selector),('own restore',text(p,selector))
  # A normal separate tab has an independent temporary scope and must not see this tab's material.
  ctrl=p.context.new_page();ctrl.goto(p.url);other=ready(ctrl);assert other!=initial,('scope reused by new tab',other)
  assert_secret_absent(ctrl,selector,L,A,B)
  edit(ctrl,code,B);assert B in text(ctrl,selector),('other author',text(ctrl,selector));assert A in text(p,selector),('first owner unchanged',text(p,selector))
  # Real browser storage event in the currently open tab simulates an account change, without a real session or token.
  ctrl.evaluate("()=>localStorage.setItem('teacher-session',JSON.stringify({user:{id:'fixture-B'}}))")
  p.wait_for_function('(old)=>window.ULPrivate && ULPrivate.scopeId() && ULPrivate.scopeId()!==old && ULPrivate.mode==="temporary" && document.documentElement.style.visibility!=="hidden"',arg=initial)
  assert_secret_absent(p,selector,L,A,B)
  assert p.evaluate('k=>localStorage.getItem(k)',key)==raw
  # In the new epoch real interaction writes only the new temporary data, then cross-tab exit invalidates it.
  edit(p,code,B);assert B in text(p,selector),('new author',text(p,selector));after=ready(p)
  ctrl.evaluate("()=>{localStorage.removeItem('teacher-session');localStorage.setItem('teacher-signout',String(Date.now()))}")
  p.wait_for_function('(old)=>window.ULPrivate && ULPrivate.scopeId() && ULPrivate.scopeId()!==old && ULPrivate.mode==="temporary" && document.documentElement.style.visibility!=="hidden"',arg=after)
  assert_secret_absent(p,selector,L,A,B)
  assert p.evaluate('k=>localStorage.getItem(k)',key)==raw
  ctrl.close()
  return 'valid raw legacy record hidden and byte-exact; authored same-tab reopen; separate tabs; actual cross-tab account change/exit; no stale content'
 return check
if __name__=='__main__':sys.exit(H['run_checks']([(code,d[0],scenario(code)) for code,d in CASES.items()]))
