// Narrow, explainable structural checks. Language is a script hint, never a correctness score.
const words={один:1,одно:1,два:2,две:2,три:3,четыре:4,пять:5,бір:1,екі:2,үш:3,төрт:4,бес:5};
const req=/([0-9]{1,2}|один|одно|два|две|три|четыре|пять|бір|екі|үш|төрт|бес)\s+(?:задани[еяй]|вопрос[а-я]*|тапсырма|сұрақ)/iu;
const total=/(?:итого|всего|барлығы|жалпы(?:\s+балл)?)\s*[:—–-]?\s*(\d{1,3})(?=\s|[.,;:]|$)/iu;
const key=/^\s*#{1,3}\s*(?:ответы(?:\s+учителю)?|для учителя|ключ(?:и)?|мұғалімге(?:\s+жауаптар)?|жауаптар(?:ы)?)[\s:.*—–-]*$/imu;
const numbered=/^\s*(?:\*\*)?\d{1,2}[.)]\s+(.+)$/gmu;
export function checkScript(text,lang){
  return ['ru','kk'].includes(lang)&&!/[\p{Script=Cyrillic}]/u.test(text)&&
    (text.match(/[A-Za-z]{3,}/g)||[]).length>=4;
}
const headings={
  ru:[/^#{1,3}\s+задания\s*$/imu,/^#{1,3}\s+(?:ответы учителю|для учителя)\s*$/imu,/^(?:итого|всего)\s*[:—–-]?\s*\d/imu],
  kk:[/^#{1,3}\s+тапсырмалар\s*$/imu,/^#{1,3}\s+(?:мұғалімге(?: жауаптар)?|жауаптар)\s*$/imu,/^(?:барлығы|жалпы балл)\s*[:—–-]?\s*\d/imu]
};
function oppositeHeadings(text,lang){
  if(!Object.hasOwn(headings,lang))return false;
  const other=lang==='ru'?'kk':'ru';
  return !headings[lang].some(re=>re.test(text))&&headings[other].filter(re=>re.test(text)).length>=2;
}
export function schoolIssues(data,text){
  if(!text.trim())return ['empty'];
  if(!['test','sor'].includes(data.task))return [];
  const errors=[],match=key.exec(text),student=match?text.slice(0,match.index):text,answers=match?text.slice(match.index+match[0].length).trim():'';
  if(!answers || !/[\p{L}\d]/u.test(answers))errors.push('key');
  if(checkScript(student,data.lang))errors.push('language');
  else if(oppositeHeadings(text,data.lang))errors.push('headings');
  const count=req.exec(data.notes||''),want=count&&(Number(count[1])||words[count[1].toLowerCase()]);
  const items=[...student.matchAll(numbered)];
  if(want && want!==items.length)errors.push('count');
  const goal=total.exec(data.notes||''),stated=total.exec(text);
  const amounts=items.map(i=>/(?:\(|\[|[—–-]\s*)(\d{1,3})\s*(?:балл[а-я]*|ұпай)\s*(?:\)|\])?/iu.exec(i[1]));
  if((goal&&stated&&Number(goal[1])!==Number(stated[1])) ||
      ((goal||stated)&&amounts.length&&amounts.every(Boolean)&&amounts.reduce((s,m)=>s+Number(m[1]),0)!==Number((goal||stated)[1])))errors.push('points');
  return errors;
}
const labels={
  empty:['Ответ пуст. Добавьте материал.','Жауап бос. Материал қосыңыз.'],
  incomplete:['Ответ оборвался. Проверьте окончание и дополните текст.','Жауап үзілді. Соңын тексеріп, мәтінді толықтырыңыз.'],
  key:['Нет отдельного непустого раздела «## Ответы учителю» или «## Мұғалімге».','«## Мұғалімге» немесе «## Ответы учителю» бөлек бөлімінде жауаптар жоқ.'],
  language:['Проверьте язык текста: фрагмент полностью на латинице.','Мәтіннің тілін тексеріңіз: үзінді толығымен латын әріптерімен жазылған.'],
  headings:['Несколько заголовков на другом языке. Проверьте, намеренно ли это.','Бірнеше тақырыпша басқа тілде. Бұл әдейі жасалғанын тексеріңіз.'],
  count:['Число пронумерованных заданий отличается от указанного в запросе.','Нөмірленген тапсырмалар саны сұраудағы санға сәйкес емес.'],
  points:['Проверьте баллы: сумма заданий, заявленный итог или цель не совпадают.','Тапсырма балдары, көрсетілген қорытынды немесе мақсат сәйкес емес.'],
  blocks:['Проверьте формат: все обязательные секции @@ должны быть заполнены по одному разу.','Пішімді тексеріңіз: міндетті @@ бөлімдерінің әрқайсысы бір рет толтырылуы керек.'],
  quiz:['В разделе @@quiz нужны 4 строки: вопрос и ровно 4 варианта в каждой.','@@quiz бөлімінде 4 жол болуы керек: әр жолда бір сұрақ пен дәл 4 жауап нұсқасы.']
};
// No storage, generation, projection or export here. Keep the candidate separate from the accepted editor.
export function reviewDraft(host,{text,issues,check,accept,kk}){
  const t=(ru,k)=>kk?k:ru,el=(name,value)=>{const e=document.createElement(name);if(value)e.textContent=value;return e;};
  host.replaceChildren();host.hidden=false;host.classList.add('f07-review');host.setAttribute('data-noi18n','');
  const title=el('strong',t('Проверьте черновик до сохранения','Сақтамас бұрын нобайды тексеріңіз')),messages=el('ul');messages.setAttribute('role','status');
  const label=el('label',t('Непроверенный текст · можно исправить здесь','Тексерілмеген мәтін · осында түзетуге болады')),area=el('textarea');area.rows=6;area.style.width='100%';area.value=text;label.append(area);
  const submit=el('button',t('Проверить и принять исправление','Тексеріп, түзетуді қабылдау'));submit.type='button';submit.className='ai-btn';
  const note=el('p',t('Исходная версия не заменена. Проверяется структура, не правильность ответов.','Бастапқы нұсқа өзгерген жоқ. Тек құрылым тексеріледі, жауаптардың дұрыстығы емес.'));
  const paint=list=>messages.replaceChildren(...list.map(code=>el('li',labels[code][kk?1:0])));
  // The teacher can attest an intentional Latin example, but never override missing keys/counts/points.
  const allow=el('label'),ack=el('input');ack.type='checkbox';allow.append(ack,' '+t('Языки в этом задании выбраны намеренно','Бұл тапсырмада тілдер әдейі таңдалған'));
  function explain(list){paint(list);allow.hidden=!list.some(i=>i==='language'||i==='headings');}
  explain(issues);area.addEventListener('input',()=>{ack.checked=false;area.dataset.edited='true';});
  submit.onclick=()=>{
    const candidate=area.value.trim(),remaining=check(candidate);
    if(issues.includes('incomplete')&&candidate===text.trim())remaining.unshift('incomplete');
    if(ack.checked){for(const id of ['language','headings'])if(remaining.includes(id))remaining.splice(remaining.indexOf(id),1);}
    if(remaining.length){explain(remaining);area.focus();return;}
    host.replaceChildren();host.hidden=true;accept(candidate);
  };
  host.append(title,note,messages,label,allow,submit);
}
