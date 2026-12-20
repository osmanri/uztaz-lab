import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function home(storage,lang='ru',session={}){
  const nodes={}, events={};
  const node=()=>({setAttribute(){},removeAttribute(k){delete this[k];},appendChild(){},addEventListener(){},querySelector:node});
  vm.runInNewContext(readFileSync('assets/js/home.js','utf8'),{
    document:{documentElement:{lang}, getElementById:id=>nodes[id]??=node(),querySelector:node,createElement:node},
    localStorage:{getItem:key=>storage[key]??null},sessionStorage:{getItem:key=>session[key]??null},
    window:{ULPrivate:{ready:{then:fn=>fn()},mode:session['teacher-session']?'temporary':'verified',verifiedId:'fixture',
      local:{getItem:key=>storage[key]??null},session:{getItem:key=>session[key]??null}},addEventListener:(name,fn)=>events[name]=fn}
  });
  return {nodes,events};
}

test('Today switches from sample to draft and back across tabs',()=>{
  const storage={ul_planner:'invalid'};
  const {nodes,events}=home(storage);
  assert.equal(nodes.tdSample.hidden,false);
  storage.ul_context=JSON.stringify({topic:'secret'});
  events.storage({key:'ul_context'});
  assert.equal(nodes.tdContinue.href,'/lesson#bundle');
  assert.equal(nodes.tdSample.hidden,true);
  delete storage.ul_context;
  events.pageshow();
  assert.equal(nodes.tdContinue.hidden,true);
  assert.equal(nodes.tdSample.hidden,false);
});

test('Today links to the latest supported record without displaying lesson details',()=>{
  for(const lang of ['ru','kk']){
    const record={id:'a#1',task:'week',topic:'secret',grade:'private',parts:{},date:'2026-12-14'};
    const {nodes}=home({ul_planner:JSON.stringify([null,{...record,task:'unknown',id:'2'},record])},lang);
    assert.equal(nodes.tdContinue.href,'/lesson#resume=a%231');
    assert.equal(nodes.tdContinueTopic.textContent,lang==='kk'?'Соңғы апталық жоспар':'Последний план на неделю');
    assert.doesNotMatch(JSON.stringify(nodes),/secret|private/);
  }
});

test('explicit temporary home does not read the legacy planner or compose a resume link',()=>{
  const data=new Proxy({}, {get(obj,key){assert.notEqual(key,'ul_planner');assert.notEqual(key,'ul_context');return obj[key];}});
  const {nodes}=home(data,'ru',{'teacher-session':'temporary'});
  assert.equal(nodes.tdContinue.hidden,true);assert.equal(nodes.tdContinue.href,undefined);assert.equal(nodes.tdSample.hidden,false);
});
