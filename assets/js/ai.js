window.ULPrivate.ready.then(() => {
/* AI assistant page: sends the form to /api/ai, renders a small safe subset of markdown (headings, lists, tables). */
(function () {
  // Must match api/ai.js. The server counts per internet connection for 24 hours and reports what is left.
  var FREE_PER_DAY = 6, PRO_PER_HOUR = 60;
  var proState = '';
  var form = document.getElementById('aiForm');
  if (!form) return;
  var out = document.getElementById('aiOut');
  var empty = document.getElementById('aiEmpty');
  var tools = document.getElementById('aiTools');
  var revise = document.getElementById('aiRevise');
  var reviseText = document.getElementById('aiReviseText');
  var limitEl = document.getElementById('aiLimit');
  var btn = document.getElementById('aiGo');
  var codeInput = document.getElementById('aiCode');
  var oldAccess = document.getElementById('aiLegacy');
  var lastText = '';
  var lastData = null;
  var lastId = null;

  try { codeInput.value = window.ULPrivate.local.getItem('ai_code') || ''; } catch (e) {}
  if (oldAccess && codeInput.value.trim()) oldAccess.open = true;

  function today() { return new Date().toISOString().slice(0, 10); }
  function used() {
    try {
      var d = JSON.parse(window.ULPrivate.local.getItem('ai_used') || '{}');
      return d.day === today() ? d.n : 0;
    } catch (e) { return 0; }
  }
  function bump(left) {
    var n = typeof left === 'number' ? FREE_PER_DAY - left : used() + 1;
    try { window.ULPrivate.local.setItem('ai_used', JSON.stringify({ day: today(), n: n })); } catch (e) {}
  }
  function showLimit() {
    if (codeInput.value.trim()) {
      limitEl.removeAttribute('title');
      limitEl.textContent = proState === 'ok' ? T('Код доступа подтверждён · до ' + PRO_PER_HOUR + ' запросов в час на код','Қолжетімділік коды расталды · бір кодқа сағатына ' + PRO_PER_HOUR + ' сұрауға дейін')
        : proState === 'bad' ? T('Код доступа не найден. Проверьте код или очистите поле','Қолжетімділік коды табылмады. Кодты тексеріңіз немесе өрісті босатыңыз')
        : proState === 'offline' ? T('Код доступа не удалось проверить сейчас. Его проверят при отправке','Pro кодын қазір тексеру мүмкін болмады. Ол сұрау жіберілгенде тексеріледі')
        : T('Код доступа проверяется…','Қолжетімділік коды тексеріліп жатыр…');
      return;
    }
    var left = Math.max(0, FREE_PER_DAY - used());
    limitEl.textContent = left === 0
      ? T('Точный остаток определит сервер при следующем запросе.', 'Нақты қалдықты сервер келесі сұрауда анықтайды.')
      : T('Оценка в этом браузере: '+left+' из '+FREE_PER_DAY+' бесплатных запросов',
        'Осы браузердегі болжам: '+FREE_PER_DAY+' тегін сұраудың '+left+'-і қалды');
    limitEl.title = T('Точный остаток определяет сервер. В школьной сети запросы коллег могут уменьшать общий лимит.',
      'Нақты қалдықты сервер анықтайды. Мектеп желісінде әріптестердің сұраулары ортақ лимитті азайтуы мүмкін.');
  }
  // Pro is shown only after the server confirms the code.
  var verifyTimer;
  function verifyCode() {
    var code = codeInput.value.trim();
    proState = '';
    showLimit();
    if (!code) return;
    clearTimeout(verifyTimer);
    verifyTimer = setTimeout(function () {
      fetch('/api/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: code }) })
        .then(function (r) { return r.json(); })
        .then(function (j) { if (codeInput.value.trim() === code) { proState = j && j.valid ? 'ok' : 'bad'; showLimit(); } })
        .catch(function () { if (codeInput.value.trim() === code) { proState = 'offline'; showLimit(); } });
    }, 500);
  }
  showLimit();
  verifyCode();
  codeInput.addEventListener('input', verifyCode);

  var esc = ULLib.esc, render = ULLib.render, kv = null;

  function show(html, isError) {
    empty.hidden = true;
    out.hidden = false;
    out.className = 'ai-out' + (isError ? ' ai-err' : '');
    out.innerHTML = html;
    // a new text: the answer tabs of the previous material go away until keyView() looks at this one
    var bar = out.previousElementSibling;
    if (bar && bar.classList.contains('ul-keybar')) bar.remove();
    kv = null;
    tools.hidden = !!isError || !lastText;
    revise.hidden = !!isError || !lastText;
  }

  // Some models still answer with LaTeX: turn simple formulas into plain text
  function plainMath(t) {
    return t.replace(/\$\$?([^$\n]{1,200})\$\$?/g, function (m, f) {
      return f.replace(/\\cdot/g, '·').replace(/\\times/g, '×').replace(/\\div/g, ':').replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1)/($2)')
        .replace(/\\sqrt\{([^}]*)\}/g, '√($1)').replace(/\^2/g, '²').replace(/\^3/g, '³').replace(/\\[a-z]+/gi, '').replace(/[{}]/g, '').trim();
    });
  }

  function setOrderLink(d) {
    var msg = 'Хочу заказать готовый материал: ' + (d.subject || '') + (d.grade ? ', ' + d.grade + ' класс' : '') + ', тема: ' + (d.topic || '');
    document.getElementById('aiOrder').href = 'https://t.me/grossmate?text=' + encodeURIComponent(msg);
    document.getElementById('aiOrder').target = '_blank';
    document.getElementById('aiOrder').rel = 'noopener noreferrer';
  }

  function setBusy(on) {
    btn.disabled = on;
    btn.classList.toggle('is-busy', on);
    btn.querySelector('span').textContent = on ? 'Готовлю материал…' : 'Подготовить материал';
    document.getElementById('aiReviseGo').disabled = on;
  }

  var issue=document.getElementById('aiIssue'), correct=document.getElementById('aiCorrect'),
    local=document.getElementById('aiLocal'), reviseGo=document.getElementById('aiReviseGo');
  var active=false, deniedCode=null, cooldown=0, offlineBlock=false, needsEdit=false;
  function T(ru,kk){return window.UL_I18N?.lang==='kk'?kk:ru;}
  function locked(){return active || needsEdit || Date.now()<cooldown || (offlineBlock&&!navigator.onLine) ||
    (deniedCode!==null && codeInput.value.trim()===deniedCode);}
  function syncButtons(){btn.disabled=reviseGo.disabled=locked();}
  form.addEventListener('input',()=>{needsEdit=false;syncButtons();});
  window.addEventListener('online',syncButtons);
  document.addEventListener('visibilitychange',syncButtons);
  function recover(kind,attemptCode){
    const busy=kind==='busy',denied=kind==='denied',fields=kind==='fields';
    const text=busy?T('Сервис занят. Следующий запрос можно отправить через минуту.','Сервис бос емес. Келесі сұрауды бір минуттан кейін жіберуге болады.'):
      denied?T('Код доступа не принят. Исправьте его или очистите поле.','Кіру коды қабылданбады. Кодты түзетіңіз немесе өрісті босатыңыз.'):
      fields?T('Проверьте тему и исходный текст задания.','Тақырып пен тапсырманың бастапқы мәтінін тексеріңіз.'):
      kind==='offline'?T('Нет сети. Введённый текст остаётся в этой вкладке.','Интернет жоқ. Енгізілген мәтін осы қойындыда қалады.'):
      kind==='daily'?T('Суточный лимит исчерпан. Черновик остаётся здесь. Проверить остаток можно через минуту.','Тәуліктік шекке жеттіңіз. Нобай осы қойындыда қалады. Қалған сұрауды бір минуттан кейін тексеруге болады.'):
      kind==='hourly'?T('Часовой лимит исчерпан. Черновик остаётся здесь. Проверить остаток можно через минуту.','Сағаттық шекке жеттіңіз. Нобай осы қойындыда қалады. Қалған сұрауды бір минуттан кейін тексеруге болады.'):
      T('Сервис не ответил. Черновик остаётся здесь.','Сервистен жауап келмеді. Нобай осы қойындыда қалады.');
    if(busy||kind==='unavailable'||kind==='hourly'||kind==='daily'){
      // Avoid repeat clicks without inventing a reset time for the server's window.
      const wait=60000;cooldown=Date.now()+wait;setTimeout(syncButtons,wait+50);
    }
    if(denied)deniedCode=attemptCode;
    if(fields)needsEdit=true;
    if(kind==='offline')offlineBlock=true;
    if(lastText){show(render(lastText),false);kv=ULLib.keyView(out);}else{out.hidden=true;empty.hidden=true;}
    issue.hidden=false;document.getElementById('aiDiagnosis').textContent=text;
    correct.hidden=!(denied||fields);local.hidden=!correct.hidden;
    if(!correct.hidden){
      correct.textContent=denied?T('Проверить код','Кодты тексеру'):T('Исправить запрос','Сұрауды түзету');
      correct.onclick=()=>{if(denied && oldAccess)oldAccess.open=true;(denied?codeInput:form.querySelector('#aiSourceL:not([hidden]) textarea')||document.getElementById('aiTopic')).focus();};
    }else local.textContent=T('Открыть инструменты без ИИ в новой вкладке','ЖИ-сіз құралдарды жаңа қойындыда ашу');
    local.href='/for-teachers/app/?lang='+T('ru','kk');
    syncButtons();
  }
  const reviewArea=document.getElementById('aiReview');
  var reviewEpoch=0;
  function forgetReview(){reviewEpoch++;reviewArea.hidden=true;reviewArea.replaceChildren();}
  window.addEventListener('teacher-exit',forgetReview);
  window.addEventListener('storage',e=>{if(!e.key||e.key==='teacher-session'||e.key==='teacher-signout')forgetReview();});
  let fragmentStop=null;
  function fragmentsForCurrent(){
    fragmentStop?.();const host=document.getElementById('aiFragment'),id=lastId;
    if(!lastText||!id||!['test','sor','tasks'].includes(lastData?.task))return;
    Promise.all([import('./fragment-editor.js?v=1'),import('./material-review.js?v=1')]).then(([{attachFragment},{schoolIssues}])=>{
      if(lastId!==id)return;
      fragmentStop=attachFragment(host,{getText:()=>lastText,lang:()=>window.UL_I18N?.lang==='kk'?'kk':'ru',
        materialLang:()=>lastData.lang,quota:left=>{bump(left);showLimit();},
        context:()=>JSON.stringify([lastId,...['task','grade','subject','topic','lang'].map(k=>form.elements.namedItem(k)?.value||'')]),
        scopeOK:()=>!active&&['task','grade','subject','topic','lang'].every(k=>(form.elements.namedItem(k)?.value||'')===(lastData[k]||'')),
        apply:next=>{
          const old=schoolIssues(lastData,lastText);if(schoolIssues(lastData,next).some(i=>!old.includes(i)))return false;
          const picked=ULLib.saveRevision(lastId,lastText,next);if(!picked)return false;
          lastText=next;lastId=picked;show(render(lastText),false);kv=ULLib.keyView(out);
          return true;
        }});
    }).catch(()=>{host.hidden=true;});
  }
  window.addEventListener('teacher-exit',()=>fragmentStop?.());
  window.addEventListener('storage',e=>{if(!e.key||e.key==='teacher-session'||e.key==='teacher-signout')fragmentStop?.();});
  function acceptText(data,res,text,edited){
    if(data.revise && reviseText.value.trim()===data.revise)reviseText.value='';
    lastText=plainMath(text)+(res.pro?'':'\n\nСделано в «Ұстаз Лаб» — uztaz-lab.vercel.app');
    lastData=data;show(render(lastText),false);kv=ULLib.keyView(out);setOrderLink(data);
    lastId=ULLib.save({id:data.revise&&!edited?lastId:null,task:data.task,subject:data.subject,grade:data.grade,
      topic:data.topic||(data.source||'').slice(0,60),text:lastText});
    document.getElementById('aiSaved').hidden=false;fragmentsForCurrent();
  }
  function run(data) {
    if(locked())return;
    issue.hidden=true;
    if(!navigator.onLine){recover('offline');return;}
    var code = (data.code || '').trim();
    deniedCode=null;offlineBlock=false;
    // The local count is an estimate, not the server's rolling quota window.
    if(reviewArea.querySelector('textarea[data-edited]')&&!confirm(T('Заменить непроверенный черновик новым запросом?','Тексерілмеген нобайдың орнына жаңа сұрау жіберу керек пе?')))return;
    forgetReview();const epoch=reviewEpoch;
    try { window.ULPrivate.local.setItem('ai_code', code); } catch (err) {}
    active=true;
    // AI Button: animated only while waiting, with "Отменить" next to it
    var job = window.ULAi ? ULAi.start(btn, 'Готовлю материал…') : null;
    if (!job) setBusy(true);
    document.getElementById('aiReviseGo').disabled = true;
    show('<p class="ai-wait">Это занимает до минуты. Введённые данные сохраняются.</p>', false);
    tools.hidden = true;
    revise.hidden = true;

    fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), signal: job ? job.signal : undefined })
      .then(async function (r) {
        const res=(await r.json().catch(()=>null))||{};
        if(epoch!==reviewEpoch)return;
        const incomplete=res.status==='incomplete'||(r.ok&&!res.status);
        if(!incomplete&&(!r.ok||res?.status!=='success')){
          if(res?.status==='limit'&&!res.pro)bump(0);
          return recover(res?.status==='limit'?(res.pro?'hourly':'daily'):r.status===429?'busy':
            r.status===403||r.status===401?'denied':r.status===400||r.status===422?'fields':'unavailable',code);
        }
        const candidate=typeof res.text==='string'?res.text:'',review=await import('./material-review.js?v=1');
        if(epoch!==reviewEpoch)return;
        if(res.pro)proState='ok';else if(typeof res.left==='number')bump(res.left);
        const check=text=>review.schoolIssues(data,text),issues=check(candidate);
        if(incomplete)issues.unshift('incomplete');
        if(issues.length){
          if(lastText){show(render(lastText),false);kv=ULLib.keyView(out);}else{out.hidden=true;empty.hidden=true;}
          return review.reviewDraft(reviewArea,{text:candidate,issues,check,kk:window.UL_I18N?.lang==='kk',
            accept:text=>acceptText(data,res,text,true)});
        }
        acceptText(data,res,candidate,false);
      })
      .catch(function () {
        if(epoch!==reviewEpoch)return;
        if (job && job.cancelled) show('<p>Запрос отменён. Поля формы не изменились, можно отправить снова.</p>', false);
        else recover(navigator.onLine?'unavailable':'offline');
      })
      .then(function () { if (job) job.stop(); else setBusy(false); active=false;syncButtons();showLimit(); });
  }

  // Fields depend on the mode: source text for adapt/translate, optional topic for a substitute lesson
  var MODES = {
    adapt: { source: true, topic: false, notes: 'Тип трудности: например, трудности чтения, внимания, мелкой моторики, плохо понимает язык обучения' },
    translate: { source: true, topic: false, lang: 'На какой язык перевести', notes: 'Необязательно: что важно сохранить' },
    zamena: { source: false, topic: 'opt', notes: 'Сколько минут, уровень класса, что можно использовать' }
  };
  // School documents: no subject or goals, the topic field is reused as "who / what about"
  var DOCS = {
    parents: { label: 'Кому и о чём', ph: 'Например: родителям 5 «Б» о подготовке к СОЧ', notes: 'Что важно сообщить: даты, просьбы, тон (мягкий или строгий)' },
    character: window.UL_I18N?.lang==='kk'
      ? {label:'Аты-жөнін көрсетпей сипаттаңыз',ph:'Мысалы: 7-сынып оқушысы',notes:'Жеке бағаларсыз сипаттаңыз: қызығушылығы, жетістігі, келесі қадам.'}
      : {label:'О ком (без имени)',ph:'Например: ученик 7 класса',notes:'Общие интересы, успехи и следующий шаг. Без индивидуальных оценок.'},
    protocol: { label: 'Тема собрания', ph: 'Например: Итоги 2 четверти, подготовка к СОЧ', notes: 'Повестка, кто выступал, принятые решения, сколько человек присутствовало' },
    report: { label: 'Класс и четверть', ph: 'Например: 6 «А», 2 четверть', notes: 'Успеваемость, посещаемость, мероприятия, проблемы, планы на следующую четверть' }
  };
  var taskSel = document.getElementById('aiTask');
  // /ai?task=sor opens the form with that material already chosen
  (function () {
    var want = new URLSearchParams(location.search).get('task');
    if (want && taskSel.querySelector('option[value="' + want.replace(/[^a-z_]/g, '') + '"]')) taskSel.value = want;
  })();
  function applyMode() {
    var v = taskSel.value, m = MODES[v] || DOCS[v] || {}, doc = DOCS[v];
    var srcL = document.getElementById('aiSourceL'), topicL = document.getElementById('aiTopicL'), topic = document.getElementById('aiTopic');
    srcL.hidden = !m.source;
    document.getElementById('aiSource').required = !!m.source;
    topicL.hidden = m.topic === false;
    topic.required = !MODES[v];
    topicL.firstChild.nodeValue = (doc ? doc.label : 'Тема') + ' ';
    topic.placeholder = doc ? doc.ph : 'Например: Линейные уравнения';
    document.getElementById('aiTopicOpt').hidden = m.topic !== 'opt';
    document.getElementById('aiGoalsL').hidden = !!MODES[v] || !!doc;
    document.getElementById('aiSubjL').hidden = !!doc;
    document.getElementById('aiPrivacy').hidden = false;
    var sorNote = document.getElementById('aiSorNote'); if (sorNote) sorNote.hidden = v !== 'sor';
    form.subject.required = v !== 'translate' && !doc;
    document.getElementById('aiLangL').textContent = m.lang || 'Язык';
    document.getElementById('aiNotes').placeholder = m.notes || 'Длительность урока, групповая работа, уровень класса, что уже проходили...';
  }
  taskSel.addEventListener('change', applyMode);
  applyMode();

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if(locked())return;
    var data = {};
    // Only visible fields for the chosen action. Never serialize a whole form or an attachment.
    ['task','subject','grade','topic','source','goals','lang','notes','code'].forEach(function (key) {
      const el=form.elements.namedItem(key);
      if(el && !el.disabled && !el.closest('[hidden]') && typeof el.value==='string' && el.value.trim())data[key]=el.value;
    });
    // Keep the previous accepted result until the new candidate passes review.
    run(data);
  });

  // step 3: the teacher asks for a change, the assistant returns the whole updated material
  document.getElementById('aiReviseGo').addEventListener('click', function () {
    var ask = reviseText.value.trim();
    if (!ask || !lastData || !lastText) return;
    var data = {};
    Object.keys(lastData).forEach(function (k) { data[k] = lastData[k]; });
    data.previous = lastText.replace(/\n\nСделано в «Ұстаз Лаб» — uztaz-lab.vercel.app$/, '');
    data.revise = ask;
    data.code = codeInput.value;
    run(data);
  });
  reviseText.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); document.getElementById('aiReviseGo').click(); }
  });

  document.getElementById('aiCopy').addEventListener('click', function () {
    var b = this;
    function done() { var t = b.textContent; b.textContent = 'Скопировано'; setTimeout(function () { b.textContent = t; }, 1600); }
    ULLib.copyText(kv && kv.has ? kv.text() : lastText).then(done);
  });
  // Export the currently selected audience as a DOCX; no disguised HTML fallback.
  document.getElementById('aiWord').addEventListener('click', function () {
    var name = (lastData && lastData.topic) || 'material';
    ULLib.wordDownload(kv ? kv.name(name) : name, kv ? kv.html() : out.innerHTML);
  });
  document.getElementById('aiShare').addEventListener('click', function () {
    if (lastText) ULLib.shareFlow({ task: lastData.task, subject: lastData.subject, grade: lastData.grade, topic: lastData.topic, text: lastText }, this);
  });
  // prints only the material, and without answers unless "Ответы учителю" is chosen
  document.getElementById('aiPrint').addEventListener('click', function () {
    var name = (lastData && lastData.topic) || 'material';
    ULLib.printHtml(kv ? kv.name(name) : name, kv ? kv.html() : out.innerHTML);
  });
})();

});
