// Offset-based replacement leaves all unselected bytes, numbering and line breaks intact.
export function fragments(text){
  const out=[];
  for(const m of text.matchAll(/[^\r\n]+/g)){
    const line=m[0],plain=line.trim().replace(/^[#*\s]+/,'');
    if(/^(?:ответы(?:\s+учителю)?|для учителя|ключ(?:и)?|схема оценивания|правильные ответы|мұғалімге|жауаптар(?:ы)?|кілт)(?=$|[\s.:—–-])/iu.test(plain))break;
    if(/^\s*(?:#|@@|\||Сделано в «Ұстаз Лаб»|(?:Итого|Всего|Барлығы|Жалпы балл)\s*[:—–-])/iu.test(line))continue;
    const skip=/^\s*(?:(?:\d+[.)]|[-*•])\s+)?/.exec(line)[0].length,body=line.slice(skip).trimEnd();
    if(body.length<2||body.length>1800||/(?:ответ|жауап|ключ|кілт)\s*:/iu.test(body))continue;
    const at=m.index+skip;out.push({start:at,end:at+body.length,text:body});if(out.length>=60)break;
  }
  return out;
}
export const replaceOne=(source,range,value)=>source.slice(0,range.start)+value+source.slice(range.end);

// Editor is deliberately local until Send. An unaccepted candidate is never saved or exported.
export function attachFragment(host,{getText,context,lang,materialLang=lang,apply,scopeOK=()=>true,quota=()=>{}}){
  if(!host)return;
  const tr=(ru,kk)=>lang()==='kk'?kk:ru,elm=(tag,s)=>{const e=document.createElement(tag);if(s)e.textContent=s;return e;};
  host.replaceChildren();host.hidden=false;host.classList.add('f08-fragment');host.setAttribute('data-noi18n','');
  const detail=elm('details'),title=elm('summary',tr('Изменить одно задание','Бір тапсырманы өзгерту')),box=elm('div');
  const notice=elm('p');notice.setAttribute('role','status');detail.append(title,box);host.append(detail,notice);let dispose=()=>{};
  detail.ontoggle=()=>{
    if(!detail.open||!host.isConnected)return;
    if(box.childElementCount)return;
    notice.textContent='';const before=getText(),ctx=context(),lg=materialLang()==='kk'?'kk':'ru',list=fragments(before),st=elm('p');st.setAttribute('role','status');
    if(!list.length){box.append(elm('p',tr('Не найдено отдельной строки задания. Используйте обычный редактор.','Бөлек тапсырма жолы табылмады. Кәдімгі редакторды пайдаланыңыз.')));return;}
    let run=null,version=0,backoff=0;
    const current=()=>host.isConnected&&context()===ctx&&getText()===before&&scopeOK();
    const l=(label,el)=>{const x=elm('label',label);x.append(el);return x;};
    const pick=elm('select'),src=elm('textarea'),ask=elm('textarea'),candidate=elm('textarea');src.readOnly=true;
    src.rows=candidate.rows=3;ask.rows=2;ask.maxLength=380;candidate.maxLength=1800;
    for(const [i,r] of list.entries())pick.add(new Option((i+1)+'. '+r.text.slice(0,90),String(i)));
    const button=(label,act)=>{const b=elm('button',label);b.type='button';b.className='ai-btn';b.onclick=act;return b;};
    const hint=elm('p',tr('Один запрос по обычному бесплатному лимиту. В ИИ уйдут только строка ниже, ваша просьба и язык. Ключ, другие задания и данные класса не добавляются. Убедитесь, что строка предназначена ученику. Не вводите личные данные.','Қалыпты тегін шек бойынша бір сұрау. ЖИ-ге тек төмендегі жол, өтінішіңіз және тіл жіберіледі. Кілт, басқа тапсырмалар мен сынып деректері қосылмайды. Жолдың оқушыға арналғанын тексеріңіз. Жеке дерек жазбаңыз.'));
    function changed(){st.textContent=tr('Материал или класс изменился. Вернитесь к исходному контексту; ваши поля здесь не изменены.','Материал не сынып өзгерді. Бастапқы контекстке оралыңыз; мұндағы өрістер сақталды.');}
    function stop(){version++;run?.abort();run=null;sync();}
    function sync(){send.disabled=!!run||Date.now()<backoff;pick.disabled=!!run;accept.disabled=!!run||!candidate.value.trim()||candidate.value===src.value;}
    function select(){src.value=list[Number(pick.value)].text;candidate.value=src.value;st.textContent='';sync();}
    async function request(){
      if(run||Date.now()<backoff)return;
      if(!current())return changed();
      const note=ask.value.trim(),part=list[Number(pick.value)];if(!note){ask.focus();return;}
      if(!navigator.onLine){st.textContent=tr('Нет сети. Исправьте вариант вручную ниже.','Желі жоқ. Төмендегі нұсқаны қолмен түзетіңіз.');return;}
      const id=++version,ctrl=new AbortController();run=ctrl;sync();st.textContent=tr('Готовится только выбранная строка…','Тек таңдалған жол дайындалуда…');
      const startEdit=candidate.value;let timed=false;
      const timeout=setTimeout(()=>{timed=true;ctrl.abort();},45000);
      try{
        const response=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json'},signal:ctrl.signal,
          body:JSON.stringify({task:'fragment',lang:lg,source:part.text,notes:note})});
        const res=await response.json().catch(()=>({}));
        if(id!==version||!host.isConnected)return;if(typeof res.left==='number')quota(res.left);if(!current()){changed();return;}
        if(!response.ok||res.status!=='success'||typeof res.text!=='string'||!res.text.trim()||res.text.length>1800||/[\r\n]/.test(res.text.trim())){
          if(response.status===429){backoff=Date.now()+60000;setTimeout(sync,60050);}
          st.textContent=response.status===429?tr('Достигнут лимит или сервис занят. Повтора не будет. Можно редактировать вручную.','Шекке жетті немесе сервис бос емес. Сұрау қайталанбайды. Қолмен түзете аласыз.'):
            tr('Не получена целая строка. Старый текст не заменён. Исправьте вариант вручную.','Толық жол алынбады. Ескі мәтін ауыспады. Нұсқаны қолмен түзетіңіз.');return;
        }
        if(candidate.value!==startEdit){st.textContent=tr('Сохранена ваша ручная правка. Ответ ИИ её не заменил.','Қолмен енгізген өзгеріс қалды. ЖИ жауабы оны ауыстырмады.');return;}
        candidate.value=res.text.trim();st.textContent=tr('Сравните исходный текст и вариант. Пока ничего не заменено.','Бастапқы мәтін мен нұсқаны салыстырыңыз. Әзірше ештеңе ауыспады.');
      }catch{if(id===version)st.textContent=timed?tr('Время ожидания истекло. Ваш текст сохранён, автоматического повтора нет.','Күту уақыты аяқталды. Мәтін сақталды, автоматты қайталау жоқ.'):tr('Нет ответа. Можно исправить вручную.','Жауап жоқ. Қолмен түзете аласыз.');}
      finally{clearTimeout(timeout);if(id===version){run=null;sync();}}
    }
    const send=button(tr('Отправить один фрагмент','Бір үзіндіні жіберу'),request);
    const cancel=button(tr('Оставить прежнее / отменить запрос','Бұрынғысын қалдыру / сұрауды тоқтату'),()=>{const pending=!!run;stop();if(!pending)candidate.value=src.value;sync();st.textContent=tr('Оставлен исходный текст. Запрос не повторяется.','Бастапқы мәтін қалды. Сұрау қайталанбайды.');});
    const accept=button(tr('Принять только эту строку','Тек осы жолды қабылдау'),()=>{
      if(run||!current()){changed();return;}
      const v=candidate.value.trim(),range=list[Number(pick.value)];if(!v||v.length>1800||v===range.text||/[\r\n]/.test(v)||/^(?:#{1,6}|@@)/.test(v)){st.textContent=tr('Нужна одна изменённая строка без нового раздела.','Жаңа бөлімсіз бір өзгертілген жол керек.');return;}
      const next=replaceOne(before,range,v);
      if(!apply(next)){st.textContent=tr('Не применено. Проверьте структуру, контекст и возможность сохранения.','Қабылданбады. Құрылымды, контексті және сақтау мүмкіндігін тексеріңіз.');return;}
      notice.textContent=tr('Принята только выбранная строка.','Тек таңдалған жол қабылданды.');detail.open=false;box.replaceChildren();title.focus();
    });
    pick.onchange=select;candidate.oninput=sync;dispose=stop;
    for(const e of [pick,src,ask,candidate]){e.style.display='block';e.style.width='100%';}
    box.append(l(tr('Выберите одну строку','Бір жолды таңдаңыз'),pick),hint,elm('p',tr('Язык запроса: ','Сұрау тілі: ')+(lg==='kk'?'қазақша':'русский')),l(tr('Исходный фрагмент','Бастапқы үзінді'),src),
      l(tr('Что изменить','Нені өзгерту керек'),ask),send,l(tr('Вариант (можно ввести вручную без сети)','Нұсқа (желісіз қолмен енгізуге болады)'),candidate),accept,cancel,st);
    select();
  };
  return ()=>{dispose();host.replaceChildren();host.hidden=true;};
}
