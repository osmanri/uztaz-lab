"""Master T42. Real keyboard paste, visual line anchor, restore, and prepared offline.
Install in tests/ beside timeline-and-map-browser.py. No network services are used."""
from pathlib import Path
from runpy import run_path
from urllib.parse import urlsplit
import os,sys
from playwright.sync_api import expect
root=Path(os.environ.get('T42_ROOT',Path(__file__).resolve().parents[1]))
base=run_path(str(root/'tests/timeline-and-map-browser.py'))
checks=base['run_checks']
if candidate:=os.environ.get('T42_CANDIDATE'):
    class Candidate(base['Quiet']):
        def translate_path(self,path):
            if urlsplit(path).path=='/app/adaptive-reader.html':return str(Path(candidate).resolve())
            return super().translate_path(path)
    checks.__globals__['Quiet']=Candidate
MARK='Әлия үнсіз оқыды'
TEXT='\n'.join([f'{i:02}  '+MARK+' — Әә Ғғ Ққ Ңң Өө Ұұ Үү Һһ Іі.  Кітап\tжәне қағаз.' for i in range(1,31)])+'\n\n'+('Қазақша'*36)
anchor_js="""el=>{let walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),n,k=0,rect=el.getBoundingClientRect();while(n=walk.nextNode()){
  for(let i=0;i<n.length;i+=1){const r=document.createRange();r.setStart(n,i);r.setEnd(n,i+1);const p=r.getBoundingClientRect();
  if(p.width && p.top>=rect.top+4 && p.top<rect.top+80)return [k+i,p.top-rect.top];} k+=n.length;} return null}"""
