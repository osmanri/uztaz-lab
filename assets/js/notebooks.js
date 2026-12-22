import {T,el,icon,btn,field,input,choice,load,save,printSheet,esc,copy} from './kit.js?v=1';
import {area,names,namesField,lines} from './more.js?v=1';
import {common} from './notebooks-model.js?v=1';
const KEY='ul_notebooks',host=document.getElementById('app');
const SETS={math:T('Вычисления\nПорядок действий\nЗапись условия\nЕдиницы измерения\nНет проверки или ответа\nЧертёж','Есептеу\nАмалдар реті\nШартын жазу\nӨлшем бірліктері\nТексеру немесе жауап жоқ\nСызба'),lang:T('Безударная гласная\nОкончания\nЗнаки препинания\nСлитно или раздельно\nПропуск буквы\nПорядок слов','Дауысты дыбыс\nҚосымшалар\nТыныс белгілері\nБірге немесе бөлек\nӘріп қалдыру\nСөз тәртібі'),any:T('Ошибка в понятии\nНет объяснения\nНевнимательность\nНе закончено\nОформление','Ұғымдағы қате\nТүсіндірме жоқ\nЗейінсіздік\nАяқталмаған\nРәсімдеу')};
const state={title:'',kinds:SETS.math,marks:{},plus:{},at:0,...load(KEY,{})};const keep=()=>save(KEY,state);
const kinds=()=>lines(state.kinds).slice(0,12);
function draw(){
  const all=names(),setup=el('details','kit-card',el('summary','',icon('cog'),el('b','',T('Класс и виды ошибок','Сынып және қате түрлері'))),
    field(T('Работа','Жұмыс'),Object.assign(input(state.title,{maxLength:80,placeholder:T('Диктант, 12 декабря','Диктант, 12 желтоқсан')}),{oninput(){state.title=this.value;keep();}})),
    field(T('Готовый набор','Дайын жинақ'),choice([['',T('Выберите','Таңдаңыз')],['math',T('Математика','Математика')],['lang',T('Язык','Тіл')],['any',T('Любой предмет','Кез келген пән')]],'',v=>{if(v){state.kinds=SETS[v];keep();draw();host.querySelector('details').open=true;}})),
    field(T('Виды ошибок, каждый с новой строки','Қате түрлері, әрқайсысы жаңа жолдан'),Object.assign(area(state.kinds,{rows:6,maxLength:600}),{onchange(){state.kinds=this.value;keep();draw();host.querySelector('details').open=true;}})),namesField(()=>{clearTimeout(draw.t);draw.t=setTimeout(card,400);}));
  setup.open=!all.length;const one=el('div','kit-app');host.replaceChildren(one,setup);
  function card(){
    const all=names();one.replaceChildren();if(!all.length) return;
    state.at=Math.min(state.at,all.length-1);const n=all[state.at],m=state.marks[n]??={},grid=el('div','note-grid');
    for(const k of kinds()){
      const b=btn(k,'',()=>{m[k]=(m[k]||0)+1;keep();num.textContent=m[k];b.dataset.on='';}),num=el('b','',m[k]?String(m[k]):''),less=btn('−','',()=>{if(m[k]){m[k]--;if(!m[k]) delete m[k];keep();num.textContent=m[k]||'';b.toggleAttribute('data-on',!!m[k]);}},'note-less');
      less.setAttribute('aria-label',T('Убрать: ','Азайту: ')+k);b.append(num);b.toggleAttribute('data-on',!!m[k]);grid.append(el('div','note-kind',b,less));
    }
    const good=input(state.plus[n]||'',{maxLength:120,placeholder:T('Аккуратная запись, верный ход решения','Ұқыпты жазылған, шешу жолы дұрыс')});good.oninput=()=>{state.plus[n]=good.value;keep();};
    const go=d=>{state.at=(state.at+d+all.length)%all.length;keep();card();};
    one.append(el('section','kit-card',el('div','kit-row kit-between',el('h2','',n),el('span','kit-note',(state.at+1)+' / '+all.length)),grid,field(T('Что получилось хорошо','Не жақсы шықты'),good),el('div','kit-row',btn(T('Назад','Артқа'),'arrow-left',()=>go(-1)),btn(T('Следующая тетрадь','Келесі дәптер'),'arrow-right',()=>go(1),'main big'))));
    const top=common(Object.fromEntries(all.map(x=>[x,state.marks[x]||{}])),kinds()),sum=el('section','kit-card',el('h2','',T('Итог по классу','Сынып қорытындысы')));
    if(!top.length) sum.append(el('p','kit-note',T('Нажимайте на вид ошибки, когда встречаете её в тетради. Здесь появится, что объяснить всем, а что отдельным ученикам.','Дәптерден қате көргенде түрін басыңыз. Мұнда бәріне нені, жеке оқушыларға нені түсіндіру керегі шығады.')));
    for(const x of top) sum.append(el('div','note-top',el('b','',x.k),el('span','',x.who.length+T(' уч.',' оқушы')),el('div','note-bar'),el('small','',x.who.length*2>=all.length?T('Разобрать со всем классом','Бүкіл сыныппен талдау'):x.who.join(', '))));
    sum.querySelectorAll('.note-bar').forEach((b,i)=>b.style.setProperty('--w',Math.round(top[i].who.length*100/all.length)+'%'));
    if(top.length||Object.values(state.plus).some(Boolean)) sum.append(el('div','kit-row',btn(T('Печать полосок в тетради','Дәптерге жапсыратын парақша'),'print',()=>strips(all),'main'),btn(T('Новая работа','Жаңа жұмыс'),'redo',()=>{if(confirm(T('Начать новую работу? Отметки этой удалятся.','Жаңа жұмысты бастау керек пе? Бұл белгілер өшеді.'))){state.marks={};state.plus={};state.at=0;keep();draw();}})));
    one.append(sum);
  }
  card();
}
function strips(all){
  printSheet(all.map(n=>{const m=kinds().filter(k=>state.marks[n]?.[k]);return m.length||state.plus[n]?`<section><b>${esc(n)}</b><i>${esc(state.title)}</i>${state.plus[n]?`<p>+ ${esc(state.plus[n])}</p>`:''}${m.length?`<p>${T('Проверь себя','Өзіңді тексер')}: ${m.map(k=>`${esc(k)} (${state.marks[n][k]})`).join('; ')}</p><p>${T('Исправь одну ошибку и объясни правило','Бір қатені түзетіп, ережесін түсіндір')}: ______________________________</p>`:''}</section>`:'';}).join(''),'@page{size:A4;margin:10mm}section{break-inside:avoid;padding:4mm 0;border-bottom:1px dashed #777}i{float:right;font-style:normal;color:#444}p{margin:1.5mm 0}');
}
draw();
