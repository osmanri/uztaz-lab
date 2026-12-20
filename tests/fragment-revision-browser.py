"""F08 selected task revision on synthetic loopback /ai and /lesson, never a real provider."""
import json,os,socket,tempfile
from pathlib import Path
from functools import partial
from runpy import run_path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
G=run_path(str(Path(__file__).with_name('generation-review-browser.py')));H=G['H'];T=G['T']
def init_mock(p):
    p.evaluate("""() => {
    const original=window.fetch;window.frags=[];window.mode='ok';
    window.fetch=(url,opt)=>{
      const body=opt?.method==='POST'&&JSON.parse(opt.body);if(!body||body.task!=='fragment')return original(url,opt);
      window.frags.push(body);
      const ok=()=>Response.json({status:'success',text:window.next,left:3});
      if(mode==='limit')return Promise.resolve(Response.json({status:'limit',left:0},{status:429}));
      if(mode==='wait')return new Promise((resolve,reject)=>{window.finish=()=>resolve(ok());opt.signal.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError')),{once:true});});
      return Promise.resolve(ok());
    };}""")
def controls(box):
    box.locator('summary').click()
    ar=box.locator('textarea');bs=box.locator('button');return ar.nth(0),ar.nth(1),ar.nth(2),bs.nth(0),bs.nth(1),bs.nth(2)
def planner_records(page):
    # Production read API respects the tab/account boundary. Never inspect raw storage keys.
    return page.evaluate("async()=>{const {read}=await import('/lesson/common.js');return read('planner',[])}")
def matching_record(page,record_id):
    [record]=[r for r in planner_records(page) if r['id']==record_id]
    return record
def assert_one_edit(page,before,source,new):
    assert source!=new and before['parts']['sheet'].count(source)==1
    expected={**before['parts'],'sheet':before['parts']['sheet'].replace(source,new,1)}
    assert matching_record(page,before['id'])=={**before,'parts':expected}
    sheet=page.locator('#result-bundle [data-part=sheet] .content')
    expect(sheet).to_contain_text(new);expect(sheet).not_to_contain_text(source)
