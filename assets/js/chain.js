import {T,el,btn,field,input,load,save,printSheet,esc} from './kit.js?v=1';
import {area,tabs,shuffle} from './more.js?v=1';
import {pairs,chain,repeated} from './chain-model.js?v=1';
const KEY='ul_chain',host=document.getElementById('app');
const state={text:'',kind:'chain',...load(KEY,{})};const keep=()=>save(KEY,state);
const KINDS=()=>({chain:[T('Цепочка','Тізбек'),T('Каждому по карточке. Первый читает свой вопрос, отвечает тот, у кого этот ответ, и читает свой вопрос. Работает весь класс, круг замыкается на первом.','Әрқайсысына бір карточка. Бірінші оқушы сұрағын оқиды, жауабы кімде болса, сол жауап беріп, өз сұрағын оқиды. Бүкіл сынып қатысады, шеңбер біріншіге қайта келеді.')],
  domino:[T('Домино','Домино'),T('Для пары или группы. Прикладывайте вопрос к его ответу, пока не выложите круг.','Жұпқа немесе топқа. Сұрақты жауабына қосып, шеңбер құрыңыз.')],
  cut:[T('Найди пару','Жұбын тап'),T('Разрежьте и перемешайте. Ученики ищут пару: за партой или вставая и находя друг друга.','Қиып, араластырыңыз. Оқушылар жұбын партада немесе бір-бірін іздеп табады.')]});
function draw(){
  const t=area(state.text,{rows:9,maxLength:6000,placeholder:'7 × 8 = 56\n6 × 7 = 42\nкітап = книга\nH2O = вода'}),view=el('section','kit-card'),how=el('p','kit-note');
  t.oninput=()=>{state.text=t.value;keep();show();};
  function show(){
    const {rows,bad}=pairs(state.text),kind=KINDS()[state.kind],same=repeated(rows);how.textContent=kind[1];
    view.hidden=!state.text.trim();
    const list=el('div','chain-cards'),cards=order(rows);
    for(const c of cards.slice(0,6)) list.append(state.kind==='chain'?el('div','',el('small','',T('У меня','Менде')),el('b','',c.have),el('small','',T('У кого','Кімде')),el('span','',c.ask+' ?')):state.kind==='domino'?el('div','chain-dom',el('b','',c.have),el('span','',c.ask)):el('div','',el('b','',c)));
    view.replaceChildren(...[el('h2','',T('Карточек: ','Карточка: ')+cards.length),bad.length&&el('p','kit-bad',T('Не вижу пару в строке ','Жұп табылмаған жол: ')+bad.slice(0,6).join(', ')+T('. Напишите: вопрос = ответ.','. Былай жазыңыз: сұрақ = жауап.')),same.length&&el('p','kit-bad',T('Ответ повторяется, цепочка собьётся: ','Жауап қайталанады, тізбек шатасады: ')+same.slice(0,4).join(', ')),rows.length<4&&el('p','kit-note',T('Нужно хотя бы 4 пары.','Кемінде 4 жұп керек.')),list,rows.length>=4&&btn(T('Распечатать карточки','Карточкаларды басып шығару'),'print',()=>print(rows),'main big')].filter(Boolean));
  }
  const order=rows=>state.kind==='cut'?rows.flatMap(r=>[r.q,r.a]):chain(rows);
  function print(rows){
    const c=state.kind==='cut'?shuffle(order(rows)):shuffle(order(rows)),k=state.kind;
    printSheet(`<main class="${k}">${c.map(x=>k==='chain'?`<div><small>${T('У меня','Менде')}</small><b>${esc(x.have)}</b><small>${T('У кого','Кімде')}</small><span>${esc(x.ask)} ?</span></div>`:k==='domino'?`<div><b>${esc(x.have)}</b><span>${esc(x.ask)}</span></div>`:`<div><b>${esc(x)}</b></div>`).join('')}</main>${k==='cut'?'':`<section><h3>${T('Порядок для учителя','Мұғалімге арналған реті')}</h3><ol>${rows.map(r=>`<li>${esc(r.q)} = ${esc(r.a)}</li>`).join('')}</ol></section>`}`,
      '@page{size:A4;margin:10mm}main{display:grid;grid-template-columns:repeat(3,1fr)}main div{border:1px dashed #666;min-height:42mm;padding:3mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;break-inside:avoid;overflow-wrap:anywhere}b{font-size:17pt}span{font-size:14pt}small{color:#444}.domino{grid-template-columns:repeat(2,1fr)}.domino div{flex-direction:row;padding:0;min-height:30mm}.domino b,.domino span{flex:1;padding:3mm;align-self:stretch;display:grid;place-items:center}.domino b{border-right:2px solid #000}section{break-before:page}');
  }
  host.replaceChildren(el('section','kit-card',field(T('Пары: вопрос = ответ, каждая с новой строки','Жұптар: сұрақ = жауап, әрқайсысы жаңа жолдан'),t,T('Подходит любой предмет: примеры, слова и перевод, термины, даты, формулы. Можно вставить два столбца из Excel.','Кез келген пәнге жарайды: мысалдар, сөз бен аударма, терминдер, күндер, формулалар. Excel-ден екі баған қоюға болады.')),
    el('div','kit-row',btn(T('Пример','Үлгі'),'magic',()=>{if(!state.text.trim()||confirm(T('Заменить список примером?','Тізімді үлгімен ауыстыру керек пе?'))){state.text='6 × 7 = 42\n7 × 8 = 56\n9 × 6 = 54\n8 × 8 = 64\n9 × 9 = 81\n6 × 6 = 36\n7 × 9 = 63\n8 × 4 = 32';keep();draw();}}))),
    el('section','kit-card',tabs(Object.entries(KINDS()).map(([k,v])=>[k,v[0]]),state.kind,k=>{state.kind=k;keep();show();}),how),view);
  show();
}
draw();
