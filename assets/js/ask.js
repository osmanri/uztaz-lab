import {T,el,icon,btn,load,save,copy} from './kit.js?v=1';
import {names,namesField,stage,today} from './more.js?v=1';
import {next,mark,count} from './ask-model.js?v=1';
const KEY='ul_ask',host=document.getElementById('app');
let state={log:{},away:[],day:'',...load(KEY,{})};
if(state.day!==today()) state={...state,away:[],day:today()};
const keep=()=>save(KEY,state);
function draw(){
  const all=names(),list=el('details','kit-card',el('summary','',icon('users'),el('b','',T('Список класса','Сынып тізімі')),el('small','',all.length?String(all.length):'')),namesField(()=>rest()));list.open=!all.length;
  const box=el('div','kit-app');host.replaceChildren(box,list);
  function rest(){
    const all=names();box.replaceChildren();if(!all.length) return;
    const here=el('div','read-who');
    for(const n of all){const b=btn(n,'',()=>{state.away=state.away.includes(n)?state.away.filter(x=>x!==n):[...state.away,n];keep();b.setAttribute('aria-pressed',String(state.away.includes(n)));},'read-name ask-away');b.setAttribute('aria-pressed',String(state.away.includes(n)));here.append(b);}
    const rows=all.map(n=>({n,r:state.log[n]})).sort((a,b)=>count(a.r)-count(b.r));
    const t=el('table','kit-table',el('thead','',el('tr','',...[T('Ученик','Оқушы'),T('Спрошен','Сұралды'),T('Ответил','Жауап берді'),T('Частично','Жартылай'),T('Не готов','Дайын емес')].map(x=>el('th','',x)))),el('tbody','',...rows.map(({n,r})=>{const c=el('td','',String(count(r)));if(!count(r)) c.dataset.kind='bad';return el('tr','',el('td','kit-name',n),c,el('td','',String(r?.yes||0)),el('td','',String(r?.part||0)),el('td','',String(r?.no||0)));})));
    const c=btn(T('Скопировать для Excel','Excel үшін көшіру'),'copy',()=>copy([[T('Ученик','Оқушы'),T('Ответил','Жауап берді'),T('Частично','Жартылай'),T('Не готов','Дайын емес')],...rows.map(({n,r})=>[n,r?.yes||0,r?.part||0,r?.no||0])].map(x=>x.join('\t')).join('\n'),c));
    box.append(el('section','kit-card',btn(T('Кого спросить?','Кімнен сұраймыз?'),'hand-pointer',live,'main big'),el('p','kit-note',T('Сайт выбирает среди тех, кого спрашивали реже. На экране видно только имя, отметки видите вы.','Сайт сирек сұралғандардың ішінен таңдайды. Экранда тек аты көрінеді, белгілерді өзіңіз көресіз.'))),
      el('section','kit-card',el('h2','',T('Кого сегодня нет?','Бүгін кім жоқ?')),here),
      el('section','kit-card',el('h2','',T('Кого давно не спрашивали','Көптен сұралмағандар')),el('div','kit-scroll',t),el('div','kit-row',c,btn(T('Новая четверть','Жаңа тоқсан'),'redo',()=>{if(confirm(T('Обнулить счёт опросов?','Сұрау есебін нөлдеу керек пе?'))){state.log={};keep();rest();}}))));
  }
  rest();
}
function live(){
  stage(T('Кого спросить','Кімнен сұраймыз'),(body,foot)=>{
    let who='',spin=0;const name=el('p','big-name','…'),acts=el('div','kit-row');name.setAttribute('aria-live','polite');body.append(name);foot.append(acts);
    const pick=()=>{
      const all=names(),n=next(all,state.log,{away:state.away,last:who});acts.replaceChildren();
      if(!n){name.textContent=T('Все отсутствуют','Ешкім жоқ');return;}
      who=n;const pool=all.filter(x=>!state.away.includes(x)),calm=matchMedia('(prefers-reduced-motion:reduce)').matches;let k=calm?0:9;
      clearInterval(spin);spin=setInterval(()=>{if(k-->0){name.textContent=pool[k%pool.length];return;}
        clearInterval(spin);name.textContent=who;name.classList.remove('is-in');void name.offsetWidth;name.classList.add('is-in');
        const done=kind=>()=>{state.log=mark(state.log,who,kind);keep();pick();};
        acts.replaceChildren(btn(T('Ответил','Жауап берді'),'check',done('yes'),'main'),btn(T('Частично','Жартылай'),'minus',done('part')),btn(T('Не готов','Дайын емес'),'clock',done('no')),btn(T('Другой','Басқа'),'random',pick),btn(T('Нет в классе','Сыныпта жоқ'),'user-times',()=>{state.away.push(who);keep();pick();}));},70);
    };
    pick();return ()=>{clearInterval(spin);draw();};
  });
}
draw();
