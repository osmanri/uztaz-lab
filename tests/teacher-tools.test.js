import test from 'node:test';
import assert from 'node:assert/strict';
import {quarter,markOf,formative,summary} from '../assets/js/quarter-model.js';
import {pack,unpack,taskCode,readTask,keyCode,readKey,answerCode,answersIn,results,right,parse} from '../assets/js/homework-model.js';
import {message} from '../assets/js/parents-model.js';
import {plan,total,role,at} from '../assets/js/duo-model.js';
import {codes,find,gray,letters} from '../assets/js/marker.js';

test('quarter marks follow the 2026 order',()=>{
  // F = ΣB/(10·M)·100, P = ΣPb/(R·Pn)·100, Q = F/2 + P/2
  const p=quarter({kind:'primary',fo:'8 9 10',works:[{raw:'10',max:14},{raw:'12',max:14}]});
  assert.equal(p.exact.toFixed(3),(45+(22/28*100)/2).toFixed(3));assert.equal(p.mark,4);
  const s=quarter({kind:'senior',fo:'8',works:[{raw:'15',max:20},{raw:'14',max:20}],final:{raw:'17',max:30}});
  assert.equal(s.exact.toFixed(3),(20+29/40*25+17/30*50).toFixed(3));
  assert.deepEqual([39,40,64,65,84,85].map(markOf),[2,3,3,4,4,5]);
  assert.equal(formative('8,5').avg,8.5);assert.ok(formative('11').error);assert.ok(formative('0').error);
});
test('the forecast is the smallest score that gives the mark',()=>{
  for(const fo of ['3','6,5','9 10']) for(const a of [0,9,20]){
    const q=quarter({kind:'senior',fo,works:[{raw:String(a),max:20}],final:{raw:'',max:25}});
    for(const m of [3,4,5]){
      const mark=x=>quarter({kind:'senior',fo,works:[{raw:String(a),max:20}],final:{raw:String(x),max:25}}).mark;
      if(q.need[m]===null) assert.ok(mark(25)<m);
      else{assert.ok(mark(q.need[m])>=m);if(q.need[m]) assert.ok(mark(q.need[m]-1)<m);}
    }
  }
  const wait=quarter({kind:'senior',fo:'8',works:[{raw:'',max:20}],final:{raw:'',max:25}});
  assert.equal(wait.wait,'works');
  assert.equal(quarter({kind:'primary',fo:'',works:[{raw:'5',max:12}]}).wait,'fo');
  assert.equal(quarter({kind:'primary',fo:'8',works:[{raw:'13',max:12}]}).error,1);
  assert.deepEqual(summary([{mark:5},{mark:3},{mark:2},{mark:4}]),{n:4,5:1,4:1,3:1,2:1,quality:50,passed:75});
});
const work={i:'abc123',t:'Бөлшектер, 5 «Ә»',q:[{q:'7 × 8 = ?',o:['54','56','58'],a:1},{q:'½ ондықпен 😀',a:'0,5; 1/2'}],got:{}};
test('homework links survive, hide the answers and notice damage',()=>{
  const code=taskCode(work),t=readTask(code);
  assert.deepEqual(t,{i:'abc123',t:work.t,q:[{q:'7 × 8 = ?',o:['54','56','58']},{q:'½ ондықпен 😀',o:undefined}]});
  assert.ok(!JSON.stringify(unpack(code)).includes('0,5'));
  assert.equal(readKey(keyCode(work)).q[1].a,'0,5; 1/2');assert.equal(readKey(keyCode(work)).q[0].a,1);
  for(let i=0;i<code.length;i+=5) assert.equal(readTask(code.slice(0,i)+(code[i]==='A'?'B':'A')+code.slice(i+1)),null,'changed '+i);
  assert.equal(readTask(code.slice(0,-3)),null);assert.equal(readTask(pack([1,2,3])),null);
  assert.equal(unpack(pack('Әә Ғғ Ққ Ңң Өө Ұұ Үү Һһ Іі Ёё № «»')),'Әә Ғғ Ққ Ңң Өө Ұұ Үү Һһ Іі Ёё № «»');
});
test('answers are read from any copied chat and checked',()=>{
  const r=(u,n,a)=>'https://x.kz/homework#r='+answerCode({i:'abc123',u,n,a});
  const chat='[22.12, 09:14] Мама Айгерім: '+r('aaaa1','Айгерім',[1,'1/2'])+'\nСпасибо!\n[09:15] '+r('bbbb2','Дамир',[0,'0.5'])+' '+r('cccc3','Ерлан','x'.length?['','5']:[]).slice(0,-4);
  const {found,broken}=answersIn(chat);
  assert.equal(found.length,2);assert.equal(broken,1);
  const got=Object.fromEntries(found.map(a=>[a.u,{n:a.n,a:a.a}])),res=results({...work,got});
  assert.deepEqual(res.rows.map(x=>[x.name,x.score]),[['Айгерім',2],['Дамир',1]]);
  assert.deepEqual(res.hard.map(x=>x.i),[0]);
  assert.equal(right({a:'Астана'},' астана. '),true);assert.equal(right({a:'x=3'},'x = 3'),true);assert.equal(right({a:'5'},''),null);
});
test('a test pasted from Word becomes questions',()=>{
  const q=parse('1. 7 × 8 = ?\nA) 54\nB) 56 *\nC) 58\n2) Столица?\nОтвет: Астана\n3. Выберите\nА) да\nБ) нет\nВ) не знаю\nОтвет: В\n\n4. Қай жыл?\n*A. 1991\nB. 1995');
  assert.deepEqual(q,[{q:'7 × 8 = ?',o:['54','56','58'],a:1},{q:'Столица?',a:'Астана'},{q:'Выберите',o:['да','нет','не знаю'],a:2},{q:'Қай жыл?',o:['1991','1995'],a:0}]);
});
test('a parent reads a clear and kind message',()=>{
  const state={lang:'ru',subject:'Математика',work:'СОР 2',teacher:'А. С.',tasks:[{goal:'складывать дроби',max:4},{goal:'сокращать дроби',max:6}]};
  const text=message({name:'Аида',values:['4','2']},state).text;
  assert.match(text,/Аида: результат 6 из 10 \(60%\)/);assert.match(text,/получается: складывать дроби/);assert.match(text,/повторить: сокращать дроби/);
  assert.ok(message({name:'Аида',values:['9','2']},state).error);assert.ok(message({name:'Аида',values:['','2']},state).error);
  const [kk,ru]=message({name:'Аида',values:['4','2']},{...state,lang:'both',tasks:[{goal:'складывать дроби / бөлшектерді қосу',max:4},{goal:'1/2 от числа',max:6}]}).text.split('\n\n');
  assert.match(kk,/шығады: бөлшектерді қосу\./);assert.match(ru,/получается: складывать дроби\./);assert.match(ru,/повторить: 1\/2 от числа/);
  const q=message({name:'Аида',need:{3:1,4:16,5:28},open:'final',top:30},{...state,quarter:{kind:'senior'}}).text;
  assert.match(q,/для «5» нужно 28 балл\., для «4» нужно 16/);
});
test('a combined lesson gives every grade the teacher and keeps to the bell',()=>{
  for(const n of [2,3]) for(const m of [30,35,40,45]){
    const s=plan(n,m);assert.equal(total(s),m);assert.ok(s.every(x=>x.min>0));
    for(let c=0;c<n;c++) assert.ok(s.some(x=>x.who===c));
  }
  const s=plan(2,45);assert.equal(role(s,1,0),'teacher');assert.equal(role(s,1,1),'before');assert.equal(role(s,2,0),'after');
  assert.equal(at(s,0).i,0);assert.equal(at(s,s[0].min*60).i,1);assert.equal(at(s,45*60).i,s.length);
});
test('paper cards: every pupil, every side, no wrong reading',()=>{
  assert.equal(codes.length,40);
  const w=1280,h=960,d=new Uint8ClampedArray(w*h*4);let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  for(let round=0;round<4;round++){
    for(let i=0;i<w*h;i++){d[4*i]=d[4*i+1]=d[4*i+2]=130+60*(i%w)/w+rnd()*22;}
    for(let id=1;id<=40;id++){
      const cx=80+((id-1)%8)*160,cy=100+Math.floor((id-1)/8)*190,s=20,tilt=(id%5-2)*.14,a=((id+round)%4)*Math.PI/2+tilt,c=codes[id-1];
      for(let Y=-46;Y<46;Y++)for(let X=-46;X<46;X++){
        const u=(X*Math.cos(a)+Y*Math.sin(a))/s,v=(-X*Math.sin(a)+Y*Math.cos(a))/s;
        if(Math.abs(u)>1.6||Math.abs(v)>1.6) continue;
        let black=false;
        if(Math.abs(u)<1&&Math.abs(v)<1){const x=Math.floor((u+1)*3),y=Math.floor((v+1)*3);black=!x||!y||x===5||y===5||!!(c>>((y-1)*4+x-1)&1);}
        const p=((cy+Y)*w+cx+X)*4;d[p]=d[p+1]=d[p+2]=(black?55:215)+rnd()*24;
      }
    }
    const got=new Map(find(gray({data:d,width:w,height:h})).map(m=>[m.id,m.answer]));
    for(const [id,a] of got) assert.equal(a,letters[(4-(id+round)%4)%4],'card '+id);
    assert.ok(got.size>=38,'read '+got.size);
  }
});
