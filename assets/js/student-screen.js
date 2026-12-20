// A projector accepts deliberately published text, a raster of one reviewed page,
// and a bounded duration. It never walks the teacher's document for content.
let current=null;
const L=(ru,kk)=>document.documentElement.lang==='kk'?kk:ru;
const make=(tag,txt='')=>{const n=document.createElement(tag);n.textContent=txt;return n;};
const session=()=>{
  try {
    const raw=window.ULPrivate.session.getItem('teacher-session')||window.ULPrivate.local.getItem('teacher-session');
    if(!raw)return {id:null,until:Infinity};
    const s=JSON.parse(raw),expiry=Number(s.expires_at??s.session?.expires_at);
    return {id:typeof s.user?.id==='string'?s.user.id:null,until:expiry>0?(expiry<1e12?expiry*1000:expiry):Infinity};
  }catch{return {id:null,until:0};}
};
const group=()=>[document.getElementById('grade')?.value||'',document.getElementById('subject')?.value||''];
export function closeStudent(){current?.end(true);}
export function studentCommand(key){return current?.command(key)??false;}
export function projectStudent(published,returnToTeacher,boardClock){
  if(current)return;
  let text=typeof published.text==='string'?published.text:'';
  let picture=typeof published.imageData==='string'&&published.imageData.startsWith('data:image/png;base64,')?published.imageData:'';
  const duration=Math.min(86400,Math.max(0,Math.ceil(Number(published.seconds)||0)));
  const running=published.running===true;
  // No reference to a document, blob, title, speaker notes, answer key, or roster.
  // A crossword is a blank numeric topology only: -1 is blocked, 0 is empty, >0 is a clue number.
  let grid=published.grid;
  if(!Array.isArray(grid)||!grid.length||grid.length>100||!Array.isArray(grid[0])||!grid[0].length||grid[0].length>100||
      !grid.every(row=>Array.isArray(row)&&row.length===grid[0].length&&row.every(n=>Number.isInteger(n)&&n>=-1&&n<=10000)))grid=null;
  published=null;
  const initial=session(),classes=group(),original=location.href,neutral='/student-screen.html?lang='+(document.documentElement.lang==='kk'?'kk':'ru');
  let stopped=false,invalid=false,entered=false,interval,expires,releaseView,oldTitle=document.title;
  const style=make('style');style.textContent=`
    html[data-projector] body>:not(#p07Surface){display:none!important}
    html[data-projector] body{display:block!important;margin:0!important;background:#14243c!important}
    html[data-projector] body>#p07Surface{box-sizing:border-box;display:flex!important;inset:0;position:fixed!important;z-index:2147483647;
       flex-direction:column;justify-content:flex-start;gap:1rem;align-items:center;padding:clamp(16px,4vw,50px)!important;
       overflow:auto;background:#14243c;color:#fff;font:500 1rem/1.5 system-ui,sans-serif;}
    #p07Surface .p07-pages{width:min(100%,56rem);text-align:center;margin:auto 0;color:#fff}
    #p07Surface pre{white-space:pre-wrap;overflow-wrap:anywhere;font:600 clamp(20px,3vw,42px)/1.45 system-ui;color:inherit;margin:.5rem;}
    #p07Surface img{display:block;max-width:100%;max-height:64vh;object-fit:contain;margin:auto;}
    #p07Surface:has(#p07Neutral){background:#0f172a}
    #p07Surface #p07Neutral>img{width:164px;height:auto;padding:8px 13px;box-sizing:content-box;border-radius:12px;background:white}
    #p07Surface .p07-controls{display:flex;flex-wrap:wrap;gap:.55rem;justify-content:center;align-items:center;max-width:100%}
    #p07Surface button,#p07Surface input{font:600 1rem/1.25 system-ui;min-height:44px;color:#12243f;background:#fff;border:2px solid #c5d1e2;
      border-radius:.5rem;padding:.5rem .8rem;max-width:100%}#p07Surface input{width:5rem;}#p07Surface :focus-visible{outline:3px solid #f4c93a;outline-offset:2px;}
    #p07Surface .p07-clock{font:700 clamp(28px,4vw,54px)/1.25 system-ui;font-variant-numeric:tabular-nums;}
    #p07Surface .p07-crossword{width:100%;overflow:auto;background:#fff;color:#12243f;padding:.5rem;box-sizing:border-box;}
    #p07Surface .p07-crossword table{margin:auto;border-collapse:collapse;width:max-content;max-width:none;}
    #p07Surface .p07-crossword td{box-sizing:border-box;min-width:1.45rem;height:1.45rem;border:1.5px solid #405064;text-align:left;vertical-align:top;padding:1px 3px;font:700 .8rem/1 system-ui;}
    #p07Surface .p07-crossword .block{border:0;background:#e5ebf1;}
    #p07Surface .p07-crossword+pre{font-size:clamp(18px,2.3vw,29px);text-align:start;}
    @media print{#p07Surface .p07-crossword{overflow:visible;}#p07Surface .p07-crossword td{min-width:3mm;height:4mm;font-size:7pt;}html[data-projector] body{background:#fff!important;}
      html[data-projector] body>#p07Surface{position:static!important;display:block!important;background:#fff!important;color:#111!important;
        height:auto!important;overflow:visible!important;padding:0!important}
      #p07Surface .p07-pages{width:100%;margin:0!important;color:#111!important;text-align:start;}
      #p07Surface .p07-pages pre{font:14pt/1.45 system-ui;white-space:pre-wrap;}
      #p07Surface .p07-controls,#p07Surface .p07-screen-only{display:none!important}
      #p07Surface img{max-width:100%;max-height:235mm;}
    }`;
  document.head.append(style);
  const host=make('main'),area=make('section'),tools=make('div'),clock=make('div'),picked=make('span');
  host.id='p07Surface';host.className='lf-board';host.tabIndex=-1;host.setAttribute('aria-label',L('Экран ученика','Оқушы экраны'));
  area.className='p07-pages lf-screen';tools.className='p07-controls';clock.className='p07-clock';picked.setAttribute('role','status');
  const saved=new Map();
  function hide(n){
    if(!(n instanceof HTMLElement)||n===host||saved.has(n))return;
    saved.set(n,[n.inert,n.getAttribute('aria-hidden'),n.style.getPropertyValue('display'),n.style.getPropertyPriority('display')]);
    n.inert=true;n.setAttribute('aria-hidden','true');n.style.setProperty('display','none','important');
  }
  function quiet(){
    document.querySelectorAll('dialog[open]').forEach(d=>d.close());
    [...document.body.children].forEach(hide);
  }
  // Mark this history entry as a neutral route: reloading/back-forward recovery
  // never reconstructs a teacher document from the student URL.
  try{history.pushState({p07:true},'',neutral);}catch{}
  document.title=L('Экран ученика','Оқушы экраны');document.documentElement.dataset.projector='on';
  host.append(area,tools);document.body.append(host);host.focus();quiet();
  const observer=new MutationObserver(quiet);observer.observe(document.body,{childList:true});
  document.documentElement.setAttribute('data-projector','on');
  const button=(title,fn,id)=>{const b=make('button',title);b.type='button';b.id=id;b.onclick=fn;tools.append(b);return b;};
  const currentClass=()=>group().every((v,i)=>v===classes[i]);
  const valid=()=>{const now=session();return now.id===initial.id&&Date.now()<Math.min(now.until,initial.until)&&currentClass();};
  const check=()=>{if(!valid())end(true);};
  function clean(){
    observer.disconnect();clearInterval(interval);clearInterval(expires);
    document.removeEventListener('fullscreenchange',fullscreen);document.removeEventListener('keydown',key,true);
    window.removeEventListener('storage',boundary,true);window.removeEventListener('teacher-exit',invalidate,true);
    document.removeEventListener('input',classChanged,true);document.removeEventListener('change',classChanged,true);
    window.removeEventListener('pagehide',invalidate,true);window.removeEventListener('pageshow',restored,true);window.removeEventListener('popstate',back,true);
    window.removeEventListener('beforeprint',check,true);
  }
  function end(reset=false){
    invalid=invalid||reset;
    if(stopped)return;stopped=true;clearInterval(interval);releaseClock?.();releaseView?.();text='';picture='';grid=null;
    const mark=make('img');mark.src='/images/logo.svg?v=7';mark.alt='Ustaz Lab';mark.width=164;mark.height=40;mark.className='p07-screen-only';
    area.replaceChildren(mark,make('h1',L('Показ завершён','Көрсетілім аяқталды')));area.id='p07Neutral';
    tools.replaceChildren();
    const resume=button(L('К рабочему месту учителя','Мұғалімнің жұмыс орнына'),()=>{
      if(invalid||!valid()){location.replace('/?lang='+(document.documentElement.lang==='kk'?'kk':'ru'));return;}
      clean();try{history.replaceState(null,'',original);}catch{}
      for(const [n,[inert,aria,display,prio]] of saved){
        n.inert=inert;if(aria===null)n.removeAttribute('aria-hidden');else n.setAttribute('aria-hidden',aria);
        if(display)n.style.setProperty('display',display,prio);else n.style.removeProperty('display');
      }
      host.remove();style.remove();delete document.documentElement.dataset.projector;document.title=oldTitle;current=null;
      returnToTeacher?.();
    },'p07Return');resume.focus();
    if(document.fullscreenElement===host)document.exitFullscreen().catch(()=>{});
  }
  function invalidate(){end(true);}
  function boundary(e){
    if(!e.key||e.key==='teacher-session'||e.key==='teacher-signout'||e.key==='ul_context'||e.key.startsWith('ul_classes_'))invalidate();
  }
  function classChanged(e){if(e.target?.matches?.('#grade,#subject,#newGrade,#newSubject'))check();}
  function restored(e){if(e.persisted)invalidate();}
  function back(){try{history.replaceState({p07:true},'',neutral);}catch{}end(true);}
  function fullscreen(){if(document.fullscreenElement===host)entered=true;else if(entered)end();}
  function key(e){if(!stopped&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();end();}}
  window.addEventListener('storage',boundary,true);window.addEventListener('teacher-exit',invalidate,true);window.addEventListener('beforeprint',check,true);
  document.addEventListener('input',classChanged,true);document.addEventListener('change',classChanged,true);
  window.addEventListener('pagehide',invalidate,true);window.addEventListener('pageshow',restored,true);window.addEventListener('popstate',back,true);
  document.addEventListener('fullscreenchange',fullscreen);document.addEventListener('keydown',key,true);
  let until=0,seconds=duration,releaseClock;
  const draw=()=>{clock.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');};
  const timer=()=>{if(boardClock){boardClock.toggle();return;}if(until){until=0;clearInterval(interval);return;}seconds=seconds||60;until=Date.now()+seconds*1000;draw();interval=setInterval(()=>{seconds=Math.max(0,Math.ceil((until-Date.now())/1000));draw();if(!seconds){clearInterval(interval);until=0;}},250);};
  const count=make('input');count.type='number';count.min=1;count.max=100;count.value=25;count.setAttribute('aria-label',L('Число учеников','Оқушылар саны'));
  const pick=()=>{if(count.checkValidity()&&Number(count.value)>0)picked.textContent='№ '+(1+Math.floor(Math.random()*Number(count.value)));};
  current={end,command(k){if(stopped)return false;check();if(stopped)return false;if(k==='timer'){if(!clock.isConnected)area.append(clock);timer();}else if(k==='pick')pick();else return false;return true;}};
  expires=setInterval(check,250);
  if(!valid()){end(true);return;}
  if(grid){
    const wrap=make('div'),table=make('table');wrap.className='p07-crossword';wrap.tabIndex=0;
    table.setAttribute('aria-label',L('Пустая сетка','Бос тор')+' · '+grid.length+' × '+grid[0].length);
    for(const row of grid){const tr=table.insertRow();for(const n of row){const td=tr.insertCell();if(n<0)td.className='block';else if(n)td.textContent=String(n);}}
    wrap.append(table);area.append(wrap);
  }
  if(text){const p=make('pre',text);area.append(p);}
  if(picture){const img=make('img');img.alt=L('Разрешённая иллюстрация','Көрсетуге рұқсат етілген сурет');img.src=picture;area.append(img);}
  if(boardClock){
    area.append(clock);
    // The board owns the deadline; projecting subscribes to it, never starts a second countdown.
    releaseClock=boardClock.watch(value=>{seconds=Math.max(0,Math.ceil(value/1000));draw();});
  }else if(duration){draw();area.append(clock);if(running)timer();}
  if(!area.children.length)area.append(make('h1',L('Экран урока','Сабақ экраны')));
  button(L('Печать задания','Тапсырманы басып шығару'),()=>{check();if(!stopped)window.print();},'p07Print');
  button(duration||boardClock?L('Таймер: старт / пауза','Таймер: бастау / кідірту'):L('Таймер · 1 мин / Стоп','Таймер · 1 мин / Тоқтату'),()=>{if(!clock.isConnected)area.append(clock);timer();},'p07Timer');
  tools.append(count);button(L('Выбрать №','№ таңдау'),pick,'p07Number');tools.append(picked);
  button(L('Завершить показ','Көрсетілімді аяқтау'),()=>end(),'p07End');
  // A missing optional presentation module must not prevent the file organizer
  // from loading. The basic, isolated pupil screen stays usable on failure.
  if(boardClock&&!picture&&!grid)import('../../lesson/projector.js?v=1').then(({lessonProjection})=>{
    if(stopped)return;
    check();if(!stopped)releaseView=lessonProjection({host,area,panel:tools,clock,text,
      lang:document.documentElement.lang,guard:()=>{check();return !stopped;}});
  }).catch(()=>{});
  // Degraded rendering remains isolated when a browser does not grant fullscreen.
  host.requestFullscreen?.().catch(()=>{});host.focus();
}
