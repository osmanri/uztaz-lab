from pathlib import Path
from runpy import run_path
from time import monotonic
import re,sys
from playwright.sync_api import expect
run=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))['run_checks']
def check(p,w,lang,off):
 q=p.locator
 mode=p.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")
 names=['Команда Ә','Команда І','Команда C']
 people='\n'.join(names+[names[1]])
 q('#namesInput').fill(people)
 button=q('#spinBtnWrap'); cancel=q('#cancelSpinBtn'); status=q('#roundStatus'); start=q('#newRoundBtn'); modal=q('#winnerModal')
 def area(e):
  e.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})");return e.bounding_box()
 def hit(e):
  area(e)
  if w<=500:e.tap()
  else:e.focus();expect(e).to_be_focused();p.keyboard.press('Enter')
 area(q('#noRepeat'))
 if w<=500:q('label:has(#noRepeat)').tap()
 else:q('#noRepeat').focus();p.keyboard.press('Space')
 expect(q('#noRepeat')).to_be_checked()
 def count(n):
  text=status.inner_text()
  if n:assert re.search(str(n)+r'\s*(?:из|/)\s*3',text),text
  else:assert re.search('завершён|аяқталды',text),text
 def pixels(k):
  return p.evaluate("""k=>{const canvas=document.querySelector('#wheelCanvas'),ctx=canvas.getContext('2d'), d=ctx.getImageData(198,38,5,23).data;
    let pal=Array.from({length:k},(_,i)=>{ctx.fillStyle='hsl('+360*i/k+',80%,70%)';return [parseInt(ctx.fillStyle.slice(1,3),16),parseInt(ctx.fillStyle.slice(3,5),16),parseInt(ctx.fillStyle.slice(5,7),16)]});
    const r=Array(k).fill(0);for(let i=0;i<d.length;i+=4){const ds=pal.map(c=>c.reduce((s,v,j)=>s+(v-d[i+j])**2,0)),m=Math.min(...ds);
      if(m<1500&&d[i+3]===255)r[ds.indexOf(m)]++;}
    return [r.indexOf(Math.max(...r)),r,Array.from(pal)]}""",k)
 # Native modal open/close events once per user spin, no mutation side effects on app.
 p.evaluate("""()=>{window.openSpins=0;new MutationObserver(records=>{for(const rec of records)if(rec.oldValue===null)openSpins++}).observe(document.querySelector('#winnerModal'),{attributes:true,attributeFilter:['open'],attributeOldValue:true})}""")
 count(3)
 if not mode:
  prior=q('#wheelCanvas').evaluate("e=>e.toDataURL()")
  hit(button);expect(cancel).to_be_visible()
  expect(button).to_be_disabled()
  p.wait_for_timeout(160)
  if w<=500:hit(cancel)
  else:p.keyboard.press('Escape')
  expect(cancel).to_be_hidden();expect(button).to_be_focused();count(3)
  assert q('#wheelCanvas').evaluate("e=>e.toDataURL()")==prior
  p.wait_for_timeout(3200)
  assert p.evaluate('openSpins')==0 and not modal.is_visible()
  expect(button).to_be_enabled()
 rem=names.copy();observed=[]
 for i in range(3):
  bn=area(button)
  before=monotonic()
  if i==0:
   x=bn['x']+bn['width']/2;y=bn['y']+bn['height']/2
   if w<=500:
    p.touchscreen.tap(x,y)
    if mode:p.wait_for_timeout(180)
    p.touchscreen.tap(x,y)
   else:p.mouse.dblclick(x,y,delay=12)
  else:hit(button)
  expect(modal).to_have_attribute('open','',timeout=4300)
  dt=monotonic()-before
  winner=q('#winnerName').inner_text();samples=pixels(len(rem))
  assert winner in rem and winner==rem[samples[0]] and max(samples[1])>=37,(winner,rem,samples)
  # Real touch latency is recorded rather than imposing a machine-speed threshold.
  assert p.evaluate('openSpins')==i+1
  observed.append((winner,samples[1],round(dt,2)));rem.remove(winner)
  p.keyboard.press('Escape');expect(modal).to_be_hidden()
  count(len(rem))
  expect(button if i<2 else start).to_be_focused()
 expect(button).to_be_disabled();expect(start).to_be_enabled()
 assert q('#namesInput').input_value()==people
 hit(start);expect(button).to_be_enabled();expect(button).to_be_focused();count(3)
 assert q('#namesInput').input_value()==people
 assert not p.evaluate('document.documentElement.scrollWidth>innerWidth+1')
 print('PASS T03 no-repeat',lang,w,off,'reduced',mode,'selections and real pixel colors',observed,flush=True)
def actual(page,lang,offline):
 for mode in ('no-preference','reduce'):
  page.emulate_media(reduced_motion=mode)
  page.reload()
  check(page,page.viewport_size['width'],lang,offline)
 return 'actual physical rapid double and canvas palette per winner, real cancel, normal/reduced'
if __name__=='__main__': sys.exit(run([('T03 physical','/app/spinner.html',actual)]))
