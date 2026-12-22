// Personal messages for parents. Nothing is sent by the site: the teacher copies a text, opens WhatsApp or prints slips.
import {T,KK,el,icon,btn,field,input,choice,load,save,copy,whatsapp,printSheet,esc,sheet} from './kit.js?v=1';
import {message} from './parents-model.js?v=1';
const KEY='ul_parents',host=document.getElementById('app');
const base={lang:KK?'kk':'ru',subject:'',work:'',teacher:'',tasks:[{goal:'',max:5},{goal:'',max:5},{goal:'',max:5}],rows:[],quarter:null};
let state={...base,...load(KEY,{})};
const keep=()=>save(KEY,state);
try{
  const raw=window.ULPrivate.session.getItem('ul_toParents');
  if(raw){
    const d=JSON.parse(raw);
    if(d.from==='quarter'&&Array.isArray(d.rows)) state={...state,quarter:{kind:d.kind,rows:d.rows},work:T('Четверть','Тоқсан')};
    if(d.from==='analysis'&&Array.isArray(d.rows)&&Array.isArray(d.tasks)) state={...state,quarter:null,subject:d.subject||state.subject,work:d.work||'',tasks:d.tasks,rows:d.rows};
    window.ULPrivate.session.removeItem('ul_toParents');keep();
  }
}catch{/* an unreadable hand-over is not used */}
let out;
function draw(){
  const text=(k,ph,max=80)=>{const i=input(state[k],{maxLength:max,placeholder:ph});i.oninput=()=>{state[k]=i.value;keep();list();};return i;};
  const top=el('section','kit-card',el('div','kit-grid',
    field(T('Язык сообщений','Хабарлама тілі'),choice([['ru','Русский'],['kk','Қазақша'],['both','Қазақша + русский']],state.lang,v=>{state.lang=v;keep();draw();})),
    field(T('Предмет','Пән'),text('subject',T('Математика','Математика'))),
    field(T('Работа','Жұмыс'),text('work',T('СОР 2 «Дроби»','БЖБ 2 «Бөлшектер»'))),
    field(T('Учитель','Мұғалім'),text('teacher',T('Айгуль Сериковна','Айгүл Серікқызы')))));
  const parts=[top];
  if(state.quarter){
    parts.push(el('section','kit-card',el('p','kit-note',T('Взяты итоги четверти: ','Тоқсан қорытындысы алынды: ')+state.quarter.rows.length+T(' уч.',' оқушы')),btn(T('Другая работа (СОР, СОЧ)','Басқа жұмыс (БЖБ, ТЖБ)'),'table',()=>{state.quarter=null;state.work='';keep();draw();})));
  }else{
    const goals=el('div','kit-goals');
    if(state.lang==='both') goals.append(el('p','kit-note',T('Впишите навык на двух языках через « / »: складывать дроби / бөлшектерді қосу','Дағдыны екі тілде « / » арқылы жазыңыз: складывать дроби / бөлшектерді қосу')));
    state.tasks.forEach((t,i)=>{
      const g=input(t.goal,{maxLength:140,placeholder:i?'':T('складывать дроби с разными знаменателями','бөлімдері әртүрлі бөлшектерді қосу')}),m=input(t.max,{type:'number',min:1,max:50,inputMode:'numeric'});
      g.oninput=()=>{t.goal=g.value;keep();list();};
      m.onchange=()=>{t.max=Math.min(50,Math.max(1,Math.round(+m.value)||1));m.value=t.max;keep();draw();};
      goals.append(el('div','kit-goal',el('b','',String(i+1)),field(T('Что проверяет задание','Тапсырма нені тексереді'),g),field(T('Баллы','Балл'),m)));
    });
    const more=el('div','kit-row',state.tasks.length<10&&btn(T('Ещё задание','Тағы тапсырма'),'plus',()=>{state.tasks.push({goal:'',max:5});keep();draw();}),state.tasks.length>1&&btn(T('Убрать последнее','Соңғысын алып тастау'),'minus',()=>{const n=state.tasks.length;if(state.rows.some(r=>r?.[n]?.trim())&&!confirm(T('В этом задании есть баллы. Удалить?','Бұл тапсырмада балдар бар. Өшіру керек пе?'))) return;state.tasks.pop();state.rows.forEach(r=>r?.splice(n));keep();draw();}));
    const grid=sheet({cols:[{label:T('Имя ученика','Оқушының аты'),text:true,cls:'kit-name'},...state.tasks.map((t,i)=>({label:'№ '+(i+1),head:'№ '+(i+1)+' /'+t.max}))],rows:state.rows,onChange:()=>{keep();list();},minRows:4});
    parts.push(el('section','kit-card',el('h2','',T('Задания','Тапсырмалар')),goals,more),el('section','kit-card',el('h2','',T('Баллы','Балдар')),el('p','kit-note',T('Можно вставить таблицу из Excel: имя и баллы по заданиям.','Excel кестесін көшіруге болады: аты және тапсырма балдары.')),grid.box,el('div','kit-row',btn(T('Пример','Үлгі'),'magic',sample),btn(T('Очистить','Тазалау'),'trash-alt',()=>{if(confirm(T('Удалить таблицу?','Кестені өшіру керек пе?'))){state={...base,lang:state.lang,teacher:state.teacher,tasks:base.tasks.map(t=>({...t})),rows:[]};keep();draw();}}))));
  }
  out=el('section','kit-card');parts.push(out);
  host.replaceChildren(...parts);list();
}
function texts(){
  const pupils=state.quarter?state.quarter.rows.map(r=>({...r})):state.rows.filter(r=>r?.[0]?.trim()).map(r=>({name:r[0].trim(),values:state.tasks.map((_,i)=>String(r[i+1]??'').trim())}));
  return pupils.map(p=>({name:p.name,...message(p,state)}));
}
function list(){
  const all=texts(),good=all.filter(x=>x.text);
  out.hidden=!all.length;out.replaceChildren();
  if(!all.length) return;
  out.append(el('div','kit-row kit-between',el('h2','',T('Сообщения','Хабарламалар')+' · '+good.length),good.length?btn(T('Распечатать полоски','Қағаз жолақтарын басып шығару'),'print',()=>printSheet(good.map(x=>`<div class="s">${esc(x.text).replace(/\n/g,'<br>')}</div>`).join(''),'@page{size:A4;margin:10mm}.s{break-inside:avoid;padding:5mm 0;border-bottom:1px dashed #777;font-size:11pt}')):''));
  for(const x of all){
    const b=x.text&&btn(T('Скопировать','Көшіру'),'copy',()=>copy(x.text,b));
    out.append(el('article','kit-msg',el('h3','',x.name),x.text?el('p','',x.text):el('p','kit-bad',T('Проверьте баллы этого ученика.','Осы оқушының балдарын тексеріңіз.')),x.text?el('div','kit-row',whatsapp(x.text),b):''));
  }
  out.append(el('p','kit-note',T('Сайт ничего не отправляет сам. Прочитайте текст и отправьте родителям лично, не в общий чат.','Сайт өздігінен ештеңе жібермейді. Мәтінді оқып, ата-анаға жеке жіберіңіз, ортақ чатқа емес.')));
}
function sample(){
  if(state.rows.some(r=>r?.some(Boolean))&&!confirm(T('Заменить таблицу примером?','Кестені үлгімен ауыстыру керек пе?'))) return;
  Object.assign(state,{subject:'Математика',work:T('СОР «Дроби»','БЖБ «Бөлшектер»'),tasks:[{goal:T('складывать дроби','бөлшектерді қосу'),max:4},{goal:T('сокращать дроби','бөлшектерді қысқарту'),max:3},{goal:T('решать задачи с дробями','бөлшекке есеп шығару'),max:5}],rows:[[T('Ученик 1','1-оқушы'),'4','3','5'],[T('Ученик 2','2-оқушы'),'4','2','1'],[T('Ученик 3','3-оқушы'),'1','1','2']]});
  keep();draw();
}
draw();
