// Reading aloud: the teacher taps mistakes, then the last word. Names and results stay in this browser.
import {T,el,icon,btn,field,input,choice,load,save,copy} from './kit.js?v=1';
import {area,names,namesField,today} from './more.js?v=1';
import {score,split,trend} from './reading-model.js?v=1';
const KEY='ul_reading',host=document.getElementById('app');
let state={text:'',goal:60,limit:60,results:[],...load(KEY,{})};
const keep=()=>save(KEY,state);
let timer=null;
const SAMPLE=T('Утром Айдос вышел во двор. Ночью выпал первый снег. Всё вокруг стало белым и тихим. На ветке сидела маленькая синица. Она искала корм. Айдос принёс из дома семечки и насыпал их в кормушку. Синица слетела вниз и стала клевать. Потом прилетели другие птицы. Мальчик стоял тихо, чтобы их не испугать. Он решил приходить сюда каждый день. Зимой птицам трудно, и им нужна наша помощь.','Таңертең Айдос аулаға шықты. Түнде алғашқы қар жауыпты. Айнала аппақ әрі тып-тыныш болды. Бұтақта кішкентай шымшық отыр екен. Ол жем іздеп жүр. Айдос үйден шемішке әкеліп, астауға салды. Шымшық төмен түсіп, жемді шоқи бастады. Содан кейін басқа құстар да ұшып келді. Бала оларды үркітпеу үшін тыныш тұрды. Ол мұнда күн сайын келуге шешім қабылдады. Қыста құстарға қиын, оларға біздің көмегіміз керек.');
function home(){
  clearInterval(timer);
  const who=el('div','read-who'),text=area(state.text,{rows:7,maxLength:6000,placeholder:T('Вставьте текст для чтения','Оқылатын мәтінді қойыңыз')}),n=el('p','kit-note');
  const words=()=>{n.textContent=T('Слов в тексте: ','Мәтіндегі сөз саны: ')+split(state.text).length;};
  text.oninput=()=>{state.text=text.value;keep();words();};words();
  const goal=input(state.goal,{type:'number',min:5,max:250,inputMode:'numeric'});goal.onchange=()=>{state.goal=Math.min(250,Math.max(5,Math.round(+goal.value)||60));goal.value=state.goal;keep();table();};
  const people=()=>{
    who.replaceChildren();
    for(const name of names()){
      const last=state.results.filter(r=>r.name===name).at(-1),b=btn(name,'',()=>read(name),'read-name');
      if(last) b.append(el('small','',last.wpm+T(' сл/мин',' сөз/мин')));
      if(last?.day===today()) b.dataset.done='';
      who.append(b);
    }
    if(!names().length) who.append(btn(T('Начать без имени','Атаусыз бастау'),'play',()=>read(T('Ученик','Оқушы')),'main'));
  };
  const results=el('section','kit-card');
  function table(){
    const by=trend(state.results);results.hidden=!by.length;
    if(!by.length) return;
    const t=el('table','kit-table',el('thead','',el('tr','',...[T('Ученик','Оқушы'),T('Слов в минуту','Минутына сөз'),T('Ошибок','Қате'),T('Точность','Дәлдігі'),T('Было раньше','Бұрынғысы')].map(x=>el('th','',x))))),b=el('tbody');
    for(const r of by){const td=el('td','',String(r.wpm));td.dataset.kind=r.wpm>=state.goal?'ok':'';b.append(el('tr','',el('td','kit-name',r.name),td,el('td','',String(r.errors)),el('td','',r.accuracy+'%'),el('td','',r.before===null?'·':r.before+(r.wpm>r.before?' ↑':r.wpm<r.before?' ↓':' ='))));}
    t.append(b);
    const c=btn(T('Скопировать для Excel','Excel үшін көшіру'),'copy',()=>copy([[T('Ученик','Оқушы'),T('Дата','Күні'),T('Слов в минуту','Минутына сөз'),T('Ошибок','Қате'),T('Точность, %','Дәлдігі, %')],...state.results.map(r=>[r.name,r.day,r.wpm,r.errors,r.accuracy])].map(r=>r.join('\t')).join('\n'),c));
    results.replaceChildren(el('h2','',T('Результаты','Нәтижелер')),el('div','kit-scroll',t),el('div','kit-row',c,btn(T('Удалить результаты','Нәтижелерді өшіру'),'trash-alt',()=>{if(confirm(T('Удалить все результаты чтения?','Оқу нәтижелерінің бәрін өшіру керек пе?'))){state.results=[];keep();home();}})));
  }
  people();table();
  const list=el('details','kit-card',el('summary','',icon('users'),el('b','',T('Список класса','Сынып тізімі'))),namesField(people));list.open=!names().length;
  host.replaceChildren(el('section','kit-card',field(T('Текст','Мәтін'),text),el('div','kit-row',btn(T('Взять пример','Үлгі алу'),'magic',()=>{if(!state.text.trim()||confirm(T('Заменить текст?','Мәтінді ауыстыру керек пе?'))){state.text=SAMPLE;keep();home();}}),n),
    el('div','kit-grid',field(T('Время чтения','Оқу уақыты'),choice([[60,T('1 минута','1 минут')],[120,T('2 минуты','2 минут')],[0,T('До конца текста','Мәтін соңына дейін')]],state.limit,v=>{state.limit=+v;keep();})),field(T('Ваша цель, слов в минуту','Сіздің мақсат, минутына сөз'),goal,T('Задаёте вы сами, по программе вашего класса.','Сыныбыңыздың бағдарламасы бойынша өзіңіз қоясыз.')))),
    el('section','kit-card',el('h2','',T('Кто читает?','Кім оқиды?')),who),list,results);
}
function read(name){
  const words=split(state.text);
  if(words.length<5){state.text=SAMPLE;keep();return read(name);}
  const bad=new Set();let begin=0,last=-1,stopped=0;
  const clock=el('b','read-clock','0:00'),lead=el('p','kit-lead',T('Нажмите «Старт», когда ученик начнёт читать.','Оқушы оқи бастағанда «Бастау» түймесін басыңыз.')),text=el('div','read-text'),foot=el('div','kit-row');
  lead.setAttribute('role','status');
  words.forEach((w,i)=>{const b=el('button','',w);b.type='button';b.dataset.an='none';b.onclick=()=>{
    if(!begin) return;
    if(!stopped){bad.has(i)?bad.delete(i):bad.add(i);b.toggleAttribute('data-bad',bad.has(i));b.setAttribute('aria-pressed',String(bad.has(i)));}
    else finish(i);
  };text.append(b,' ');});
  const go=btn(T('Старт','Бастау'),'play',()=>{
    begin=performance.now();go.remove();foot.prepend(end);
    lead.textContent=T('Нажимайте на слова с ошибкой.','Қате оқылған сөздерді басыңыз.');
    timer=setInterval(()=>{const s=Math.floor((performance.now()-begin)/1000);clock.textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0');if(state.limit&&s>=state.limit) halt();},200);
  },'main big'),end=btn(T('Стоп','Тоқтату'),'stop',halt,'main big');
  function halt(){
    if(stopped) return;
    clearInterval(timer);stopped=Math.min((performance.now()-begin)/1000,state.limit||1e9);end.remove();text.dataset.pick='';
    navigator.vibrate?.(150);
    lead.textContent=T('Нажмите последнее прочитанное слово.','Соңғы оқылған сөзді басыңыз.');
    if(!state.limit) foot.prepend(btn(T('Прочитал до конца','Соңына дейін оқыды'),'check',()=>finish(words.length-1),'main big'));
  }
  function finish(i){
    if(last>=0) return;last=i;
    const r=score(i+1,[...bad].filter(x=>x<=i).length,stopped),before=state.results.filter(x=>x.name===name).at(-1);
    state.results.push({name,day:today(),...r});state.results=state.results.slice(-600);keep();
    host.replaceChildren(el('section','kit-card read-done',el('h2','',name),el('div','qr-sum',...[[r.wpm,T('слов в минуту','минутына сөз')],[r.errors,T('ошибок','қате')],[r.accuracy+'%',T('точность','дәлдігі')]].map(([a,b])=>el('div','',el('b','',String(a)),el('span','',b)))),
      el('p','kit-lead',before&&r.wpm>before.wpm?T('Стало быстрее на ','Жылдамдығы артты: +')+(r.wpm-before.wpm)+T(' сл/мин',' сөз/мин'):r.wpm>=state.goal?T('Цель достигнута.','Мақсат орындалды.'):T('До цели: ','Мақсатқа дейін: ')+(state.goal-r.wpm)+T(' сл/мин',' сөз/мин')),
      el('div','kit-row',btn(T('Следующий ученик','Келесі оқушы'),'arrow-right',home,'main big'),btn(T('Не сохранять','Сақтамау'),'trash-alt',()=>{state.results.pop();keep();home();}))));
  }
  foot.append(go,btn(T('Назад','Артқа'),'arrow-left',home));
  host.replaceChildren(el('section','kit-card',el('div','kit-row kit-between',el('h2','',name),clock),lead,text,foot));
}
home();
