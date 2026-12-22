import {T,el,icon,btn,field,input,choice,load,save,printSheet,esc} from './kit.js?v=1';
import {names,namesField} from './more.js?v=1';
import {arrange,broken} from './seating-model.js?v=1';
const KEY='ul_seating',host=document.getElementById('app');
let state={cols:3,rows:5,front:[],apart:[],near:[],plan:[],...load(KEY,{})};
const keep=()=>save(KEY,state),seats=()=>state.cols*state.rows*2;
let picked=-1;
function draw(){
  picked=-1;const all=names();
  for(const k of ['front']) state[k]=state[k].filter(n=>all.includes(n));
  for(const k of ['apart','near']) state[k]=state[k].filter(p=>p.every(n=>all.includes(n)));
  // A changed list keeps the places of everybody who is still in it
  let plan=Array.from({length:seats()},(_,i)=>all.includes(state.plan[i])?state.plan[i]:'');
  const lost=all.filter(n=>!plan.includes(n));for(const n of lost){const i=plan.indexOf('');if(i>=0) plan[i]=n;}
  state.plan=plan;keep();
  const list=el('details','kit-card',el('summary','',icon('users'),el('b','',T('Список класса','Сынып тізімі')),el('small','',all.length?String(all.length):'')),namesField(()=>{clearTimeout(draw.t);draw.t=setTimeout(redraw,500);}));list.open=!all.length;
  const size=el('section','kit-card',el('div','kit-grid',field(T('Рядов','Қатар саны'),choice([2,3,4,5].map(n=>[n,n]),state.cols,v=>{state.cols=+v;keep();draw();})),field(T('Парт в ряду','Қатардағы парта'),choice([3,4,5,6,7,8].map(n=>[n,n]),state.rows,v=>{state.rows=+v;keep();draw();}))));
  const parts=[list,size];
  if(all.length>seats()) parts.push(el('p','kit-bad',T('Мест меньше, чем учеников: ','Орын оқушыдан аз: ')+seats()+' < '+all.length));
  if(all.length) parts.push(rules(all),room());
  host.replaceChildren(...parts);
}
function redraw(){const box=host.querySelector('details textarea'),at=box?.selectionStart;draw();const n=host.querySelector('details textarea');if(box&&n){host.querySelector('details').open=true;n.focus();n.setSelectionRange(at,at);}}
function rules(all){
  const box=el('section','kit-card',el('h2','',T('Правила','Ережелер'))),opts=[['',T('Выберите','Таңдаңыз')],...all.map(n=>[n,n])];
  const chip=(text,run)=>{const b=btn(text,'times',run,'seat-chip');b.title=T('Убрать правило','Ережені алып тастау');return b;};
  const f=el('div','kit-row',...state.front.map(n=>chip(n,()=>{state.front=state.front.filter(x=>x!==n);keep();draw();})),choice([['',T('Добавить ученика','Оқушы қосу')],...all.filter(n=>!state.front.includes(n)).map(n=>[n,n])],'',v=>{if(v){state.front.push(v);keep();draw();}}));
  const pair=(key,title)=>{
    let a='';const s1=choice(opts,'',v=>{a=v;}),s2=choice(opts,'',v=>{if(a&&v&&a!==v){state[key].push([a,v]);keep();draw();}});
    s1.setAttribute('aria-label',title+' 1');s2.setAttribute('aria-label',title+' 2');
    return el('div','seat-rule',el('b','',title),el('div','kit-row',...state[key].map((p,i)=>chip(p.join(' + '),()=>{state[key].splice(i,1);keep();draw();})),s1,s2));
  };
  f.querySelector('select').setAttribute('aria-label',T('Сидит впереди','Алда отырады'));
  box.append(el('div','seat-rule',el('b','',T('Сидят впереди (зрение, слух)','Алда отырады (көру, есту)')),f),pair('apart',T('Не рядом','Қатар отырмайды')),pair('near',T('За одной партой','Бір партада')));
  return box;
}
function room(){
  const box=el('section','kit-card'),bad=broken(state.plan,state),grid=el('div','seat-grid');grid.style.setProperty('--n',state.cols);
  const wrong=new Set(bad.flatMap(b=>[b.a,b.b]));
  for(let d=0;d<state.cols*state.rows;d++){
    const desk=el('div','seat-desk');
    for(const i of [d*2,d*2+1]){
      const n=state.plan[i],b=el('button','',n||'·');b.type='button';b.dataset.an='none';b.setAttribute('aria-label',(n||T('Пусто','Бос'))+', '+T('ряд ','қатар ')+(d%state.cols+1)+', '+T('парта ','парта ')+(Math.floor(d/state.cols)+1));b.toggleAttribute('data-bad',wrong.has(n)&&!!n);b.toggleAttribute('data-empty',!n);
      b.onclick=()=>{
        if(picked<0){picked=i;b.dataset.on='';b.setAttribute('aria-pressed','true');return;}
        [state.plan[picked],state.plan[i]]=[state.plan[i],state.plan[picked]];picked=-1;keep();const next=room();box.replaceWith(next);next.querySelectorAll('.seat-desk button')[i].focus({preventScroll:true});
      };
      desk.append(b);
    }
    grid.append(desk);
  }
  const what={front:b=>b.a+T(': не впереди',': алда емес'),apart:b=>b.a+' + '+b.b+T(': рядом',': қатар'),near:b=>b.a+' + '+b.b+T(': не вместе',': бірге емес')};
  box.append(el('div','kit-row',btn(T('Рассадить','Отырғызу'),'random',()=>{state.plan=arrange(names(),state,seats());keep();box.replaceWith(room());},'main big'),btn(T('Печать','Басып шығару'),'print',print)),
    bad.length?el('p','kit-bad',bad.slice(0,4).map(b=>what[b.kind](b)).join('; ')):el('p','kit-note',T('Все правила соблюдены. Чтобы поменять двоих местами, нажмите на одного, потом на другого.','Барлық ереже сақталды. Екеуін ауыстыру үшін алдымен бірін, сосын екіншісін басыңыз.')),
    el('div','kit-scroll',el('div','seat-room',el('div','seat-board',T('Доска','Тақта')),grid)));
  return box;
}
function print(){
  printSheet(`<h1>${T('Доска','Тақта')}</h1><main>${Array.from({length:state.cols*state.rows},(_,d)=>`<div><span>${esc(state.plan[d*2]||'')}</span><span>${esc(state.plan[d*2+1]||'')}</span></div>`).join('')}</main>`,`@page{size:A4 landscape;margin:12mm}h1{text-align:center;border:2px solid #000;margin:0 60mm 8mm;font-size:14pt;padding:2mm}main{display:grid;grid-template-columns:repeat(${state.cols},1fr);gap:7mm 12mm}div{display:grid;grid-template-columns:1fr 1fr;border:1.5px solid #000;min-height:15mm;break-inside:avoid}span{display:grid;place-items:center;text-align:center;padding:1mm;font-size:11pt;overflow-wrap:anywhere}span+span{border-left:1px solid #888}`);
}
draw();
