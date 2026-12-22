// The screen of a combined-grade lesson: who is with the teacher now, who works alone, and when they change.
import {T,el,icon,btn,field,input,choice,load,save,printSheet,esc} from './kit.js?v=1';
import {plan,total,role,at} from './duo-model.js?v=1';
const KEY='ul_duo',LIVE='ul_duoLive',host=document.getElementById('app');
const task=()=>({name:'',topic:'',before:'',teacher:'',after:''});
let state=load(KEY,null);
if(!state||!Array.isArray(state.cls)||!Array.isArray(state.steps)) state={minutes:45,cls:[{...task(),name:T('2 класс','2-сынып')},{...task(),name:T('4 класс','4-сынып')}],steps:plan(2,45)};
const keep=()=>save(KEY,state);
const stage={start:T('Общее начало','Ортақ бастау'),end:T('Общий итог','Ортақ қорытынды'),teach:'',check:''};
const roles={teacher:T('С учителем','Мұғаліммен'),before:T('Самостоятельно','Өздігінен'),after:T('Самостоятельно','Өздігінен'),all:T('Все вместе','Барлығы бірге')};
const hint={before:T('Повторение или задание по образцу','Қайталау немесе үлгі бойынша тапсырма'),teacher:T('Новая тема, объяснение','Жаңа тақырып, түсіндіру'),after:T('Закрепление в тетради','Дәптерде бекіту')};
function doing(i,c,steps=state.steps){const r=role(steps,i,c),s=steps[i];return r==='all'?stage[s.stage]||roles.all:state.cls[c][r].trim()||hint[r];}
function draw(){
  const top=el('section','kit-card',el('div','kit-grid',
    field(T('Сколько классов вместе','Бірге оқитын сынып саны'),choice([[2,2],[3,3]],state.cls.length,v=>{
      const n=+v;if(n<state.cls.length&&Object.values(state.cls[2]).some(x=>x.trim())&&!confirm(T('Убрать третий класс?','Үшінші сыныпты алып тастау керек пе?'))) return draw();
      while(state.cls.length<n) state.cls.push({...task(),name:T('3 класс','3-сынып')});state.cls.length=n;state.steps=plan(n,state.minutes);keep();draw();})),
    field(T('Урок, минут','Сабақ, минут'),choice([[45,45],[40,40],[35,35],[30,30]],state.minutes,v=>{state.minutes=+v;state.steps=plan(state.cls.length,+v);keep();draw();}))));
  // The page was closed or reloaded in the middle of a lesson: go on from the same minute
  const live=load(LIVE,null),since=live?.steps?live.passed+(live.paused?0:(Date.now()-live.at)/1000):-1;
  const again=since>=0&&Date.now()-live.at<36e5&&since<total(live.steps)*60;
  const go=el('div','kit-row',again&&btn(T('Вернуться к уроку, минута ','Сабаққа оралу, минут: ')+(Math.floor(since/60)+1),'play',()=>run(since,live.steps),'main big'),
    btn(T('Начать урок на экране','Сабақты экранда бастау'),'play',()=>run(0),again?'':'main big'));
  const list=el('div','duo-cls');
  state.cls.forEach((c,k)=>{
    const f=(key,label,ph)=>{const i=el(key==='name'||key==='topic'?'input':'textarea');i.value=c[key];i.maxLength=key==='name'?30:200;i.placeholder=ph;if(i.rows) i.rows=2;i.oninput=()=>{c[key]=i.value;keep();show();};return field(label,i);};
    list.append(el('section','kit-card duo-c'+k,f('name',T('Класс','Сынып'),T('2 класс','2-сынып')),f('topic',T('Предмет и тема','Пән және тақырып'),T('Математика. Умножение на 3','Математика. 3-ке көбейту')),f('before',T('Сами, пока учитель с другим классом','Мұғалім басқа сыныппен жүргенде өздері'),hint.before),f('teacher',T('Вместе с учителем','Мұғаліммен бірге'),hint.teacher),f('after',T('Сами, после объяснения','Түсіндіруден кейін өздері'),hint.after)));
  });
  const time=el('section','kit-card');
  function show(){
    const t=el('table','kit-table duo-plan'),h=el('tr','',el('th','',T('Минуты','Минут')));
    state.cls.forEach((c,k)=>h.append(el('th','',c.name||T('Класс ','Сынып ')+(k+1))));t.append(el('thead','',h));
    const b=el('tbody');let from=0;
    state.steps.forEach((s,i)=>{
      const m=input(s.min,{type:'number',min:1,max:30,inputMode:'numeric'});m.setAttribute('aria-label',T('Минут на шаг ','Қадам минуты ')+(i+1));
      m.onchange=()=>{const v=Math.round(+m.value);if(v>=1&&v<=30) s.min=v;keep();show();};
      const tr=el('tr','',el('td','duo-min',m,el('small','',from+'–'+(from+s.min))));from+=s.min;
      if(s.who==='all'){const td=el('td','duo-all',roles.all+': '+stage[s.stage]);td.colSpan=state.cls.length;tr.append(td);}
      else state.cls.forEach((c,k)=>{const r=role(state.steps,i,k),td=el('td',r==='teacher'?'duo-t duo-c'+k:'',el('b','',roles[r]),el('span','',doing(i,k)));tr.append(td);});
      b.append(tr);
    });
    t.append(b);
    const sum=total(state.steps);
    time.replaceChildren(el('h2','',T('Ход урока','Сабақ барысы')),el('p',sum===state.minutes?'kit-note':'kit-bad',sum===state.minutes?T('Учитель в каждый момент только с одним классом.','Мұғалім әр сәтте тек бір сыныппен.'):T('Сейчас ','Қазір ')+sum+T(' мин вместо ',' мин, керегі ')+state.minutes+'.'),el('div','kit-scroll',t),
      el('div','kit-row',btn(T('Распечатать план','Жоспарды басып шығару'),'print',print),btn(T('Разложить время заново','Уақытты қайта бөлу'),'redo',()=>{state.steps=plan(state.cls.length,state.minutes);keep();show();})));
  }
  show();
  host.replaceChildren(go,top,list,time);
}
function print(){
  let from=0;
  const rows=state.steps.map((s,i)=>{const a=from;from+=s.min;return `<tr><td>${a}–${from}</td>${s.who==='all'?`<td colspan="${state.cls.length}">${esc(roles.all+': '+stage[s.stage])}</td>`:state.cls.map((c,k)=>`<td><b>${esc(roles[role(state.steps,i,k)])}</b><br>${esc(doing(i,k))}</td>`).join('')}</tr>`;}).join('');
  printSheet(`<h1>${T('План урока в совмещённом классе','Біріктірілген сыныптағы сабақ жоспары')}</h1><table><tr><th>${T('Минуты','Минут')}</th>${state.cls.map(c=>`<th>${esc(c.name)}<br>${esc(c.topic)}</th>`).join('')}</tr>${rows}</table>`,'@page{size:A4 landscape;margin:12mm}h1{font-size:16pt}table{width:100%;border-collapse:collapse}td,th{border:1px solid #555;padding:3mm;vertical-align:top;text-align:left}');
}
function beep(ctx,n){for(let i=0;i<n;i++){const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+i*.28;o.frequency.value=n===1?660:880;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.35,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.22);o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+.25);}}
function run(from,saved){
  const dialog=el('dialog','duo-live'),halves=el('div','duo-halves n'+state.cls.length),foot=el('div','duo-foot');
  dialog.setAttribute('aria-label',T('Экран урока','Сабақ экраны'));
  let base=performance.now(),paused=0,add=from,noted=-9,last=-1,warned=-1,timer,awake,audio;
  const passed=()=>((paused||performance.now())-base)/1000+add;
  try{audio=new AudioContext();}catch{/* the change is also shown on the screen */}
  navigator.wakeLock?.request('screen').then(l=>{awake=l;},()=>{});
  const hold=btn(T('Пауза','Кідірту'),'pause',()=>{
    if(paused){base+=performance.now()-paused;paused=0;}else paused=performance.now();
    hold.querySelector('span').textContent=paused?T('Продолжить','Жалғастыру'):T('Пауза','Кідірту');hold.querySelector('i').className='fa fa-'+(paused?'play':'pause');
    tick();
  });
  const steps=(saved||state.steps).map(s=>({...s}));
  const jump=d=>{const p=at(steps,passed()),i=Math.max(0,Math.min(steps.length-1,p.i+d));add+=steps.slice(0,i).reduce((s,x)=>s+x.min*60,0)-passed();last=-1;tick();};
  foot.append(btn(T('Назад','Артқа'),'arrow-left',()=>jump(-1)),hold,btn(T('+1 минута','+1 минут'),'plus',()=>{const p=at(steps,passed());if(steps[p.i]) steps[p.i].min++;tick();}),btn(T('Дальше','Келесі'),'arrow-right',()=>jump(1)),btn(T('Завершить','Аяқтау'),'times',()=>dialog.close()));
  const clocks=[];
  function build(i){
    halves.replaceChildren();clocks.length=0;
    if(i>=steps.length){halves.className='duo-halves n1';halves.append(el('section','duo-half all',el('h2','',T('Урок окончен','Сабақ аяқталды'))));return;}
    const s=steps[i],next=steps[i+1];
    if(s.who==='all'){halves.className='duo-halves n1';const c=el('b','duo-clock');clocks.push(c);halves.append(el('section','duo-half all',el('h2','',roles.all),el('p','duo-do',stage[s.stage]),c));}
    else{
      halves.className='duo-halves n'+state.cls.length;
      state.cls.forEach((cl,k)=>{
        const r=role(steps,i,k),c=el('b','duo-clock'),soon=next&&next.who===k?T('Потом с учителем','Кейін мұғаліммен'):next&&next.who==='all'?T('Потом все вместе','Кейін барлығы бірге'):r==='teacher'?T('Потом сами','Кейін өздері'):'';
        clocks.push(c);halves.append(el('section','duo-half duo-c'+k+(r==='teacher'?' is-t':''),el('h2','',cl.name||String(k+1)),el('span','duo-role',icon(r==='teacher'?'chalkboard-teacher':'pencil-alt'),roles[r]),el('p','duo-do',doing(i,k,steps)),c,el('small','',soon)));
      });
    }
  }
  function tick(){
    const p=at(steps,passed());
    if(p.i!==last){if(last>=0&&p.i>last&&audio) beep(audio,2);last=p.i;build(p.i);}
    const sec=Math.ceil(p.left);
    if(sec===30&&warned!==p.i&&!paused){warned=p.i;if(audio) beep(audio,1);}
    const text=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
    for(const c of clocks) if(c.textContent!==text){c.textContent=text;c.toggleAttribute('data-soon',sec<=30);}
    const now=passed();
    if(p.i>=steps.length){clearInterval(timer);save(LIVE,null);}
    else if(Math.abs(now-noted)>=5||paused){if(noted!==now) save(LIVE,{at:Date.now(),passed:now,paused:!!paused,steps});noted=now;}
  }
  dialog.append(halves,foot);document.body.append(dialog);dialog.showModal();
  dialog.requestFullscreen?.().catch(()=>{});
  dialog.onclose=()=>{clearInterval(timer);save(LIVE,null);awake?.release().catch(()=>{});audio?.close();if(document.fullscreenElement) document.exitFullscreen().catch(()=>{});dialog.remove();draw();};
  tick();timer=setInterval(tick,250);
}
draw();
