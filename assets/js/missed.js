import {T,KK,el,icon,btn,field,input,load,save,copy,whatsapp,printSheet,esc} from './kit.js?v=1';
import {area,names,namesField,today} from './more.js?v=1';
import {owed,people,letter} from './missed-model.js?v=1';
const KEY='ul_missed',host=document.getElementById('app');
const state={lessons:[],subject:'',...load(KEY,{})};const keep=()=>save(KEY,state);
const say=d=>new Date(d+'T12:00:00').toLocaleDateString(KK?'kk-KZ':'ru-RU',{day:'numeric',month:'long'});
function draw(){
  const list=el('details','kit-card',el('summary','',icon('users'),el('b','',T('Список класса','Сынып тізімі'))),namesField(()=>who()));list.open=!names().length;
  const f={day:input(today(),{type:'date'}),subject:input(state.subject,{maxLength:60,placeholder:T('Математика, 5А','Математика, 5А')}),topic:input('',{maxLength:160}),work:area('',{rows:2,maxLength:500,placeholder:T('Учебник, стр. 48, № 3–5','Оқулық, 48-бет, № 3–5')}),home:area('',{rows:2,maxLength:500})},away=new Set(),chips=el('div','read-who'),bad=el('p','kit-bad');bad.hidden=true;
  function who(){chips.replaceChildren(...names().map(n=>{const b=btn(n,'',()=>{away.has(n)?away.delete(n):away.add(n);b.setAttribute('aria-pressed',String(away.has(n)));},'read-name');b.setAttribute('aria-pressed',String(away.has(n)));return b;}));if(!names().length) chips.append(el('p','kit-note',T('Сначала внесите список класса.','Алдымен сынып тізімін енгізіңіз.')));}
  who();
  const form=el('section','kit-card',el('h2','',T('Кого не было на уроке?','Сабақта кім болмады?')),chips,el('div','kit-grid',field(T('День','Күні'),f.day),field(T('Предмет','Пән'),f.subject),field(T('Тема','Тақырып'),f.topic)),field(T('Что делали в классе','Сыныпта не істедік'),f.work),field(T('Задание на дом','Үй тапсырмасы'),f.home),bad,
    btn(T('Записать','Жазып қою'),'check',()=>{
      const fail=!away.size?T('Нажмите на имена тех, кого не было.','Болмағандардың атын басыңыз.'):!f.topic.value.trim()?T('Напишите тему.','Тақырыпты жазыңыз.'):'';
      if(fail){bad.hidden=false;bad.textContent=fail;return;}
      state.subject=f.subject.value.trim();state.lessons.push({day:f.day.value||today(),subject:state.subject,topic:f.topic.value.trim(),work:f.work.value.trim(),home:f.home.value.trim(),away:[...away],given:[]});state.lessons=state.lessons.slice(-400);
      if(keep()) draw();else{state.lessons.pop();bad.hidden=false;bad.textContent=T('Память браузера заполнена, запись не сохранена.','Браузер жады толған, жазба сақталмады.');}
    },'main big'));
  const ill=people(state.lessons),out=el('section','kit-card',el('h2','',T('Нужно догнать: ','Толықтыруы керек: ')+ill.length));out.hidden=!ill.length;
  for(const n of ill){
    const l=owed(state.lessons,n),text=letter(n,l,KK,say),c=btn(T('Скопировать','Көшіру'),'copy',()=>copy(text,c));
    out.append(el('details','miss-one',el('summary','',el('b','',n),el('small','',T('уроков: ','сабақ: ')+l.length)),el('p','miss-text',text),el('div','kit-row',whatsapp(text),c,btn(T('Передано','Берілді'),'check',()=>{for(const x of l) x.given.push(n);state.lessons=state.lessons.filter(x=>x.away.some(a=>!x.given.includes(a)));keep();draw();}))));
  }
  if(ill.length) out.append(btn(T('Печать листков для всех','Бәріне парақ басып шығару'),'print',()=>printSheet(ill.map(n=>`<section>${esc(letter(n,owed(state.lessons,n),KK,say))}</section>`).join(''),'@page{size:A4;margin:12mm}section{white-space:pre-line;break-inside:avoid;padding:6mm 0;border-bottom:1px dashed #777}')));
  host.replaceChildren(out,form,list);
}
draw();
