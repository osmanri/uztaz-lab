import {T,KK,el,icon,btn,field,input,load,save,copy,whatsapp} from './kit.js?v=1';
import {taskCode,readTask,keyCode,readKey,answerCode,answersIn,results,parse,newId} from './homework-model.js?v=1';
const KEY='ul_homework',host=document.getElementById('app'),L='ABCDEF';
let list=load(KEY,[]);if(!Array.isArray(list)) list=[];
let open=null;
const keep=()=>save(KEY,list);
const link=(k,code)=>location.origin+'/homework'+(KK&&k==='t'?'?lang=kk':'')+'#'+k+'='+code;
const tell=(text,bad)=>{const p=el('p',bad?'kit-bad':'kit-good',text);p.setAttribute('role','status');return p;};

function route(){
  const m=/^#([trk])=([A-Za-z0-9_-]+)/.exec(location.hash);
  document.body.classList.toggle('hw-pupil',m?.[1]==='t');
  if(m?.[1]==='t') return pupil(readTask(m[2]));
  let note=null;
  if(m?.[1]==='k'){
    const w=readKey(m[2]);
    if(w){const old=list.find(x=>x.i===w.i);if(old) open=old;else{w.got={};list.unshift(w);open=w;keep();}note=tell(T('Задание открыто на этом устройстве.','Тапсырма осы құрылғыда ашылды.'));}
    else note=tell(T('Ссылка повреждена. Скопируйте её ещё раз целиком.','Сілтеме бүлінген. Оны қайтадан толық көшіріңіз.'),true);
  }
  if(m?.[1]==='r'){note=take(location.hash);}
  if(m) history.replaceState(null,'',location.pathname+location.search);
  home(note);
}
function take(text){
  const {found,broken}=answersIn(text);let added=0,foreign=0;
  for(const a of found){
    const w=list.find(x=>x.i===a.i);
    if(!w){foreign++;continue;}
    const key=a.u+':'+a.n.toLowerCase(),old=w.got[key];
    w.got[key]=old&&JSON.stringify(old.a)===JSON.stringify(a.a)?old:{n:a.n,a:a.a};open=w;added++;
  }
  if(added&&!keep()) return tell(T('Не удалось сохранить: в браузере нет места.','Сақталмады: браузерде орын жоқ.'),true);
  const parts=[];
  if(added) parts.push(T('Принято ответов: ','Қабылданған жауап: ')+added+'.');
  if(foreign) parts.push(T('Есть ответы на задание, которого нет на этом устройстве. Откройте здесь свою ссылку учителя.','Бұл құрылғыда жоқ тапсырманың жауабы бар. Осында мұғалім сілтемесін ашыңыз.'));
  if(broken) parts.push(T('Скопировано не полностью: ','Толық көшірілмеген: ')+broken+'.');
  if(!parts.length) parts.push(T('Ответов в этом тексте нет. Скопируйте сообщения учеников целиком.','Бұл мәтінде жауап жоқ. Оқушылардың хабарламасын толық көшіріңіз.'));
  return tell(parts.join(' '),!added);
}
// ---------- teacher ----------
function home(note){
  if(open&&list.includes(open)) return one(open,note);
  const top=el('section','kit-card',btn(T('Новое задание','Жаңа тапсырма'),'plus',()=>edit({i:newId(),t:'',q:[{q:'',o:['','',''],a:undefined}],got:{}}),'main big'));
  if(!list.length) top.append(el('ol','kit-steps',...[T('Впишите вопросы или вставьте готовый тест из Word.','Сұрақтарды жазыңыз немесе Word-тан дайын тестті көшіріңіз.'),T('Отправьте ссылку в чат класса. Ученик решает на телефоне без входа.','Сілтемені сынып чатына жіберіңіз. Оқушы телефонда тіркелусіз орындайды.'),T('Ученик отправляет вам ответ. Нажмите на него или вставьте сюда: сайт проверит сам.','Оқушы жауабын сізге жібереді. Оны басыңыз немесе осында қойыңыз: сайт өзі тексереді.')].map(t=>el('li','',t))));
  const all=el('div','hw-list');
  for(const w of list) all.append(el('button','kit-card hw-item',el('b','',w.t||T('Без названия','Атаусыз')),el('span','',T('Вопросов: ','Сұрақ: ')+w.q.length+' · '+T('ответов: ','жауап: ')+Object.keys(w.got).length)));
  [...all.children].forEach((b,i)=>{b.type='button';b.onclick=()=>{open=list[i];home();};});
  host.replaceChildren(...[note,top,list.length?el('h2','',T('Мои задания','Менің тапсырмаларым')):null,list.length?all:null,list.length?paste():null].filter(Boolean));
}
function paste(){
  const area=el('textarea');area.rows=3;area.placeholder=T('Вставьте сюда сообщения из WhatsApp','WhatsApp хабарламаларын осында қойыңыз');
  const go=()=>{if(!area.value.trim()) return area.focus();home(take(area.value));};
  area.onpaste=()=>setTimeout(go);
  return el('section','kit-card',field(T('Ответы учеников','Оқушылардың жауаптары'),area,T('В WhatsApp выделите сразу несколько сообщений, нажмите «Копировать» и вставьте.','WhatsApp-та бірнеше хабарламаны белгілеп, «Көшіру» түймесін басып, осында қойыңыз.')),btn(T('Проверить','Тексеру'),'check',go,'main'));
}
function edit(w,fresh=true){
  const draft=JSON.parse(JSON.stringify(w));
  const title=input(draft.t,{maxLength:200,placeholder:T('Дроби, 5 «А»','Бөлшектер, 5 «А»')});title.oninput=()=>{draft.t=title.value;};
  const box=el('div','hw-qs'),error=tell('',true);error.hidden=true;
  function show(){
    box.replaceChildren();error.hidden=true;
    draft.q.forEach((q,i)=>{
      const text=el('textarea');text.rows=2;text.maxLength=1000;text.value=q.q;text.oninput=()=>{q.q=text.value;};
      const card=el('section','kit-card hw-q',el('div','kit-row kit-between',el('h3','',T('Вопрос ','Сұрақ ')+(i+1)),el('div','kit-row',
        btn(q.o?T('Без вариантов','Нұсқасыз'):T('С вариантами','Нұсқалармен'),'random',()=>{if(q.o){q.old=q.o;delete q.o;q.a='';}else{q.o=q.old||['','',''];q.a=undefined;}show();}),
        draft.q.length>1&&btn(T('Удалить','Өшіру'),'trash-alt',()=>{draft.q.splice(i,1);show();}))),field(T('Текст вопроса','Сұрақ мәтіні'),text));
      if(q.o){
        const set=el('fieldset','hw-opts',el('legend','',T('Отметьте верный ответ','Дұрыс жауапты белгілеңіз')));
        q.o.forEach((o,k)=>{
          const r=input('',{type:'radio',name:'q'+i,checked:q.a===k});r.setAttribute('aria-label',T('Верный: ','Дұрыс: ')+L[k]);r.onchange=()=>{q.a=k;};
          const v=input(o,{maxLength:400});v.setAttribute('aria-label',T('Вариант ','Нұсқа ')+L[k]);v.oninput=()=>{q.o[k]=v.value;};
          set.append(el('div','hw-opt',r,el('b','',L[k]),v));
        });
        if(q.o.length<6) set.append(btn(T('Ещё вариант','Тағы нұсқа'),'plus',()=>{q.o.push('');show();}));
        card.append(set);
      }else{const v=input(q.a||'',{maxLength:200});v.oninput=()=>{q.a=v.value;};card.append(field(T('Верный ответ','Дұрыс жауап'),v,T('Несколько верных записей разделите точкой с запятой: 0,5; 1/2','Бірнеше дұрыс жазылуын нүктелі үтірмен бөліңіз: 0,5; 1/2')));}
      box.append(card);
    });
  }
  const word=el('textarea');word.rows=7;word.placeholder=T('1. 7 × 8 = ?\nA) 54\nB) 56 *\nC) 58\n2. Столица Казахстана?\nОтвет: Астана','1. 7 × 8 = ?\nA) 54\nB) 56 *\nC) 58\n2. Қазақстан астанасы?\nЖауабы: Астана');
  const quick=el('details','kit-card',el('summary','',icon('paste'),el('b','',T('Вставить готовый тест','Дайын тестті қою'))),field(T('Текст из Word','Word мәтіні'),word,T('Верный вариант отметьте звёздочкой * или строкой «Ответ: B».','Дұрыс нұсқаны * белгісімен немесе «Жауабы: B» жолымен көрсетіңіз.')),btn(T('Разобрать на вопросы','Сұрақтарға бөлу'),'magic',()=>{
    const got=parse(word.value);if(!got.length) return word.focus();
    const empty=draft.q.every(q=>!q.q.trim());draft.q=(empty?got:[...draft.q,...got]).slice(0,40);word.value='';quick.open=false;show();
  }));
  const done=()=>{
    const q=draft.q.map(({q,o,a})=>{
      if(!o) return {q:q.trim(),a:String(a||'').trim()};
      const pairs=o.map((v,k)=>[v.trim(),k]).filter(([v])=>v);
      const at=pairs.findIndex(([,k])=>k===a);
      return {q:q.trim(),o:pairs.map(([v])=>v),a:at<0?undefined:at};
    });
    const bad=q.findIndex(x=>!x.q||x.o&&(x.o.length<2||x.a===undefined)||!x.o&&!x.a);
    let msg='';
    if(bad>=0){const x=q[bad];msg=T('Вопрос ','Сұрақ ')+(bad+1)+': '+(!x.q?T('напишите текст.','мәтінін жазыңыз.'):x.o&&x.o.length<2?T('нужно хотя бы два варианта.','кемінде екі нұсқа керек.'):T('укажите верный ответ.','дұрыс жауабын көрсетіңіз.'));}
    const next={i:draft.i,t:draft.t.trim(),q,got:draft.got};
    if(!msg&&link('t',taskCode(next)).length>9000) msg=T('Задание слишком длинное для ссылки. Разделите его на два.','Тапсырма сілтемеге тым ұзын. Екіге бөліңіз.');
    if(msg){error.textContent=msg;error.hidden=false;box.children[bad]?.scrollIntoView({block:'center'});return;}
    // Changed questions need a new number: answers already sent belong to the old text
    const at=list.findIndex(x=>x.i===w.i);
    if(at>=0&&Object.keys(w.got).length&&JSON.stringify(w.q.map(x=>[x.q,x.o]))!==JSON.stringify(q.map(x=>[x.q,x.o]))){next.i=newId();next.got={};list.unshift(next);}
    else if(at>=0) list[at]=next;else list.unshift(next);
    open=next;
    home(keep()?null:tell(T('Не удалось сохранить на этом устройстве. Скопируйте ссылку учителя.','Бұл құрылғыда сақталмады. Мұғалім сілтемесін көшіріп алыңыз.'),true));
    scrollTo(0,0);
  };
  show();
  host.replaceChildren(el('section','kit-card',field(T('Тема и класс','Тақырып және сынып'),title)),quick,box,
    el('div','kit-row',btn(T('Ещё вопрос','Тағы сұрақ'),'plus',()=>{if(draft.q.length<40){draft.q.push({q:'',o:['','',''],a:undefined});show();box.lastChild.querySelector('textarea').focus();}})),error,
    el('div','kit-row',btn(T('Готово, получить ссылку','Дайын, сілтеме алу'),'check',done,'main big'),btn(T('Отмена','Бас тарту'),'times',()=>home())));
  if(fresh) title.focus();
}
function one(w,note){
  const url=link('t',taskCode(w)),text=(w.t?T('Задание: ','Тапсырма: ')+w.t+'\n':'')+T('Откройте ссылку, решите и отправьте мне ответ:','Сілтемені ашып, орындап, жауабын маған жіберіңіз:')+'\n'+url;
  const c=btn(T('Скопировать сообщение','Хабарламаны көшіру'),'copy',()=>copy(text,c)),k=btn(T('Скопировать мою ссылку','Менің сілтемемді көшіру'),'key',()=>copy(link('k',keyCode(w)),k));
  const look=el('a','kit-btn',icon('eye'),el('span','',T('Посмотреть как ученик','Оқушы ретінде көру')));look.href=url;look.target='_blank';look.rel='noopener';
  const {rows,hard}=results(w);
  const send=el('section','kit-card',el('h2','',w.t||T('Задание','Тапсырма')),el('div','kit-row',Object.assign(whatsapp(text),{className:'kit-btn kit-wa main big'}),c,look),
    el('details','',el('summary','',icon('mobile-alt'),el('span','',T('Проверять на другом устройстве','Басқа құрылғыда тексеру'))),el('p','kit-note',T('Задание хранится на этом устройстве. Чтобы проверять на телефоне, откройте там свою ссылку. В ней верные ответы: ученикам её не отправляйте.','Тапсырма осы құрылғыда сақталады. Телефонда тексеру үшін сол жерде өз сілтемеңізді ашыңыз. Онда дұрыс жауаптар бар: оқушыларға жібермеңіз.')),k));
  // Answers come later and open in another tab, so the task has to outlive this one
  const hold=window.ULPrivate.canKeep&&el('section','kit-card kit-ask',el('p','',T('Ответы придут позже. Сохраните задание, чтобы оно не исчезло после закрытия вкладки.','Жауаптар кейінірек келеді. Қойынды жабылғанда жоғалмауы үшін тапсырманы сақтаңыз.')),
    btn(T('Сохранить на этом устройстве','Осы құрылғыда сақтау'),'save',()=>{const ok=window.ULPrivate.keep();home(tell(ok?T('Сохранено на этом устройстве.','Осы құрылғыда сақталды.'):T('Браузер не дал сохранить. Скопируйте свою ссылку.','Браузер сақтауға рұқсат бермеді. Өз сілтемеңізді көшіріп алыңыз.'),!ok));},'main'));
  const parts=[note,hold||null,el('div','kit-row',btn(T('Все задания','Барлық тапсырма'),'arrow-left',()=>{open=null;home();}),btn(T('Изменить','Өзгерту'),'edit',()=>edit(w,false)),btn(T('Удалить','Өшіру'),'trash-alt',()=>{if(confirm(T('Удалить задание и ответы?','Тапсырма мен жауаптарды өшіру керек пе?'))){list.splice(list.indexOf(w),1);open=null;keep();home();}})),send,paste()];
  if(rows.length){
    const t=el('table','kit-table'),h=el('tr','',el('th','',T('Ученик','Оқушы')),el('th','',T('Верно','Дұрыс'))),b=el('tbody');
    w.q.forEach((q,i)=>{const th=el('th','',String(i+1));th.title=q.q;h.append(th);});
    for(const r of rows){
      const tr=el('tr','',el('td','kit-name',r.name),el('td','',r.score+'/'+w.q.length));
      w.q.forEach((q,i)=>{
        const v=r.answers[i],td=el('td');td.dataset.kind=r.ok[i]===true?'ok':r.ok[i]===false?'bad':'';
        const shown=v===''||v===undefined?'·':q.o?L[v]??'?':String(v);
        if(!q.o&&shown!=='·'){
          const x=el('button','hw-cell',shown);x.type='button';x.title=T('Нажмите, чтобы изменить оценку ответа','Жауап бағасын өзгерту үшін басыңыз');x.setAttribute('aria-pressed',String(r.ok[i]===true));
          x.onclick=()=>{const p=w.got[r.key];p.ok={...p.ok,[i]:r.ok[i]!==true};keep();home();};td.append(x);
        }else td.append(shown);
        tr.append(td);
      });
      b.append(tr);
    }
    t.append(el('thead','',h),b);
    const x=btn(T('Скопировать для Excel','Excel үшін көшіру'),'copy',()=>copy([[T('Ученик','Оқушы'),T('Верно','Дұрыс'),...w.q.map((_,i)=>i+1)],...rows.map(r=>[r.name,r.score,...r.answers.map((v,i)=>w.q[i]?.o?L[v]??'':v)])].map(r=>r.map(v=>String(v).replace(/[\t\n]/g,' ').replace(/^[=+@-](?=\D)/,"'$&")).join('\t')).join('\n'),x));
    parts.push(el('section','kit-card',el('h2','',T('Результаты','Нәтижелер')+' · '+rows.length),hard.length?el('p','kit-lead',T('Разберите на уроке: вопрос ','Сабақта талдаңыз: сұрақ ')+hard.slice(0,3).map(x=>x.i+1).join(', ')):null,el('div','kit-scroll',t),el('div','kit-row',x)));
  }
  host.replaceChildren(...parts.filter(Boolean));
}
// ---------- pupil ----------
function pupil(w){
  if(!w){host.replaceChildren(el('section','kit-card',tell(T('Ссылка открылась не полностью. Попросите учителя прислать её ещё раз.','Сілтеме толық ашылмады. Мұғалімнен қайта жіберуін сұраңыз.'),true)));return;}
  const store='ul_hwDo-'+w.i,mine={u:newId(),n:'',a:w.q.map(()=>''),...load(store,{})};
  if(!Array.isArray(mine.a)||mine.a.length!==w.q.length) mine.a=w.q.map(()=>'');
  const hold=()=>save(store,mine),out=el('div'),cover=document.querySelector('.kit-top');
  if(cover) cover.hidden=true;
  const name=input(mine.n,{maxLength:60,autocomplete:'off'});name.oninput=()=>{mine.n=name.value;hold();out.replaceChildren();};
  const parts=[el('h1','',w.t||T('Задание','Тапсырма')),el('section','kit-card',field(T('Фамилия и имя','Тегі және аты'),name))];
  w.q.forEach((q,i)=>{
    const f=el('fieldset','kit-card hw-do',el('legend','',(i+1)+'. '+q.q));
    if(q.o) q.o.forEach((o,k)=>{const r=input('',{type:'radio',name:'a'+i,checked:mine.a[i]===k});r.onchange=()=>{mine.a[i]=k;hold();out.replaceChildren();};f.append(el('label','hw-pick',r,el('b','',L[k]),el('span','',o)));});
    else{const v=input(mine.a[i],{maxLength:120});v.setAttribute('aria-label',T('Ответ ','Жауап ')+(i+1));v.placeholder=T('Ваш ответ','Жауабыңыз');v.oninput=()=>{mine.a[i]=v.value;hold();out.replaceChildren();};f.append(v);}
    parts.push(f);
  });
  parts.push(btn(T('Готово','Дайын'),'check',()=>{
    if(!mine.n.trim()){out.replaceChildren(tell(T('Напишите фамилию и имя.','Тегіңіз бен атыңызды жазыңыз.'),true));name.focus();return;}
    const left=mine.a.map((v,i)=>v===''||typeof v==='string'&&!v.trim()?i+1:0).filter(Boolean);
    const text=(w.t?w.t+'\n':'')+mine.n.trim()+'\n'+T('Мой ответ: ','Менің жауабым: ')+link('r',answerCode({i:w.i,u:mine.u,n:mine.n.trim(),a:mine.a.map(v=>typeof v==='string'?v.trim():v)}));
    const c=btn(T('Скопировать','Көшіру'),'copy',()=>copy(text,c));
    out.replaceChildren(el('section','kit-card',left.length?tell(T('Нет ответа: ','Жауап жоқ: ')+left.join(', ')+T('. Можно вернуться и дописать.','. Қайтып, толықтыруға болады.'),true):'',el('p','kit-lead',T('Последний шаг: отправьте ответ учителю.','Соңғы қадам: жауапты мұғалімге жіберіңіз.')),el('div','kit-row',Object.assign(whatsapp(text),{className:'kit-btn kit-wa main big'}),c)));
    out.scrollIntoView({block:'center'});
  },'main big'),out);
  host.replaceChildren(...parts);
}
window.addEventListener('hashchange',()=>{if(/^#[trk]=/.test(location.hash)) route();});
route();
