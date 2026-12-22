import test from 'node:test';
import assert from 'node:assert/strict';
import {numbers,calc,make} from '../assets/js/variants-model.js';
import {score,split,trend} from '../assets/js/reading-model.js';
import {pairs,chain,repeated} from '../assets/js/chain-model.js';
import {arrange,broken} from '../assets/js/seating-model.js';
import {fresh,answer,due,STEPS} from '../assets/js/recall-model.js';
import {next,mark,count} from '../assets/js/ask-model.js';
import {owed,people,letter} from '../assets/js/missed-model.js';
import {common} from '../assets/js/notebooks-model.js';
import {left,total} from '../assets/js/pace-model.js';
import {clean,pdf} from '../assets/js/scan-model.js';

test('formulas are counted without eval, Russian letters and signs included',()=>{
  assert.equal(calc('A*B',[6,12]),72);assert.equal(calc('А × В − 2',[6,12]),70);assert.equal(calc('(a+b)÷2',[4,8]),6);assert.equal(calc('-A+10',[4]),6);assert.equal(calc('1,5*A',[4]),6);
  for(const bad of ['A+','A/B','alert(1)','C','(A','A B','']) assert.equal(calc(bad,[1,0]),null,bad);
});
test('every variant is different and its answer is right',()=>{
  const text='Поезд проехал 240 км за 3 часа.',nums=numbers(text),{list,unique}=make({text,nums,formula:'A/B'},30);
  assert.deepEqual(nums.map(n=>n.v),[240,3]);assert.equal(list.length,30);assert.ok(unique);assert.equal(new Set(list.map(x=>x.text)).size,30);
  for(const x of list){const [a,b]=x.text.match(/\d+/g).map(Number);assert.equal(+x.answer,a/b);assert.ok(Number.isInteger(a/b)&&b>0);}
  const minus=make({text:'Было 9, съели 4',nums:numbers('Было 9, съели 4'),formula:'A-B'},20).list;assert.ok(minus.every(x=>+x.answer>=0));
  const dec=make({text:'Цена 2,5 тг',nums:numbers('Цена 2,5 тг'),formula:'A*2'},5).list;assert.ok(dec.every(x=>/\d,\d/.test(x.text)));
  const fixed=numbers('5 и 7').map((n,i)=>({...n,fixed:i===0}));assert.ok(make({text:'5 и 7',nums:fixed,formula:''},4).list.every(x=>x.text.startsWith('5 и ')));
  const few=make({text:'1',nums:[{...numbers('1')[0],from:1,to:2}],formula:'A'},5);assert.equal(few.list.length,5);assert.equal(few.unique,false);
  assert.equal(make({text:'5',nums:numbers('5'),formula:'A/0'},3).list.length,0);
});
test('reading speed counts correct words only',()=>{
  assert.equal(split('Мама — мыла  раму, 2 раза!').length,5);assert.deepEqual(score(63,3,60),{wpm:60,errors:3,accuracy:95});assert.equal(score(50,0,30).wpm,100);assert.equal(score(0,0,0).wpm,0);
  assert.deepEqual(trend([{name:'А',wpm:40},{name:'А',wpm:50}]).map(r=>[r.wpm,r.before]),[[50,40]]);
});
test('the chain is closed: each question is answered by exactly one card',()=>{
  const {rows,bad}=pairs('7 × 8 = 56\nкітап – книга\nH2O\tвода\nx + 1 = 3 = 2\nпусто\n2-3 | четыре');
  assert.deepEqual(bad,[5]);assert.deepEqual(rows[3],{q:'x + 1 = 3',a:'2'});assert.deepEqual(rows[4],{q:'2-3',a:'четыре'});
  const c=chain(rows);let i=0;const seen=new Set();for(let k=0;k<c.length;k++){seen.add(i);const a=rows.find(r=>r.q===c[i].ask).a;i=c.findIndex(x=>x.have===a);}
  assert.equal(i,0);assert.equal(seen.size,rows.length);assert.deepEqual(repeated([{a:'5'},{a:'5'},{a:'6'}]),['5']);
});
test('seating keeps the rules and every pupil',()=>{
  const names=Array.from({length:27},(_,i)=>'У'+i),rules={cols:3,front:['У1','У2','У3'],apart:[['У4','У5'],['У6','У7'],['У4','У6']],near:[['У8','У9']]};
  for(let k=0;k<10;k++){const p=arrange(names,rules,30);assert.equal(p.length,30);assert.deepEqual(p.filter(Boolean).sort(),[...names].sort());assert.deepEqual(broken(p,rules),[]);}
  assert.equal(broken(['a','b','','','',''],{cols:3,apart:[['a','b']]}).length,1);
});
test('questions come back later and later, forgotten ones start again',()=>{
  let c=fresh('q','a','7А','2026-12-30');assert.equal(c.due,'2026-12-31');const days=[];
  for(let k=0;k<STEPS.length;k++){const d=c.due;c=answer(c,true,d);days.push(c.due);}
  assert.deepEqual(days,['2027-01-03','2027-01-10','2027-01-26','2027-03-02',null]);
  assert.deepEqual([answer({...c,level:3},false,'2026-01-01')].map(x=>[x.level,x.due]),[[0,'2026-01-02']]);
  assert.deepEqual(due([{q:1,due:'2026-01-02',group:'a',level:0},{q:2,due:'2026-01-01',group:'a',level:0},{q:3,due:'2026-01-01',group:'b',level:0},{q:4,due:null,group:'a'}],'a','2026-01-02').map(c=>c.q),[2,1]);
});
test('nobody is asked twice while someone has not been asked',()=>{
  const names=[...'ABCDEFG'];let log={},last='';for(let k=0;k<21;k++){last=next(names,log,{last});log=mark(log,last,'yes');}
  assert.ok(names.every(n=>count(log[n])===3));assert.equal(next(['A','B'],{},{away:['A']}),'B');assert.equal(next(['A'],{},{away:['A']}),null);assert.equal(next(['A'],{},{last:'A'}),'A');
});
test('a missed lesson stays until it is handed over',()=>{
  const l=[{day:'2026-12-02',topic:'Б',home:'№ 5',away:['Аида','Болат'],given:['Болат']},{day:'2026-12-01',topic:'А',away:['Аида'],given:[]}];
  assert.deepEqual(people(l),['Аида']);assert.deepEqual(owed(l,'Аида').map(x=>x.topic),['А','Б']);assert.match(letter('Аида',owed(l,'Аида'),false),/Тема: А[\s\S]*Тема: Б\nНа дом: № 5/);assert.match(letter('Аида',l,true),/Тақырып: А/);
});
test('common mistakes: first those of most pupils',()=>assert.deepEqual(common({a:{x:5},b:{y:1},c:{y:1}},['x','y','z']).map(r=>[r.k,r.who.length,r.n]),[['y',2,2],['x',1,5]]));
test('late stages are squeezed so that the lesson ends on time',()=>{
  const s=[{min:5},{min:20},{min:10},{min:10}];assert.equal(total(s),45);assert.deepEqual(left(s,2,600).map(x=>x.sec),[300,300]);assert.deepEqual(left(s,1,2400).map(x=>x.sec),[1200,600,600]);assert.deepEqual(left(s,3,0).map(x=>x.sec),[0]);
});
test('a shadow on the paper disappears, the ink stays',()=>{
  const w=240,h=160,d=new Uint8ClampedArray(w*h*4);
  const ink=(x,y)=>y%20<3&&x%9<5;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){const p=90+x/w*140,v=ink(x,y)?p*.3:p;d.set([v,v,v*.95,255],(y*w+x)*4);}
  clean(d,w,h);let paper=0,black=0,np=0,nb=0;for(let y=0;y<h;y++) for(let x=0;x<w;x++){const v=d[(y*w+x)*4];if(ink(x,y)){black+=v;nb++;}else{paper+=v;np++;}}
  assert.ok(paper/np>245,'paper '+paper/np);assert.ok(black/nb<60,'ink '+black/nb);
});
test('the PDF table of contents points at the objects',()=>{
  const jpeg=Uint8Array.from([255,216,1,2,3,255,217]),b=Buffer.concat(pdf([{jpeg,w:100,h:200},{jpeg,w:300,h:200}]).map(x=>Buffer.from(x))),s=b.toString('latin1');
  const start=+/startxref\n(\d+)/.exec(s)[1];assert.equal(s.slice(start,start+4),'xref');
  [...s.slice(start).matchAll(/(\d{10}) 00000 n/g)].forEach((m,i)=>assert.ok(s.slice(+m[1]).startsWith(i+1+' 0 obj'),'object '+(i+1)));
  assert.match(s,/\/Count 2/);assert.match(s,/MediaBox\[0 0 842 595\]/);
});
