"""T35: actual 1D classroom cart + x(t) graph, online and after cold offline reopen."""
import importlib.util
from pathlib import Path
import os,re,sys
from playwright.sync_api import expect
here=Path(__file__).resolve().parent
root=Path(os.environ.get('T35_CHECKOUT',here.parent))
spec=importlib.util.spec_from_file_location('motion_harness',root/'tests/timeline-and-map-browser.py')
h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
route='/app/motion-simulator.html'
def check(page,lang,offline):
    p=page.locator
    p('[data-tab=linear]').press('Enter')
    touch=page.evaluate('navigator.maxTouchPoints>0')
    if offline and touch and p('#ulOffline button').is_visible():p('#ulOffline button').tap()
    def act(q):
        if touch:q.tap()
        else:q.press('Enter')
    def field(name,value):
        q=p('#numLin'+name);q.fill(str(value));q.press('Tab')
    uniform=p('[onclick*="setLinearPreset"][onclick*="uniform"]')
    play=p('#btnPlayPauseLinear')
    act(uniform);field('MaxT',10)
    p('#linRate').select_option('1')
    expect(p('#linGuide')).to_contain_text('арбаша' if lang=='kk' else 'тележка')
    expect(p('#linearCanvas')).to_be_visible();expect(p('#linGraph')).to_be_visible()
    expect(p('#numLinV0')).to_have_value('2')
    assert p('html').evaluate('e=>e.scrollWidth<=innerWidth+1'),page.evaluate("""[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,8).map(e=>[e.id,e.className,e.getBoundingClientRect().right])""")
    if touch:assert p('#linRate').bounding_box()['height']>=44
    def stat(id):return p('#linCur'+id).inner_text()
    def graph(t,x):
        # Independent reconstruction from the rendered axis tick labels, guide, marker, and curve.
        # Read the cart's actual painted pixels, not a data attribute holding its intended coordinate.
        result=p('#linGraph').evaluate("""g=>{
          let texts=[...g.querySelectorAll('#linAxes text')];
          let nums=anchor=>texts.filter(n=>n.getAttribute('text-anchor')===anchor && /^-?[\\d.]+$/.test(n.textContent));
          let ys=nums('end'), xs=nums('middle'), n=k=>+k.textContent;
          let pt=g.querySelector('#linPoint'),cx=+pt.getAttribute('cx'),cy=+pt.getAttribute('cy');
          let tx0=+xs[0].getAttribute('x'), tx1=+xs.at(-1).getAttribute('x');
          let y0=+ys[0].getAttribute('y')-4,y1=+ys.at(-1).getAttribute('y')-4;
          let time=n(xs[0])+(cx-tx0)*(n(xs.at(-1))-n(xs[0]))/(tx1-tx0);
          let pos=n(ys[0])+(cy-y0)*(n(ys.at(-1))-n(ys[0]))/(y1-y0);
          let c=g.querySelector('#linCurve'),l=0,r=c.getTotalLength();
          for(let i=0;i<28;i++){let m=(l+r)/2;if(c.getPointAtLength(m).x<cx)l=m;else r=m;}
          let d=c.getPointAtLength((l+r)/2);
          let guide=g.querySelector('#linGuideLine');
          if(Math.abs(+guide.getAttribute('x1')-cx)>.01 || Math.abs(+guide.getAttribute('y2')-cy)>.01)throw Error('guide detached');
          let canvas=document.querySelector('#linearCanvas'),ctx=canvas.getContext('2d'),w=canvas.width,H=canvas.height,buf=ctx.getImageData(0,0,w,H).data,lo=w,hi=-1;
          for(let i=0;i<buf.length;i+=4)if(buf[i]===40&&buf[i+1]===95&&buf[i+2]===165&&buf[i+3]===255){let x=(i/4)%w;lo=Math.min(lo,x);hi=Math.max(hi,x);}
          if(hi<=lo || lo<0 || hi>=w)throw Error('no full cart visible');
          return [time,pos,Math.hypot(d.x-cx,d.y-cy),(hi+lo)/2/w,lo,hi,w];
        }""")
        assert abs(result[0]-t)<.025 and abs(result[1]-x)<.12 and result[2]<.45,(t,x,result)
        assert abs(float(stat('T').split()[0])-t)<.025 and abs(float(stat('X').split()[0])-x)<.12,(t,x,stat('X'))
        return result[3]
    assert stat('T')=='0.00 с' and stat('V')=='2.0 м/с'
    left=graph(0,0)
    p('#linSeek').press('End');right=graph(10,20)
    assert right>left+.48,(left,right)
    expect(play).to_contain_text('Қайталау' if lang=='kk' else 'Повторить')
    p('#linSeek').press('Home')
    for _ in range(50):page.keyboard.press('ArrowRight')
    mid=graph(5,10)
    assert abs((mid-left)/(right-left)-.5)<.015,(left,mid,right)
    expect(p('#linSceneReadout')).to_contain_text('t = 5.00 с · x = 10.0 м')
    assert stat('Path')=='10.0 м' and stat('Disp')=='10.0 м'
    repeat=p('#tab-linear .playback-toolbar [onclick="motionApp.resetLinear()"]')
    repeat.press('Space');graph(0,0)
    # Physically advance via animation, then check that pausing freezes both rendered views.
    play.press('Enter')
    page.wait_for_function("parseFloat(document.querySelector('#linCurT').textContent)>.18")
    play.press('Space')
    paused=float(stat('T').split()[0]);assert .15<=paused<3,paused
    graph(paused,2*paused)
    before=p('#linPoint').get_attribute('cx');page.wait_for_timeout(120)
    assert p('#linPoint').get_attribute('cx')==before and float(stat('T').split()[0])==paused
    for rate in [.5,2]:
        p('#linRate').select_option(str(rate));play.press('Enter')
        page.wait_for_function("document.querySelector('#btnPlayPauseLinear').getAttribute('aria-pressed')==='true'")
        # Read both clocks in one on-page interval; tolerate one delayed frame under concurrent CI load.
        elapsed=page.evaluate("""()=>new Promise(resolve=>{
          requestAnimationFrame(()=>{let t0=performance.now(),s0=parseFloat(document.querySelector('#linCurT').textContent);
          setTimeout(()=>requestAnimationFrame(()=>resolve([(performance.now()-t0)/1000,parseFloat(document.querySelector('#linCurT').textContent)-s0])),450);});
        })""")
        assert abs(elapsed[1]/elapsed[0]-rate)<.24,(rate,elapsed)
        play.press('Space');assert stat('V')=='2.0 м/с'
    before_step=float(stat('T').split()[0])
    p('[onclick*="stepForwardLinear"]').press('Enter')
    assert abs(float(stat('T').split()[0])-before_step-.1)<.012
    # Editing physical velocity restarts at the beginning; playback rate does not alter the physics.
    field('V0',4);graph(0,0);p('#linSeek').press('End');graph(10,40)
    act(play);page.wait_for_function("parseFloat(document.querySelector('#linCurT').textContent)>0 && parseFloat(document.querySelector('#linCurT').textContent)<3")
    play.press('Space')
    field('V0',31);expect(p('#linError')).to_be_visible()
    expect(p('#sliderLinV0')).to_have_value('4')
    act(p('[onclick*="setLinearPreset"][onclick*="brake"]'))
    # v=15-2.5t; reversal at 6 s, final x=5, displacement=25 but distance=65.
    p('#linSeek').press('End');graph(10,5)
    assert stat('Disp')=='25.0 м' and stat('Path')=='65.0 м' and stat('V')=='-10.0 м/с'
    response=page.reload();p('[data-tab=linear]').press('Enter')
    if offline:assert response.from_service_worker
    graph(10,5);expect(p('#linRate')).to_have_value('2')
    expect(p('#sliderLinX0')).to_have_value('-20');expect(p('#numLinV0')).to_have_value('15')
    expect(play).to_have_attribute('aria-pressed','false')
    # Largest supported run stays on the adaptive track and in graph units.
    field('X0',50);field('V0',30);field('A',10);field('MaxT',25);p('#linSeek').press('End');graph(25,3925)
    field('MaxT',2);act(uniform)
    expect(p('#numLinMaxT')).to_have_value('10')  # The 5 s teaching example remains reachable after a short trial.
    p('#linRate').select_option('1');repeat.press('Enter');graph(0,0)
    return 'cart pixels + graph interpolation, 2 m/s × 5 s = 10 m, rate/pause/replay, signed reversal, edges, saved route'
if __name__=='__main__':
    candidate=os.environ.get('T35_CANDIDATE')
    if candidate:
        translate=h.Quiet.translate_path
        h.Quiet.translate_path=lambda self,path:candidate if path.partition('?')[0]==route else translate(self,path)
    sys.exit(h.run_checks([('T35',route,check)]))
