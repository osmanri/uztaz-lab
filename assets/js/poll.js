// A quick poll without pupils' phones: paper cards and one camera. Only card numbers are kept, never names or pictures.
import {T,el,icon,btn,field,input,choice,load,save,copy,printSheet} from './kit.js?v=1';
import {cardSvg,letters} from './marker.js?v=1';
const KEY='ul_poll',host=document.getElementById('app');
let state=load(KEY,null);
if(!state||!Array.isArray(state.qs)||!state.qs.length) state={n:25,at:0,qs:[blank()]};
let camera=null;
function blank(){return {text:'',key:'',got:{}};}
const keep=()=>save(KEY,state);
const now=()=>state.qs[state.at];

function draw(){
  stop();
  host.replaceChildren(cards(),question(),table());
}
function cards(){
  const n=input(state.n,{type:'number',min:2,max:40,inputMode:'numeric'});
  n.onchange=()=>{state.n=Math.min(40,Math.max(2,Math.round(+n.value)||25));n.value=state.n;keep();draw();};
  const box=el('details','kit-card');
  box.open=!load('ul_pollCards',false);
  const print=big=>{
    save('ul_pollCards',true);
    const one=Array.from({length:state.n},(_,i)=>`<div class="c">${cardSvg(i+1)}</div>`).join('');
    printSheet(one,big?'@page{size:A4;margin:8mm}.c{height:276mm;display:grid;place-items:center;break-after:page}.c svg{width:190mm}'
      :'@page{size:A4;margin:6mm}.c{height:142mm;display:grid;place-items:center;break-inside:avoid;border-bottom:1px dashed #999}.c svg{height:138mm}');
  };
  box.append(el('summary','',icon('print'),el('b','',T('Карточки для класса','Сыныпқа арналған карточкалар')),el('small','',T('Печатаются один раз','Бір рет басылады'))),
    field(T('Сколько учеников','Оқушы саны'),n,T('До 40. Номер карточки = номер в журнале.','40-қа дейін. Карточка нөмірі = журналдағы нөмір.')),
    el('div','kit-row',btn(T('Печать: 2 на листе','Басып шығару: бетке 2'),'print',()=>print(false),'main'),btn(T('Крупные, 1 на листе','Үлкен, бетке 1'),'print',()=>print(true))),
    el('p','kit-note',T('Ученик поднимает карточку так, чтобы его ответ (A, B, C или D) был сверху. Рисунок у всех разный, поэтому подсмотреть ответ трудно. Если дальние парты не читаются, подойдите ближе или напечатайте крупные.','Оқушы жауабы (A, B, C немесе D) жоғарыда тұратындай етіп карточканы көтереді. Сурет әркімде әртүрлі, сондықтан көшіру қиын. Артқы парталар оқылмаса, жақындаңыз немесе үлкенін басып шығарыңыз.')));
  return box;
}
function question(){
  const q=now(),card=el('section','kit-card'),stage=el('div','poll-stage');
  const text=input(q.text,{maxLength:200,placeholder:T('Например: 7 × 8 = ?  A) 54  B) 56  C) 58','Мысалы: 7 × 8 = ?  A) 54  B) 56  C) 58')});
  text.oninput=()=>{q.text=text.value;keep();};
  const key=choice([['',T('Не указан','Көрсетілмеген')],...[...letters].map(l=>[l,l])],q.key,v=>{q.key=v;keep();result(stage);refresh();});
  const nav=el('div','kit-row kit-between',
    el('h2','',T('Вопрос ','Сұрақ ')+(state.at+1)+(state.qs.length>1?' / '+state.qs.length:'')),
    el('div','kit-row',
      state.at>0&&btn(T('Назад','Артқа'),'arrow-left',()=>{state.at--;keep();draw();}),
      btn(state.at===state.qs.length-1?T('Новый вопрос','Жаңа сұрақ'):T('Дальше','Келесі'),'arrow-right',()=>{if(state.at===state.qs.length-1) state.qs.push(blank());state.at++;keep();draw();})));
  card.append(nav,el('div','kit-grid poll-q',field(T('Вопрос (можно задать устно)','Сұрақ (ауызша қоюға болады)'),text),field(T('Верный ответ','Дұрыс жауап'),key)),stage);
  result(stage);
  return card;
}
function count(q){const c={A:0,B:0,C:0,D:0};for(const [id,a] of Object.entries(q.got)) if(+id<=state.n) c[a]++;return c;}
function missing(q){return Array.from({length:state.n},(_,i)=>i+1).filter(i=>!q.got[i]);}
function result(stage){
  const q=now(),c=count(q),n=Object.values(c).reduce((a,b)=>a+b,0);
  stage.replaceChildren(btn(n?T('Проверить ещё раз','Қайта тексеру'):T('Открыть камеру','Камераны ашу'),'camera',()=>scan(stage),'main big'));
  if(!n){
    stage.append(el('p','kit-note',T('Телефон: наведите камеру на класс и медленно проведите слева направо. Ноутбук: поверните его экраном к себе, камерой к классу.','Телефон: камераны сыныпқа бағыттап, солдан оңға қарай баяу жылжытыңыз. Ноутбук: камерасын сыныпқа қаратыңыз.')));
    return;
  }
  const bars=el('div','poll-bars');
  for(const l of letters){
    const p=Math.round(c[l]*100/n),fill=el('i');fill.style.width=p+'%';
    const row=el('div','poll-bar',el('b','',l),el('div','',fill),el('span','',c[l]+' · '+p+'%'));
    if(q.key===l){row.dataset.right='';row.querySelector('b').append(icon('check'));}
    bars.append(row);
  }
  const gone=missing(q);
  stage.append(bars,el('p','kit-lead',advice(q,c,n)),gone.length?el('p','kit-note',T('Нет ответа: № ','Жауап жоқ: № ')+gone.join(', ')):null||'');
}
function advice(q,c,n){
  if(!q.key) return T('Ответили: ','Жауап бергендер: ')+n+T(' из ',' / ')+state.n;
  const p=Math.round(c[q.key]*100/n),wrong=[...letters].filter(l=>l!==q.key).sort((a,b)=>c[b]-c[a])[0];
  if(p>=80) return T(`Верно ${p}%. Класс понял, можно идти дальше.`,`Дұрыс ${p}%. Сынып түсінді, әрі қарай жүруге болады.`);
  if(p>=40) return T(`Верно ${p}%. Дайте 2 минуты обсудить в парах и спросите ещё раз.`,`Дұрыс ${p}%. Жұппен талқылауға 2 минут беріп, қайта сұраңыз.`);
  return T(`Верно ${p}%. Объясните ещё раз: чаще всего выбирали ${wrong}.`,`Дұрыс ${p}%. Қайта түсіндіріңіз: көбі ${wrong} жауабын таңдады.`);
}
function stop(){camera?.();camera=null;}
async function scan(stage){
  const q=now(),video=el('video'),lines=el('canvas'),live=el('p','kit-lead'),rest=el('p','kit-note');
  video.muted=true;video.playsInline=true;live.setAttribute('role','status');
  let on=true,media,worker,awake;
  const seen=new Map(),fresh={};
  camera=()=>{on=false;media?.getTracks().forEach(t=>t.stop());worker?.terminate();awake?.release().catch(()=>{});};
  const finish=()=>{if(Object.keys(fresh).length){q.got={...fresh};keep();}stop();result(stage);refresh();};
  stage.replaceChildren(el('div','poll-view',video,lines),live,rest,el('div','kit-row',btn(T('Показать результат','Нәтижені көрсету'),'check',finish,'main big')));
  live.textContent=T('Включаем камеру…','Камера қосылуда…');
  try{
    media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false});
    if(!on) return media.getTracks().forEach(t=>t.stop());
    video.srcObject=media;await video.play();
  }catch{
    if(!on) return;
    stop();result(stage);
    stage.prepend(el('p','kit-bad',T('Камера недоступна. Разрешите её в браузере и попробуйте ещё раз.','Камера қолжетімсіз. Браузерде рұқсат беріп, қайталаңыз.')));
    return;
  }
  awake=await navigator.wakeLock?.request('screen').catch(()=>null);
  const canvas=el('canvas'),g=canvas.getContext('2d',{willReadFrequently:true});
  worker=new Worker('/assets/js/marker-worker.js?v=1',{type:'module'});
  const show=()=>{
    const n=Object.keys(fresh).length,left=Array.from({length:state.n},(_,i)=>i+1).filter(i=>!fresh[i]);
    live.textContent=T('Ответили ','Жауап берді: ')+n+T(' из ',' / ')+state.n;
    rest.textContent=n&&left.length&&left.length<=15?T('Ещё не видно: № ','Әлі көрінбейді: № ')+left.join(', '):'';
  };
  const next=()=>{
    if(!on) return;
    if(!video.videoWidth) return setTimeout(next,100);
    const k=Math.min(1,1920/Math.max(video.videoWidth,video.videoHeight));
    canvas.width=video.videoWidth*k;canvas.height=video.videoHeight*k;
    g.drawImage(video,0,0,canvas.width,canvas.height);
    const image=g.getImageData(0,0,canvas.width,canvas.height);
    worker.postMessage({image,max:state.n},[image.data.buffer]);
  };
  worker.onmessage=({data})=>{
    if(!on) return;
    lines.width=canvas.width;lines.height=canvas.height;
    const p=lines.getContext('2d');p.lineWidth=Math.max(3,canvas.width/300);
    for(const m of data){
      // Two equal readings in a row, so a card that is still being turned does not count
      const old=seen.get(m.id);seen.set(m.id,m.answer);
      const sure=old===m.answer;if(sure) fresh[m.id]=m.answer;
      p.strokeStyle=sure?'#22c55e':'#facc15';p.beginPath();m.corners.forEach((c,i)=>i?p.lineTo(c.x,c.y):p.moveTo(c.x,c.y));p.closePath();p.stroke();
    }
    show();
    if(Object.keys(fresh).length===state.n) return finish();
    setTimeout(next,60);
  };
  worker.onerror=()=>{if(on){stop();result(stage);}};
  show();next();
}
let totals;
function refresh(){if(totals){const t=table();totals.replaceWith(t);totals=t;}}
function table(){
  const done=state.qs.map((q,i)=>({...q,i})).filter(q=>Object.keys(q.got).length);
  const card=el('section','kit-card');totals=card;card.hidden=!done.length;
  if(!done.length) return card;
  const keyed=done.filter(q=>q.key),rows=Array.from({length:state.n},(_,i)=>i+1).map(id=>({id,a:done.map(q=>q.got[id]||''),ok:keyed.filter(q=>q.got[id]===q.key).length,n:keyed.filter(q=>q.got[id]).length}));
  const t=el('table','kit-table'),head=el('tr','',el('th','','№'));
  for(const q of done) head.append(el('th','',String(q.i+1)));
  if(keyed.length) head.append(el('th','',T('Верно','Дұрыс')));
  t.append(el('thead','',head));const body=el('tbody');t.append(body);
  for(const r of rows){
    const tr=el('tr','',el('td','',String(r.id)));
    r.a.forEach((a,i)=>{const td=el('td','',a||'·'),k=done[i].key;if(a&&k) td.dataset.kind=a===k?'ok':'bad';tr.append(td);});
    if(keyed.length) tr.append(el('td','',r.ok+'/'+keyed.length));
    body.append(tr);
  }
  const weak=keyed.length>1?rows.filter(r=>r.n&&r.ok<keyed.length/2).map(r=>r.id):[];
  const out=btn(T('Скопировать для Excel','Excel үшін көшіру'),'copy',()=>copy(['№',...done.map(q=>q.i+1),T('Верно','Дұрыс')].join('\t')+'\n'+rows.map(r=>[r.id,...r.a,keyed.length?r.ok:''].join('\t')).join('\n'),out));
  card.append(el('h2','',T('Итог опроса','Сауалнама қорытындысы')),weak.length?el('p','kit-lead',T('Подойдите к ученикам: № ','Мына оқушыларға көмектесіңіз: № ')+weak.join(', ')):'',el('div','kit-scroll',t),
    el('div','kit-row',out,btn(T('Начать заново','Қайта бастау'),'redo',()=>{if(confirm(T('Удалить ответы и начать новый опрос?','Жауаптарды өшіріп, жаңа сауалнама бастау керек пе?'))){state={n:state.n,at:0,qs:[blank()]};keep();draw();}})));
  return card;
}
window.addEventListener('pagehide',stop);
draw();
