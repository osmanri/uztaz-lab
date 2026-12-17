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
  var lastText = '';
  var lastData = null;
  var lastId = null;

  try { codeInput.value = localStorage.getItem('ai_code') || ''; } catch (e) {}

  function today() { return new Date().toISOString().slice(0, 10); }
  function used() {
    try {
      var d = JSON.parse(localStorage.getItem('ai_used') || '{}');
      return d.day === today() ? d.n : 0;
    } catch (e) { return 0; }
  }
  function bump(left) {
    var n = typeof left === 'number' ? FREE_PER_DAY - left : used() + 1;
    try { localStorage.setItem('ai_used', JSON.stringify({ day: today(), n: n })); } catch (e) {}
  }
  function showLimit() {
    if (codeInput.value.trim()) {
      limitEl.textContent = proState === 'ok' ? 'Код Pro подтверждён · до ' + PRO_PER_HOUR + ' материалов в час'
        : proState === 'bad' ? 'Код Pro не найден. Проверьте код или очистите поле'
        : proState === 'offline' ? 'Код Pro не удалось проверить сейчас. Его проверят при отправке'
        : 'Код Pro проверяется…';
      return;
    }
    var left = Math.max(0, FREE_PER_DAY - used());
    limitEl.textContent = 'Бесплатно осталось: ' + left + ' из ' + FREE_PER_DAY + ' за сутки';
    limitEl.title = 'Лимит считается по подключению к интернету. В школьной сети его могут расходовать коллеги.';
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

  function run(data) {
    var code = (data.code || '').trim();
    if (!code && used() >= FREE_PER_DAY) {
      show('<p>Бесплатные ' + FREE_PER_DAY + ' материалов за сутки закончились. Лимит обновится через сутки после первого запроса. С кодом Pro доступно до ' + PRO_PER_HOUR + ' материалов в час.</p>', true);
      return;
    }
    try { localStorage.setItem('ai_code', code); } catch (err) {}
    // AI Button: animated only while waiting, with "Отменить" next to it
    var job = window.ULAi ? ULAi.start(btn, 'Готовлю материал…') : null;
    if (!job) setBusy(true);
    document.getElementById('aiReviseGo').disabled = true;
    show('<p class="ai-wait">Это занимает до минуты. Введённые данные сохраняются.</p>', false);
    tools.hidden = true;
    revise.hidden = true;

    fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), signal: job ? job.signal : undefined })
      .then(function (r) { return r.json().catch(function () { return { status: 'error', message: 'Сервер вернул неожиданный ответ.' }; }); })
      .then(function (res) {
        if (res.status === 'success') {
          lastText = res.text + (res.pro ? '' : '\n\nСделано в «Ұстаз Лаб» — uztaz-lab.vercel.app');
          lastData = data;
          if (res.pro) proState = 'ok'; else bump(res.left);
          lastText = plainMath(lastText);
          show(render(lastText), false);
          kv = ULLib.keyView(out);
          setOrderLink(data);
          lastId = ULLib.save({ id: data.revise ? lastId : null, task: data.task, subject: data.subject, grade: data.grade, topic: data.topic || (data.source || '').slice(0, 60), text: lastText });
          var sv = document.getElementById('aiSaved');
          if (sv) sv.hidden = false;
        } else {
          if (res.status === 'limit' && !res.pro) bump(0);
          show('<p>' + esc(res.message || 'Не удалось подготовить материал.') + '</p>', true);
        }
      })
      .catch(function () {
        if (job && job.cancelled) show('<p>Запрос отменён. Поля формы не изменились, можно отправить снова.</p>', false);
        else show('<p>Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.</p>', true);
      })
      .then(function () { if (job) job.stop(); else setBusy(false); document.getElementById('aiReviseGo').disabled = false; showLimit(); });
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
    var data = {};
    // Only visible fields for the chosen action. Never serialize a whole form or an attachment.
    ['task','subject','grade','topic','source','goals','lang','notes','code'].forEach(function (key) {
      const el=form.elements.namedItem(key);
      if(el && !el.disabled && !el.closest('[hidden]') && typeof el.value==='string' && el.value.trim())data[key]=el.value;
    });
    lastText = '';
    lastId = null;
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
    reviseText.value = '';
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
  // Word opens an HTML file saved as .doc, so no library is needed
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
