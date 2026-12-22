import {T,KK,el,btn,field,input,choice,load,save} from './kit.js?v=1';
import {area,stage,today} from './more.js?v=1';
import {fresh,answer,due,STEPS} from './recall-model.js?v=1';
import {pairs} from './chain-model.js?v=1';
const KEY='ul_recall',host=document.getElementById('app');
const state={cards:[],group:'',...load(KEY,{})};
const keep=()=>save(KEY,state),say=d=>new Date(d+'T12:00:00').toLocaleDateString(KK?'kk-KZ':'ru-RU',{day:'numeric',month:'long'});
function draw(){
  const groups=[...new Set(state.cards.map(c=>c.group))].sort((a,b)=>a.localeCompare(b,'kk',{numeric:true}));
  if(state.group&&!groups.includes(state.group)) state.group='';
  const ready=due(state.cards,state.group,today()),mine=state.cards.filter(c=>!state.group||c.group===state.group),next=mine.filter(c=>c.due&&c.due>today()).map(c=>c.due).sort()[0];
  const now=el('section','kit-card',el('h2','',ready.length?T('Сегодня спросить: ','Бүгін сұрау керек: ')+ready.length:mine.length?T('На сегодня вопросов нет','Бүгінге сұрақ жоқ'):T('Добавьте первые вопросы','Алғашқы сұрақтарды қосыңыз')));
  if(groups.length>1) now.append(field(T('Класс','Сынып'),choice([['',T('Все','Барлығы')],...groups.map(g=>[g,g||T('Без класса','Сыныпсыз')])],state.group,v=>{state.group=v;keep();draw();})));
  if(ready.length) now.append(btn(T('Начать повторение','Қайталауды бастау'),'play',()=>show(ready),'main big'));
  else if(next) now.append(el('p','kit-note',T('Следующие вернутся ','Келесілері қайтады: ')+say(next)));
  const g=input(state.group||groups[0]||'',{maxLength:30,placeholder:T('7А, биология','7А, биология')}),t=area('',{rows:5,maxLength:4000,placeholder:T('Что такое фотосинтез? = Образование сахара на свету\nГде он идёт? = В хлоропластах','Фотосинтез деген не? = Жарықта қант түзілуі\nОл қайда жүреді? = Хлоропластта')}),bad=el('p','kit-bad');bad.hidden=true;
  const add=el('section','kit-card',el('h2','',T('Вопросы нового урока','Жаңа сабақтың сұрақтары')),field(T('Класс и предмет','Сынып пен пән'),g),field(T('Вопрос = ответ, каждый с новой строки','Сұрақ = жауап, әрқайсысы жаңа жолдан'),t,T('2–3 главных вопроса после урока. Сайт сам напомнит о них через ','Сабақтан кейін 2–3 басты сұрақ. Сайт өзі еске салады: ')+STEPS.join(', ')+T(' дней.',' күннен кейін.')),bad,
    btn(T('Добавить','Қосу'),'plus',()=>{
      const {rows,bad:wrong}=pairs(t.value);
      if(!rows.length||wrong.length){bad.hidden=false;bad.textContent=rows.length||wrong.length?T('Нет ответа в строке ','Жауабы жоқ жол: ')+wrong.join(', '):T('Напишите вопрос и ответ через знак =','Сұрақ пен жауапты = белгісі арқылы жазыңыз');return;}
      state.cards.push(...rows.map(r=>fresh(r.q,r.a,g.value.trim(),today())));state.cards=state.cards.slice(-1500);
      if(!keep()){bad.hidden=false;bad.textContent=T('Память браузера заполнена, вопросы не сохранены.','Браузер жады толған, сұрақтар сақталмады.');return;}
      draw();host.querySelector('[data-said]').textContent=T('Добавлено: ','Қосылды: ')+rows.length;
    },'main'),Object.assign(el('p','kit-note'),{role:'status'}));
  add.lastChild.dataset.said='';
  const parts=[now,add];
  if(mine.length){
    const list=el('table','kit-table',el('tbody','',...mine.slice(-200).reverse().map(c=>el('tr','',el('td','',c.q),el('td','',c.a),el('td','',c.due?say(c.due):T('выучено','меңгерілді')),el('td','',Object.assign(btn('','trash-alt',()=>{state.cards.splice(state.cards.indexOf(c),1);keep();draw();}),{ariaLabel:T('Удалить: ','Өшіру: ')+c.q}))))));
    parts.push(el('details','kit-card',el('summary','',el('b','',T('Все вопросы','Барлық сұрақ')),el('small','',String(mine.length))),el('div','kit-scroll',list)));
  }
  host.replaceChildren(...parts);
}
function show(list){
  let i=0;
  stage(T('Повторение','Қайталау'),(body,foot,close)=>{
    const mark=knew=>{const c=list[i],k=state.cards.indexOf(c);if(k>=0) state.cards[k]=answer(c,knew,today());keep();if(++i<list.length) one();else{body.replaceChildren(el('p','big-q',T('Готово!','Дайын!')));acts.replaceChildren();setTimeout(close,1200);}};
    const acts=el('div','kit-row');foot.append(acts);
    function one(){
      const a=el('p','big-a',list[i].a);a.hidden=true;
      body.replaceChildren(el('small','big-n',(i+1)+' / '+list.length),el('p','big-q',list[i].q),a);
      acts.replaceChildren(btn(T('Показать ответ','Жауабын көрсету'),'eye',()=>{a.hidden=false;acts.replaceChildren(btn(T('Помнят','Есте бар'),'check',()=>mark(true),'main'),btn(T('Забыли','Ұмытқан'),'redo',()=>mark(false)));acts.firstChild.focus();},'main'));
      acts.firstChild.focus();
    }
    one();return draw;
  });
}
draw();
