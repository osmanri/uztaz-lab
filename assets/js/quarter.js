import {T,el,icon,btn,field,input,choice,load,save,copy,sheet} from './kit.js?v=1';
import {quarter,summary,primaryMax} from './quarter-model.js?v=1';
const KEY='ul_quarter',host=document.getElementById('app');
const base={kind:'senior',grade:4,works:2,max:[20,20,20],final:30,rows:[],subject:'',cls:''};
let state={...base,...load(KEY,{})};
if(!Array.isArray(state.rows)) state.rows=[];
const keep=()=>save(KEY,state);
const primary=()=>state.kind==='primary';
const work=()=>primary()?T('Промежуточное','Аралық'):T('СОР','БЖБ');
const last=()=>T('СОЧ','ТЖБ');
let grid,box,line;

function draw(){
  const kinds=el('div','kit-tabs');kinds.setAttribute('role','group');kinds.setAttribute('aria-label',T('Классы','Сыныптар'));
  for(const [k,text] of [['primary',T('2–4 классы','2–4 сынып')],['senior',T('5–11 классы','5–11 сынып')],['half',T('1 час в неделю','Аптасына 1 сағат')]]){
    const b=btn(text,'',()=>{state.kind=k;keep();draw();});b.setAttribute('aria-pressed',String(state.kind===k));kinds.append(b);
  }
  const num=(get,set,min,max)=>{const i=input(get(),{type:'number',min,max,inputMode:'numeric'});i.onchange=()=>{const v=Math.round(+i.value);if(v>=min&&v<=max) set(v);else i.value=get();keep();draw();};return i;};
  const set=el('div','kit-grid');
  if(primary()) set.append(field(T('Класс','Сынып'),choice([[2,2],[3,3],[4,4]],state.grade,v=>{state.grade=+v;keep();draw();}),T('Максимум за работу: ','Бір жұмыстың ең жоғары балы: ')+primaryMax[state.grade]));
  set.append(field(primary()?T('Сколько промежуточных работ','Аралық жұмыс саны'):T('Сколько СОР за четверть','Тоқсандағы БЖБ саны'),choice((primary()?[1,2,3,4]:state.kind==='half'?[1,2]:[1,2,3]).map(n=>[n,n]),works(),v=>{state.works=+v;keep();draw();})));
  if(!primary()){
    for(let i=0;i<works();i++) set.append(field(T('СОР ','БЖБ ')+(i+1)+T(', максимум',', ең жоғары балл'),num(()=>state.max[i],v=>state.max[i]=v,7,20)));
    if(state.kind==='senior') set.append(field(T('СОЧ, максимум','ТЖБ, ең жоғары балл'),num(()=>state.final,v=>state.final=v,5,100)));
  }
  const cols=[{label:T('Ученик','Оқушы'),text:true,cls:'kit-name'},{label:T('Формативное, 1–10','Формативтік, 1–10'),text:true,cls:'kit-fo'}];
  for(let i=0;i<works();i++) cols.push({label:work()+' '+(i+1),head:work()+' '+(i+1)+' /'+max(i)});
  if(state.kind==='senior') cols.push({label:last(),head:last()+' /'+state.final});
  grid=sheet({cols,rows:state.rows,onChange:()=>{keep();count();},output:[{label:'%'},{label:T('Оценка','Баға')},{label:state.kind==='senior'?T('Нужно на СОЧ','ТЖБ-дан керек'):T('Нужно ещё','Тағы керек'),cls:'kit-need'}]});
  box=el('div','qr-sum');line=el('p','kit-note');
  const out=btn(T('Скопировать для Excel','Excel үшін көшіру'),'copy',()=>copy(tsv(),out));
  host.replaceChildren(
    el('section','kit-card',kinds,set),
    el('section','kit-card',el('p','kit-note',T('Вставьте столбцы из Excel или впишите сами. Формативное: средний балл «8,5» или баллы подряд «8 9 7». Пустая клетка работы значит «ещё впереди».','Excel бағандарын көшіріңіз немесе өзіңіз жазыңыз. Формативтік: орташа балл «8,5» немесе қатарынан «8 9 7». Бос ұяшық «әлі алда» дегенді білдіреді.')),grid.box,box,
      el('div','kit-row',out,btn(T('Сообщения родителям','Ата-аналарға хабарлама'),'envelope',parents),btn(T('Пример','Үлгі'),'magic',sample),btn(T('Очистить','Тазалау'),'trash-alt',()=>{if(confirm(T('Удалить всех учеников из таблицы?','Кестедегі барлық оқушыны өшіру керек пе?'))){state.rows=[];keep();draw();}})),line),
    rules());
  count();
}
const works=()=>Math.min(state.works,primary()?4:state.kind==='half'?2:3);
const max=i=>primary()?primaryMax[state.grade]:state.max[i];
function calc(r=[]){
  return quarter({kind:state.kind,fo:r[1],works:Array.from({length:works()},(_,i)=>({raw:r[2+i],max:max(i)})),final:state.kind==='senior'?{raw:r[2+works()],max:state.final}:null});
}
function needText(q){
  if(q.wait==='fo') return T('Нужен формативный балл','Формативтік балл керек');
  if(q.wait==='works') return T('Сначала внесите СОР','Алдымен БЖБ балын енгізіңіз');
  if(!q.need) return '';
  const what=q.open==='final'?last():q.left>1?T('за оставшиеся работы','қалған жұмыстарға'):T('за последнюю работу','соңғы жұмысқа');
  const box=el('span','qr-need');box.title=what+', '+T('максимум ','ең жоғарысы ')+q.top;
  for(const m of [5,4,3]) if(q.need[m]!==null) box.append(el('span','','«'+m+'» ',el('b','',q.need[m]===0?T('уже есть','бар'):String(q.need[m]))));
  if(!box.childNodes.length) box.append(T('«3» уже не получится, нужна помощь','«3» шықпайды, көмек керек'));
  return box;
}
function count(){
  const all=[];
  state.rows.forEach((r,i)=>{
    const q=calc(r);all.push(q);
    for(let c=1;c<=2+works();c++) grid.bad(i,c,q.error===c-1);
    grid.set(i,0,q.percent!==undefined?String(q.percent):'');
    grid.set(i,1,q.mark?String(q.mark):'',q.mark?'m'+q.mark:'');
    grid.set(i,2,q.error!==undefined?T('Проверьте балл','Балды тексеріңіз'):q.empty?'':needText(q),q.error!==undefined?'bad':'');
  });
  const s=summary(all);box.replaceChildren();
  if(s) for(const [k,v] of [[T('Качество','Сапа'),s.quality+'%'],[T('Успеваемость','Үлгерім'),s.passed+'%'],['«5»',s[5]],['«4»',s[4]],['«3»',s[3]],['«2»',s[2]]]) box.append(el('div','',el('b','',String(v)),el('span','',k)));
  const near=all.map((q,i)=>({q,i})).filter(({q})=>q.exact!==undefined&&[40,65,85].some(b=>q.percent<b&&q.percent>=b-2)).map(({i})=>state.rows[i][0]||'№ '+(i+1));
  line.textContent=near.length?T('Не хватило 1–2% до следующей оценки: ','Келесі бағаға 1–2% жетпеді: ')+near.join(', '):'';
}
function tsv(){
  const head=[T('Ученик','Оқушы'),T('Формативное','Формативтік'),...Array.from({length:works()},(_,i)=>work()+' '+(i+1)),...(state.kind==='senior'?[last()]:[]),'%',T('Оценка','Баға')];
  return [head,...state.rows.filter(r=>r?.some(Boolean)).map(r=>{const q=calc(r);return [...Array.from({length:head.length-2},(_,i)=>r[i]||''),q.percent??'',q.mark??''];})].map(r=>r.join('\t')).join('\n');
}
function sample(){
  if(state.rows.some(r=>r?.some(Boolean))&&!confirm(T('Заменить таблицу примером?','Кестені үлгімен ауыстыру керек пе?'))) return;
  const names=[T('Ученик 1','1-оқушы'),T('Ученик 2','2-оқушы'),T('Ученик 3','3-оқушы'),T('Ученик 4','4-оқушы')],fo=['9 10 9','8,5','6 7 5','8'],part=[.95,.8,.45,.7];
  state.rows=names.map((n,i)=>[n,fo[i],...Array.from({length:works()},(_,k)=>k===works()-1&&state.kind!=='senior'&&i>1?'':String(Math.round(max(k)*part[i]))),...(state.kind==='senior'?[i>1?'':String(Math.round(state.final*part[i]))]:[])]);
  keep();draw();
}
function parents(){
  const rows=state.rows.filter(r=>r?.[0]?.trim()).map(r=>{const q=calc(r);return {name:r[0].trim(),percent:q.percent,mark:q.mark,need:q.need,open:q.open,top:q.top};}).filter(r=>r.mark||r.need);
  if(!rows.length){line.textContent=T('Впишите имена и баллы, тогда появятся сообщения.','Аты-жөні мен балдарды енгізіңіз, сонда хабарламалар шығады.');return;}
  window.ULPrivate.session.setItem('ul_toParents',JSON.stringify({from:'quarter',kind:state.kind,rows}));
  location.href='/parents';
}
function rules(){
  const d=el('details','kit-card',el('summary','',icon('book-open'),el('b','',T('Как считается','Қалай есептеледі'))));
  const ul=el('ul','kit-list');
  for(const t of [T('2–4 классы: (формативное % + промежуточное %) ÷ 2. За урок от 1 до 10 баллов, за работу максимум 12, 14 или 16 баллов во 2, 3 и 4 классе.','2–4 сынып: (формативтік % + аралық %) ÷ 2. Сабаққа 1–10 балл, бір жұмысқа 2, 3, 4-сыныпта ең көбі 12, 14, 16 балл.'),
    T('5–11 классы: формативное 25% + СОР 25% + СОЧ 50%.','5–11 сынып: формативтік 25% + БЖБ 25% + ТЖБ 50%.'),
    T('Оценка: «3» от 40%, «4» от 65%, «5» от 85%.','Баға: «3» 40%-дан, «4» 65%-дан, «5» 85%-дан.'),
    T('1 час в неделю: оценка за полугодие по формативному и СОР. Доли в приказе не указаны, здесь поровну: сверьте со своей школой.','Аптасына 1 сағат: жартыжылдық баға формативтік пен БЖБ бойынша. Үлестері бұйрықта көрсетілмеген, мұнда тең алынған: мектебіңізбен нақтылаңыз.'),
    T('Процент округляется до целого. Оценка в электронном журнале главнее этого расчёта.','Пайыз бүтін санға дейін дөңгелектеледі. Электрондық журналдағы баға осы есептен басым.')]) ul.append(el('li','',t));
  const a=el('a','',T('Приказ № 125 в редакции от 16.09.2026','№ 125 бұйрық, 16.09.2026 редакциясы'));a.href=T('https://adilet.zan.kz/rus/docs/V080005191_','https://adilet.zan.kz/kaz/docs/V080005191_');a.target='_blank';a.rel='noopener';
  d.append(ul,el('p','',a));return d;
}
draw();
