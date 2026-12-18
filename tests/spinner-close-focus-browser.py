"""T03 focus: real native dialog, keyboard, mouse/touch; order only the former app close callback in tests."""
import json,os,sys
from pathlib import Path
from runpy import run_path
from playwright.sync_api import expect
ROOT=Path(os.environ.get('SPINNER_ROOT',Path(__file__).resolve().parents[1]))
harness=run_path(str(ROOT/'tests/timeline-and-map-browser.py'))
GATE="""(()=>{
let pending=null;const trace=[];const active=()=>document.activeElement?.id||document.activeElement?.tagName;
window.t03Trace=trace;window.t03Shows=0;window.t03Pending=()=>Boolean(pending);
document.addEventListener('close',e=>{
 if(e.target.id!=='winnerModal')return;
 if(!e.isTrusted||e.target.open||pending)throw Error('Unexpected close');
 pending=[];trace.push(['native-close',active(),e.isTrusted]);
},true);
window.t03Continue=()=>{if(!pending)throw Error('Expected a native close');
 const fns=pending;pending=null;trace.push(['deliver',active(),fns.length]);fns.forEach(f=>f());trace.push(['after',active()]);};
const proto=HTMLDialogElement.prototype,add=proto.addEventListener;
proto.addEventListener=function(type,listener,opt){
 if(this.id!=='winnerModal'||type!=='close'||typeof listener!=='function')return add.call(this,type,listener,opt);
 return add.call(this,type,function(e){pending.push(()=>listener.call(this,e));},opt);
};
document.addEventListener('focusin',()=>trace.push(['focus',active()]),true);
for(const type of ['keydown','keyup'])document.addEventListener(type,e=>trace.push([type,e.code,active(),e.isTrusted]),true);
document.addEventListener('DOMContentLoaded',()=>{const el=document.querySelector('#winnerModal');if(!el)return;
new MutationObserver(rs=>{for(const r of rs)if(r.oldValue===null)window.t03Shows++;}).observe(el,{attributes:true,attributeFilter:['open'],attributeOldValue:true});});
})();"""
ROUTE='/app/spinner.html'
def ready(p,offline,motion):
    # Don't interrupt a first-ever cache preparation when reloading to install the observer below.
    if not offline:harness['wait_for_cache'](p,[ROUTE])
    p.add_init_script(GATE);p.reload();p.emulate_media(reduced_motion=motion)
    p.locator('#namesInput').fill('Әлия\nДана')
def award(p,key='Enter',prior_field=False):
    q=p.locator;names=q('#namesInput');close=q('#closeWinner')
    q('#spinBtnWrap').press('Enter')
    if prior_field:
        expect(names).to_have_js_property('readOnly',True)
        (names.tap() if p.viewport_size['width']<=390 else names.click())
        expect(names).to_be_focused()
        assert not q('#winnerModal').is_visible()
    expect(q('#winnerModal')).to_be_visible();expect(close).to_be_focused()
    if key=='pointer':
        # Standard motion, not the reduced-motion double-tap grace interval.
        (close.tap() if p.viewport_size['width']<=390 else close.click())
    else:p.keyboard.press(key)
    expect(q('#winnerModal')).to_be_hidden();p.wait_for_function('t03Pending()')
def deliver(p):p.evaluate('t03Continue()')
def tab_to(p,locator):
    for _ in range(70):
        if locator.evaluate('e=>e===document.activeElement'):return
        p.keyboard.press('Tab')
    raise AssertionError(('Not in tab order',p.evaluate('t03Trace')))
def post(p,l,offline):
    ready(p,offline,'reduce');q=p.locator;spin=q('#spinBtnWrap');mode=q('#noRepeat');new=q('#newRoundBtn');names=q('#namesInput')
    award(p);deliver(p);expect(spin).to_be_focused()
    award(p);tab_to(p,mode);expect(mode).to_be_focused();deliver(p)
    p.keyboard.press('Space');p.wait_for_timeout(530)
    log=p.evaluate('t03Trace');state=p.evaluate("()=>[noRepeat.checked,document.activeElement.id,t03Shows,document.getElementById('winnerModal').open]")
    print('TRACE moved',l,p.viewport_size['width'],offline,json.dumps(log[-11:]),state,flush=True)
    assert state==[True,'noRepeat',2,False],('Space must toggle the checkbox, not start another spin',state,log[-11:])
    assert any(x==['keydown','Space','noRepeat',True] for x in log) and any(x[0]=='native-close' and x[2] for x in log)
    award(p,'Escape');deliver(p);expect(spin).to_be_focused()
    award(p,'Escape');deliver(p);expect(new).to_be_focused();expect(spin).to_be_disabled()
    new.press('Enter');expect(spin).to_be_focused();expect(spin).to_be_enabled()
    award(p);tab_to(p,names);deliver(p);expect(names).to_be_focused()
    p.keyboard.press('Control+End');p.keyboard.insert_text(' Z');expect(names).to_have_value('Әлия\nДана Z')
    assert p.evaluate('t03Shows')==5 and not q('#winnerModal').is_visible()
    return 'Enter/Escape, explicit Tab→checkbox Space and Tab→editor preserved; no second spin; exhausted focus'
def prior(p,l,offline):
    ready(p,offline,'no-preference');q=p.locator;spin=q('#spinBtnWrap');new=q('#newRoundBtn')
    q('#noRepeat').press('Space');expect(q('#noRepeat')).to_be_checked()
    for i,(key,expected) in enumerate([('pointer',spin),('Escape',new)]):
        award(p,key,True)
        # No user choice after close: a focus that existed before showModal is NOT the return target.
        deliver(p);focus=p.evaluate('document.activeElement.id')
        print('TRACE prior',l,p.viewport_size['width'],offline,'close',key,'result',focus,'expected',expected.get_attribute('id'),flush=True)
        assert focus==expected.get_attribute('id'),('wrong default after mid-spin focus',focus,p.evaluate('t03Trace.slice(-12)'))
        assert p.evaluate('t03Shows')==i+1
    expect(spin).to_be_disabled();new.press('Enter');expect(spin).to_be_enabled();expect(spin).to_be_focused()
    return 'true pointer on readonly field during both spins; pointer close→Spin, Escape→New round; no after-close movement'
if __name__=='__main__':
    cases={'post':('T03 moved focus',ROUTE,post),'prior':('T03 prior focus',ROUTE,prior)}
    sys.exit(harness['run_checks']([cases[k] for k in os.environ.get('T03_PATH','post,prior').split(',')]))
