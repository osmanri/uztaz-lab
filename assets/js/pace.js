import {T,KK,el,btn,field,input,choice,load,save} from './kit.js?v=1';
import {stage} from './more.js?v=1';
import {total,left} from './pace-model.js?v=1';
const KEY='ul_pace',host=document.getElementById('app');
const base=()=>[[T('Начало и повторение','Басталуы және қайталау'),5],[T('Новая тема','Жаңа тақырып'),12],[T('Работа в парах','Жұптық жұмыс'),10],[T('Самостоятельно','Өзіндік жұмыс'),12],[T('Итог и задание на дом','Қорытынды және үй тапсырмасы'),6]].map(([name,min])=>({name,min}));
const state={stages:base(),live:null,...load(KEY,{})};const keep=()=>save(KEY,state);
const hm=t=>new Date(t).toLocaleTimeString(KK?'kk-KZ':'ru-RU',{hour:'2-digit',minute:'2-digit'}),ms=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
function draw(){
  const box=el('div','pace-list'),sum=el('p','kit-lead');
  const count=()=>{sum.textContent=T('Всего: ','Барлығы: ')+total(state.stages)+T(' мин',' мин');};
  state.stages.forEach((s,i)=>{
    const n=input(s.name,{maxLength:80}),m=input(s.min,{type:'number',min:1,max:90,inputMode:'numeric'});n.setAttribute('aria-label',T('Этап ','Кезең ')+(i+1));m.setAttribute('aria-label',T('Минут на этап ','Кезең минуты ')+(i+1));
    n.oninput=()=>{s.name=n.value;keep();};m.onchange=()=>{s.min=Math.min(90,Math.max(1,Math.round(+m.value)||1));m.value=s.min;keep();count();};
    const del=btn('','trash-alt',()=>{state.stages.splice(i,1);keep();draw();});del.setAttribute('aria-label',T('Удалить этап ','Кезеңді өшіру ')+(i+1));del.disabled=state.stages.length<2;
    box.append(el('div','pace-row',n,m,del));
  });count();
  const on=state.live&&state.live.end>Date.now();
  host.replaceChildren(...[on&&el('section','kit-card kit-ask',el('p','',T('Урок идёт до ','Сабақ аяқталады: ')+hm(state.live.end)),btn(T('Вернуться на экран','Экранға оралу'),'play',live,'main')),
    el('section','kit-card',el('h2','',T('Этапы урока','Сабақ кезеңдері')),box,el('div','kit-row',state.stages.length<10&&btn(T('Добавить этап','Кезең қосу'),'plus',()=>{state.stages.push({name:'',min:5});keep();draw();}),btn(T('Обычный урок 45 минут','Қалыпты сабақ 45 минут'),'redo',()=>{if(confirm(T('Вернуть обычный план?','Қалыпты жоспарды қайтару керек пе?'))){state.stages=base();keep();draw();}})),sum),
    el('section','kit-card',btn(T('Начать урок','Сабақты бастау'),'play',()=>{state.live={end:Date.now()+total(state.stages)*6e4,i:0,to:0};state.live.to=Date.now()+state.stages[0].min*6e4;keep();live();},'main big'),el('p','kit-note',T('Задержались на этапе? Сайт сам сократит остальные, и урок закончится по звонку.','Кезеңде кешіктіңіз бе? Сайт қалғандарын өзі қысқартады, сабақ қоңыраумен аяқталады.')))].filter(Boolean));
}
function live(){
  stage(T('Урок по минутам','Минуттап сабақ'),(body,foot,close)=>{
    const l=state.live,acts=el('div','kit-row'),name=el('h2','big-q'),clock=el('b','pace-clock'),note=el('p','pace-note'),bar=el('div','pace-bar'),after=el('p','pace-after');let shown='';
    note.setAttribute('role','status');body.append(name,clock,bar,note,after);foot.append(acts);
    const go=i=>{l.i=i;const rest=left(state.stages,i,Math.max(0,(l.end-Date.now())/1000));l.to=Date.now()+rest[0].sec*1000;keep();shown='';tick();};
    function tick(){
      const now=Date.now(),s=state.stages[l.i],sec=Math.ceil((l.to-now)/1000),rest=left(state.stages,l.i+1,Math.max(0,(l.end-Math.max(now,l.to))/1000));
      clock.textContent=sec>=0?ms(sec):'+'+ms(-sec);clock.toggleAttribute('data-late',sec<0);bar.style.setProperty('--w',Math.max(0,Math.min(100,sec*100/(s.min*60)))+'%');
      const cut=rest.some((r,k)=>r.sec<state.stages[l.i+1+k].min*60-45),say=now>=l.end?T('Время урока вышло','Сабақ уақыты бітті'):sec<0&&rest.length?T('Пора переходить дальше','Келесіге өту уақыты'):cut?T('Следующие этапы стали короче','Келесі кезеңдер қысқарды'):'';
      if(note.textContent!==say) note.textContent=say;
      after.textContent=(rest.length?T('Дальше: ','Одан кейін: ')+rest.map(r=>r.name+' '+Math.max(1,Math.round(r.sec/60))+T(' мин',' мин')).join(' · ')+'. ':'')+T('Конец в ','Аяқталуы ')+hm(l.end);
      if(shown!==String(l.i)){shown=String(l.i);name.textContent=s.name||T('Этап ','Кезең ')+(l.i+1);acts.replaceChildren(...[l.i&&btn(T('Назад','Артқа'),'arrow-left',()=>go(l.i-1)),btn('+1 '+T('минута','минут'),'',()=>{l.to=Math.min(l.end,Math.max(l.to,Date.now())+6e4);keep();tick();}),l.i<state.stages.length-1?btn(T('Дальше','Келесі'),'arrow-right',()=>go(l.i+1),'main'):btn(T('Закончить урок','Сабақты аяқтау'),'check',()=>{state.live=null;keep();close();},'main')].filter(Boolean));}
    }
    tick();const t=setInterval(tick,500);return ()=>{clearInterval(t);draw();};
  },'pace-stage');
}
draw();