def run(w,lang,width):
  with tempfile.TemporaryDirectory() as profile:
    srv=H['Server'](('127.0.0.1',0),partial(G['Fake'],directory=str(H['ROOT'])));srv.posts=0;srv.cut=False
    th=Thread(target=srv.serve_forever,daemon=True);th.start();o=f'http://127.0.0.1:{srv.server_port}';closed=False;c=H['open_ctx'](w,profile,lang,width,False);p=c.pages[0];q=p.locator
    try:
      p.goto(o+'/ai/?task=test&lang='+lang);T['wait_for_cache'](p,['/ai/','/lesson/'])
      q('[name=subject]').fill('Synthetic');q('[name=grade]').fill('7');q('#aiTopic').fill('F08 synthetic');q('#aiLangSel').select_option(lang)
      q('#aiNotes').fill('Два задания, всего 5 баллов.' if lang=='ru' else 'Екі тапсырма, барлығы 5 балл.');srv.text=G['RU' if lang=='ru' else 'KK']
      q('#aiGo').click();box=q('#aiFragment');expect(box).to_be_visible()
      init_mock(p);src,ask,alt,send,accept,cancel=controls(box)
      opts=box.locator('select option');expect(opts).to_have_count(2);box.locator('select').select_option('1');selected=src.input_value()
      expected=selected.replace('2+3','6+4')
      assert selected!=expected and 'F08' not in selected
      request='Сделай другой пример.';ask.fill(request);p.evaluate("str=>{window.next=str;window.mode='wait'}",expected)
      library=lambda:p.evaluate('ULLib.all()');before=library();assert len(before)==1
      send.evaluate('(b)=>{b.click();b.click()}');p.wait_for_function('window.frags.length===1')
      body=p.evaluate('frags[0]');assert body=={'task':'fragment','source':selected,'lang':lang,'notes':request} and library()==before
      q('[name=grade]').fill('8');p.evaluate('finish()');expect(send).to_be_enabled();expect(alt).to_have_value(selected);expect(ask).to_have_value(request);assert library()==before
      q('[name=grade]').fill('7');send.click();alt.fill('Моя правка');cancel.click();expect(ask).to_have_value(request);expect(alt).to_have_value('Моя правка');assert library()==before
      p.evaluate("window.mode='ok'");send.click();expect(alt).to_have_value(expected);assert library()==before;cancel.click();expect(alt).to_have_value(selected)
      p.clock.install();p.evaluate("window.mode='wait'");send.click();p.clock.fast_forward(46000);expect(send).to_be_enabled();expect(ask).to_have_value(request);assert library()==before
      p.evaluate("window.mode='limit'");send.click();expect(send).to_be_disabled();expect(ask).to_have_value(request);assert p.evaluate('frags.length')==5 and library()==before
      # Keep the accepted record intact even when a proposed score fails F07.
      alt.fill(expected.replace('3 балл','7 балл'));accept.click();assert library()==before
      z=c.new_page();z.goto(o+'/lesson/?sample=bundle&lang='+lang+'#bundle');Z=z.locator
      out=Z('#result-bundle');expect(out.locator('.result')).to_be_visible()
      record_id=out.get_attribute('data-id');prev=matching_record(z,record_id)
      # Create a second similar lesson and deliberately reopen the older one.
      # An implementation that always updates the latest row must fail here.
      Z('#sample-bundle').click();other_id=out.get_attribute('data-id');assert other_id!=record_id
      other=matching_record(z,other_id);Z('#to-memory').click()
      history=Z('#history button[data-open]');expect(history).to_have_count(2);history.nth(1).click()
      expect(out).to_have_attribute('data-id',record_id)
      zz=Z('#result-bundle [data-part=sheet] .f08-fragment');ss,aa,vv,go,yes,no=controls(zz)
      assert z.evaluate("ULPrivate.mode")==p.evaluate("ULPrivate.mode")=="temporary"
      first=ss.input_value();changed='Сравни ½ и 3/4.' if lang=='ru' else '½ және 3/4 салыстыр.'
      aa.fill(request);vv.fill(changed);grade=Z('#grade').input_value();Z('#grade').fill('8');yes.click();assert planner_records(z)==[other,prev]
      Z('#grade').fill(grade);expect(vv).to_have_value(changed);expect(aa).to_have_value(request)
      srv.shutdown();srv.server_close();th.join();closed=True;c.set_offline(True)
      with socket.socket() as s:assert s.connect_ex(('127.0.0.1',srv.server_port))!=0
      yes.click();assert_one_edit(z,prev,first,changed);assert matching_record(z,other_id)==other and len(planner_records(z))==2
      # Offline /ai keeps old record; refuses a full/blocked write without evicting it.
      alt.fill(expected)
      # Simulate browser storage quota only during this user's explicit accept;
      # no reliance on the physical key or writes to another tab's records.
      accept.evaluate("""b=>{const original=Storage.prototype.setItem;let attempts=0;
        try{Storage.prototype.setItem=function(){attempts++;throw new DOMException('Fixture quota','QuotaExceededError')};b.click()}
        finally{Storage.prototype.setItem=original}
        if(!attempts)throw Error('Unable to exercise the real storage failure path');
      }""")
      assert library()==before;expect(alt).to_have_value(expected)
      accept.click();after=library();assert len(after)==2 and after[1]==before[0] and after[0]['text']==before[0]['text'].replace(selected,expected,1)
      assert p.evaluate('frags.length')==5 and srv.posts==1;expect(box.locator('summary')).to_be_visible()
      c.close();c=H['open_ctx'](w,profile,lang,width,True);z=c.pages[0]
      res=z.goto(o+'/lesson/?lang='+lang+'&offline=f08#bundle',wait_until='domcontentloaded')
      assert res.from_service_worker and res.headers.get('server-timing')=='ul-saved'
      # Cold start should restore the shell, not reopen the previous guest tab's material.
      sample=z.locator('#sample-bundle');expect(sample).to_be_visible()
      assert z.evaluate('ULPrivate.mode')=='temporary' and planner_records(z)==[]
      sample.click()
      ZZ=z.locator('#result-bundle [data-part=sheet] .f08-fragment');s,a,v,b,accept,_=controls(ZZ)
      new_id=z.locator('#result-bundle').get_attribute('data-id');assert new_id!=record_id
      old=matching_record(z,new_id);line=s.input_value()
      v.fill(changed);accept.focus();z.keyboard.press('Enter');assert_one_edit(z,old,line,changed)
      print('PASS F08',lang,width,'one exact POST per deliberate request, double-click/cancel/class change/timeout/limit/blocked storage safe; exact /ai and lesson manual edits offline; cold shell opens a fresh guest sample',flush=True)
    finally:
      c.close()
      if not closed:srv.shutdown();srv.server_close();th.join()
if __name__=='__main__':
  with sync_playwright() as w:
    for l in ('ru','kk'):
      for width in map(int,os.environ.get('TEST_WIDTHS','390,1280').split(',')):run(w,l,width)