pos_js="""(el,index)=>{let w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),n,i=0;while(n=w.nextNode()){if(index<i+n.length){const r=document.createRange();r.setStart(n,index-i);r.setEnd(n,index-i+1);return r.getBoundingClientRect().top-el.getBoundingClientRect().top;}i+=n.length;} return null}"""
def check(page,lang,offline):
    p=page.locator
    ed=p('#readerBodyText');plus=p('#btnSizeInc');reset=p('#btnResetSettings');resume=p('#btnResume')
    expect(p('html')).to_have_attribute('lang',lang)
    expect(ed).to_have_attribute('aria-label','Оқуға арналған мәтін' if lang=='kk' else 'Текст для чтения')
    origin=page.url.split('/app/')[0]
    page.context.grant_permissions(['clipboard-write','clipboard-read'],origin=origin)
    def paste(value):
        ed.focus();ed.press('Control+a')
        page.evaluate('s=>navigator.clipboard.writeText(s)',value)
        ed.press('Control+v')
        assert ed.text_content()==value,(repr(ed.text_content()[:200]),repr(value[:200]))
    def preserved():
        assert ed.text_content()==TEXT,(repr(ed.text_content()[:300]),len(ed.text_content()),len(TEXT))
        assert ed.evaluate('e=>e.scrollWidth <= e.clientWidth+1')
    def choose(sel,val):p(sel).select_option(val);preserved()
    if offline:expect(p('#fontSizeVal')).to_have_text('24px')
    reset.press('Enter');expect(p('#fontSizeVal')).to_have_text('22px')
    paste(TEXT)
    ed.evaluate("""e=>{e.scrollTop=Math.min(530,e.scrollHeight-e.clientHeight-100)}""")
    anchor=ed.evaluate(anchor_js);assert anchor,ed.evaluate('e=>[e.scrollHeight,e.clientHeight,e.scrollTop]')
    before=ed.evaluate(pos_js,anchor[0]);plus.press('Enter');preserved();after=ed.evaluate(pos_js,anchor[0])
    assert abs(before-after)<=55,('line anchor',before,after)
    choose('#selectLetterSpacing','3px');choose('#selectLineHeight','2.6');choose('#selectColWidth','580px')
    expect(p('#fontSizeVal')).to_have_text('24px')
    assert ed.evaluate("e=>Math.abs(parseFloat(getComputedStyle(e).lineHeight)-2.6*24)<.5")
    narrow=p('#readerContentCard').bounding_box()['width'];choose('#selectColWidth','100%');wide=p('#readerContentCard').bounding_box()['width'];assert wide>narrow+10,(narrow,wide)
    # A mid-text keyboard selection must survive switching emphasis and language.
    ed.focus();ed.press('Control+Home');ed.press('ArrowRight');ed.press('ArrowRight');ed.press('ArrowRight')
    ed.press('Shift+ArrowRight');ed.press('Shift+ArrowRight');ed.press('Shift+ArrowRight')
    needle=page.evaluate('getSelection().toString()');assert len(needle)==3,repr(needle)
    p('#btnToggleBionic').press('Enter');expect(p('#btnToggleBionic')).to_have_attribute('aria-pressed','true');preserved()
    assert ed.locator('b').count()>0
    other='ru' if lang=='kk' else 'kz';p('.lang-btn[data-lang='+other+']').click();preserved()
    resume.press('Enter');expect(ed).to_be_focused();assert page.evaluate('getSelection().toString()')==needle
    p('.lang-btn[data-lang='+('kz' if lang=='kk' else 'ru')+']').click()
    p('#btnToggleFocusPara').press('Enter');expect(p('#btnToggleFocusPara')).to_have_attribute('aria-pressed','true')
    resume.click();ed.press('ArrowRight');expect(ed.locator('.current-paragraph')).to_have_count(1)
    p('#btnEnterZen').press('Enter');expect(p('#btnExitZen')).to_be_focused();p('#btnExitZen').press('Escape');expect(p('#btnEnterZen')).to_be_focused();preserved()
    page.once('dialog',lambda dialog:dialog.dismiss());p('#btnSample2').click();preserved()
    # Merely scrolling is a position, even without a selected word. Reopen this same tab.
    ed.focus();ed.press('Control+Home');ed.evaluate('e=>e.scrollTop=480')
    old=ed.evaluate(anchor_js);assert old
    resume.click();assert abs(ed.evaluate(pos_js,old[0])-old[1])<65
    page.reload();preserved();expect(p('#btnToggleBionic')).to_have_attribute('aria-pressed','true')
    assert abs(ed.evaluate(pos_js,old[0])-old[1])<65,('tab draft position',old,ed.evaluate(pos_js,old[0]))
    quick=p('#btnReaderReset')
    assert quick.bounding_box()['height']>=44 and resume.bounding_box()['height']>=44
    if page.evaluate("matchMedia('(pointer:coarse)').matches"):quick.tap()
    else:quick.press('Enter')
    preserved();expect(p('#fontSizeVal')).to_have_text('22px');expect(p('#selectLineHeight')).to_have_value('1.8')
    expect(p('#selectLetterSpacing')).to_have_value('1px');expect(p('#selectColWidth')).to_have_value('760px');expect(p('#btnToggleBionic')).to_have_attribute('aria-pressed','false')
    # Persist only appearance to another browser session. Make sure everything is usable without a saved text.
    plus.press('Enter');preserved()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    if not offline:
        cat=page.context.new_page()
        try:
            cat.goto(origin+'/for-teachers/app/?lang='+lang);cat.locator('#catalogSearchInput').fill('адаптивный читатель')
            with cat.expect_popup() as pop:cat.locator('a[href="/app/adaptive-reader.html"]').first.click()
            tab=pop.value
            try:
                expect(tab.locator('#readerBodyText')).to_be_editable();expect(tab.locator('#fontSizeVal')).to_have_text('24px')
                assert tab.locator('#readerBodyText').inner_text()!=TEXT
            finally:tab.close()
        finally:cat.close()
    return 'real multiline KK paste, wraps, line anchor, selection retained, width/spacing/font/focus, reset, Zen Escape, same-tab draft'
if __name__=='__main__':sys.exit(checks([('T42','/app/adaptive-reader.html',check)]))
