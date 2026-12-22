import {T,el,icon,btn,field,input,load,save,printSheet,esc,copy} from './kit.js?v=1';
import {area} from './more.js?v=1';
import {numbers,calc,make,NAMES,pretty} from './variants-model.js?v=1';
const KEY='ul_variants',host=document.getElementById('app');
const fresh=()=>({text:'',formula:'',rules:[]});
let state={count:25,title:'',tasks:[fresh()],...load(KEY,{})};
const keep=()=>save(KEY,state);
const task=t=>({text:t.text,formula:t.formula,nums:numbers(t.text).map((n,i)=>({...n,...(t.rules[i]?.v===n.v?t.rules[i]:{})}))});
let made=null;
function draw(){
  made=null;
  const top=el('section','kit-card',el('div','kit-grid',
    field(T('Название работы','Жұмыс атауы'),Object.assign(input(state.title,{maxLength:100,placeholder:T('Самостоятельная работа, 5 класс','Өзіндік жұмыс, 5-сынып')}),{oninput(){state.title=this.value;keep();}})),
    field(T('Сколько вариантов','Нұсқа саны'),Object.assign(input(state.count,{type:'number',min:2,max:40,inputMode:'numeric'}),{onchange(){state.count=Math.min(40,Math.max(2,Math.round(+this.value)||25));this.value=state.count;keep();}}))));
  const list=el('div','kit-app');
  state.tasks.forEach((t,i)=>list.append(one(t,i)));
  const out=el('section','kit-card');out.hidden=true;
  host.replaceChildren(top,list,el('div','kit-row',state.tasks.length<8&&btn(T('Ещё задача','Тағы есеп'),'plus',()=>{state.tasks.push(fresh());keep();draw();}),btn(T('Пример','Үлгі'),'magic',()=>{
    if(state.tasks.some(t=>t.text.trim())&&!confirm(T('Заменить задачи примером?','Есептерді үлгімен ауыстыру керек пе?'))) return;
    state.tasks=[{text:T('В 6 коробках по 12 карандашей. Сколько всего карандашей?','6 қорапта 12 қарындаштан бар. Барлығы неше қарындаш?'),formula:'A*B',rules:[]},{text:T('Поезд проехал 240 км за 3 часа. Найдите скорость.','Пойыз 3 сағатта 240 км жүрді. Жылдамдығын табыңыз.'),formula:T('A/B','B/A'),rules:[]}];keep();draw();})),
    btn(T('Сделать варианты','Нұсқаларды жасау'),'random',()=>go(out),'main big'),out);
}
function one(t,i){
  const a=area(t.text,{rows:2,maxLength:600,placeholder:T('Напишите обычную задачу: В 6 коробках по 12 карандашей…','Кәдімгі есепті жазыңыз: 6 қорапта 12 қарындаштан…')}),nums=el('div','var-nums'),box=el('section','kit-card');
  const f=input(t.formula,{maxLength:60,placeholder:'A * B',autocapitalize:'characters'}),check=el('p','kit-note');
  const verify=()=>{
    const k=task(t),v=calc(t.formula,k.nums.map(n=>n.v));
    check.className=t.formula&&v===null?'kit-bad':'kit-note';
    check.textContent=!t.formula?T('Без формулы ответы не печатаются.','Формуласыз жауаптар басылмайды.'):v===null?T('Формула не читается. Используйте буквы чисел и знаки + − × ÷ ( ).','Формула түсініксіз. Сандардың әріптерін және + − × ÷ ( ) белгілерін қолданыңыз.'):T('Для вашей задачи ответ: ','Сіздің есептің жауабы: ')+pretty(v);
  };
  const add=s=>{t.formula=(t.formula+s).slice(0,60);f.value=t.formula;keep();verify();};
  function rules(){
    const k=task(t);nums.replaceChildren();
    if(!k.nums.length){nums.append(el('p','kit-note',t.text.trim()?T('В задаче нет чисел. Впишите их цифрами.','Есепте сан жоқ. Цифрмен жазыңыз.'):T('Сайт сам найдёт числа и будет менять их в каждом варианте.','Сайт сандарды өзі тауып, әр нұсқада өзгертеді.')));return;}
    k.nums.forEach((n,j)=>{
      const set=(key,v)=>{t.rules[j]={v:n.v,from:n.from,to:n.to,fixed:!!n.fixed,...(t.rules[j]?.v===n.v?t.rules[j]:{}),[key]:v};keep();};
      const num=key=>{const x=input(n[key],{type:'number',step:n.step,min:0,inputMode:'decimal'});x.setAttribute('aria-label',NAMES[j]+' '+(key==='from'?T('от','бастап'):T('до','дейін')));x.disabled=!!n.fixed;x.onchange=()=>{const v=+x.value;if(Number.isFinite(v)&&v>=0){set(key,v);const r=t.rules[j];if(r.from>r.to){[r.from,r.to]=[r.to,r.from];keep();}rules();}};return x;};
      const fix=input('',{type:'checkbox',checked:!!n.fixed});fix.onchange=()=>{set('fixed',fix.checked);rules();};
      nums.append(el('div','var-num',btn(NAMES[j]+' = '+pretty(n.v),'',()=>add(NAMES[j]),'var-letter'),el('span','',T('от','')),num('from'),el('span','',T('до','–')),num('to'),el('label','kit-check',fix,el('span','',T('не менять','өзгертпеу')))));
    });
  }
  a.oninput=()=>{t.text=a.value;keep();rules();verify();};
  f.oninput=()=>{t.formula=f.value;keep();verify();};
  const pad=el('div','kit-row var-pad',...['+','−','×','÷','(',')'].map(s=>btn(s,'',()=>add(s))),btn(T('Стереть','Өшіру'),'',()=>{t.formula='';f.value='';keep();verify();}));
  box.append(el('div','kit-row kit-between',el('h2','',T('Задача ','Есеп ')+(i+1)),state.tasks.length>1&&btn(T('Удалить','Өшіру'),'trash-alt',()=>{if(!t.text.trim()||confirm(T('Удалить задачу?','Есепті өшіру керек пе?'))){state.tasks.splice(i,1);keep();draw();}})),a,nums,
    field(T('Как найти ответ (нажимайте на числа и знаки)','Жауабы қалай табылады (сандар мен белгілерді басыңыз)'),f),pad,check);
  a.setAttribute('aria-label',T('Текст задачи ','Есеп мәтіні ')+(i+1));
  rules();verify();return box;
}
function go(out){
  const tasks=state.tasks.map(task).filter(t=>t.text.trim());
  out.hidden=false;
  if(!tasks.length){out.replaceChildren(el('p','kit-bad',T('Сначала напишите задачу.','Алдымен есеп жазыңыз.')));return;}
  const sets=tasks.map(t=>make(t,state.count)),short=sets.findIndex(s=>s.list.length<state.count);
  if(short>=0){out.replaceChildren(el('p','kit-bad',T('Задача ','Есеп ')+(short+1)+T(': не получается подобрать числа. Расширьте границы или проверьте формулу.',': сандар табылмады. Шекараны кеңейтіңіз немесе формуланы тексеріңіз.')));return;}
  made=Array.from({length:state.count},(_,i)=>sets.map(s=>s.list[i]));
  const repeat=sets.some(s=>!s.unique),answers=tasks.some(t=>t.formula);
  const sheet=()=>printSheet(made.map((v,i)=>`<section><b>${esc(state.title||T('Самостоятельная работа','Өзіндік жұмыс'))}</b><span>${T('Вариант','Нұсқа')} ${i+1}</span><p class="n">${T('Имя','Аты')}: ____________________</p><ol>${v.map(x=>`<li>${esc(x.text)}</li>`).join('')}</ol></section>`).join(''),'@page{size:A4;margin:10mm}section{break-inside:avoid;padding:5mm 0 7mm;border-bottom:1px dashed #777}section span{float:right}.n{margin:2mm 0}ol{margin:0;padding-left:6mm}li{margin:2mm 0 9mm}');
  const key=()=>printSheet(`<h2>${T('Ответы для учителя','Мұғалімге арналған жауаптар')}. ${esc(state.title)}</h2><table><tr><th>${T('Вариант','Нұсқа')}</th>${tasks.map((_,i)=>`<th>№ ${i+1}</th>`).join('')}</tr>${made.map((v,i)=>`<tr><td>${i+1}</td>${v.map(x=>`<td>${esc(x.answer)}</td>`).join('')}</tr>`).join('')}</table>`,'@page{size:A4;margin:14mm}table{border-collapse:collapse}td,th{border:1px solid #666;padding:1.5mm 5mm;text-align:center}');
  const c=btn(T('Скопировать ответы','Жауаптарды көшіру'),'copy',()=>copy(made.map((v,i)=>[i+1,...v.map(x=>x.answer)].join('\t')).join('\n'),c));
  out.replaceChildren(el('h2','',T('Готово: ','Дайын: ')+state.count+T(' вариантов',' нұсқа')),repeat?el('p','kit-note',T('Чисел не хватило, часть вариантов повторяется. Расширьте границы.','Сандар жетпеді, кей нұсқа қайталанады. Шекараны кеңейтіңіз.')):'',
    el('div','kit-row',btn(T('Печать для класса','Сыныпқа басып шығару'),'print',sheet,'main'),answers&&btn(T('Печать ответов','Жауаптарды басып шығару'),'key',key),answers&&c),
    ...made.slice(0,3).map((v,i)=>el('div','var-view',el('b','',T('Вариант ','Нұсқа ')+(i+1)),el('ol','',...v.map(x=>el('li','',x.text,x.answer?el('em','',' → '+x.answer):'')))))); 
  out.scrollIntoView({block:'nearest'});
}
draw();
