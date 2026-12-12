/* Quiz constructor: everything lives in the link (#d=...), no server storage. */
(function () {
  var list = document.getElementById('qzList');
  if (!list) return;
  var FREE_MAX = 5, PRO_MAX = 30;
  var codeEl = document.getElementById('qzCode');
  var errEl = document.getElementById('qzErr');
  var proOk = false;
  try { codeEl.value = localStorage.getItem('ai_code') || ''; } catch (e) {}

  function limit() { return proOk ? PRO_MAX : FREE_MAX; }
  function count() { return list.querySelectorAll('.qz-q').length; }
  function updCount() {
    document.getElementById('qzCount').textContent = count() + ' из ' + limit();
  }
  function showErr(t) { errEl.textContent = t; errEl.hidden = !t; }

  function addQ(q) {
    if (count() >= limit()) { showErr('Достигнут лимит вопросов: ' + limit() + (proOk ? '' : '. Введите код Pro, чтобы добавить больше.')); return; }
    showErr('');
    var n = count() + 1;
    var d = document.createElement('div');
    d.className = 'qz-q';
    var o = (q && q.o) || ['', '', '', ''];
    var c = q && typeof q.c === 'number' ? q.c : 0;
    var h = '<div class="qz-qh"><b>Вопрос ' + n + '</b><button type="button" class="qz-del" aria-label="Удалить вопрос">Удалить</button></div>' +
      '<input class="qz-qt" maxlength="200" placeholder="Текст вопроса" value="">';
    for (var i = 0; i < 4; i++) {
      h += '<label class="qz-opt"><input type="radio" name="c' + Date.now() + n + '" value="' + i + '"' + (i === c ? ' checked' : '') + '><input class="qz-ot" maxlength="120" placeholder="' + (i === 0 ? 'Верный ответ' : 'Вариант ' + (i + 1)) + '"></label>';
    }
    d.innerHTML = h;
    d.querySelector('.qz-qt').value = (q && q.q) || '';
    d.querySelectorAll('.qz-ot').forEach(function (el, i) { el.value = o[i] || ''; });
    d.querySelector('.qz-del').addEventListener('click', function () { d.remove(); renumber(); });
    list.appendChild(d);
    updCount();
  }
  function renumber() {
    list.querySelectorAll('.qz-q').forEach(function (d, i) { d.querySelector('.qz-qh b').textContent = 'Вопрос ' + (i + 1); });
    updCount();
  }

  function collect() {
    var qs = [];
    list.querySelectorAll('.qz-q').forEach(function (d) {
      var q = d.querySelector('.qz-qt').value.trim();
      var opts = [].map.call(d.querySelectorAll('.qz-ot'), function (x) { return x.value.trim(); });
      var cEl = d.querySelector('input[type=radio]:checked');
      var c = cEl ? +cEl.value : 0;
      if (q && opts[c] && opts.filter(Boolean).length >= 2) {
        // drop empty options but keep the index of the right answer
        var right = opts[c];
        var clean = opts.filter(Boolean);
        qs.push({ q: q, o: clean, c: clean.indexOf(right) });
      }
    });
    return qs;
  }

  function enc(obj) {
    var json = JSON.stringify(obj);
    return btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function checkCode() {
    var code = codeEl.value.trim();
    if (!code) { proOk = false; return Promise.resolve(); }
    return fetch('/api/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: code }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { proOk = !!(j && j.valid); document.getElementById('qzHint').textContent = proOk ? 'Режим Pro: до ' + PRO_MAX + ' вопросов, без подписи платформы.' : (j && j.configured === false ? 'Проверка кодов ещё не настроена, действует бесплатный лимит.' : 'Код не найден. Действует бесплатный лимит.'); })
      .catch(function () { proOk = false; })
      .then(updCount);
  }
  codeEl.addEventListener('change', checkCode);

  document.getElementById('qzAdd').addEventListener('click', function () { addQ(); });

  document.getElementById('qzMake').addEventListener('click', function () {
    var qs = collect();
    var title = document.getElementById('qzTitle').value.trim() || 'Викторина';
    if (!qs.length) { showErr('Добавьте хотя бы один вопрос с текстом и двумя вариантами ответа.'); return; }
    showErr('');
    var link = location.origin + '/play#d=' + enc({ t: title, q: qs, p: proOk ? 1 : 0 });
    document.getElementById('qzResult').hidden = false;
    document.getElementById('qzLink').value = link;
    var msg = encodeURIComponent('Викторина «' + title + '»: ' + link);
    document.getElementById('qzWa').href = 'https://wa.me/?text=' + msg;
    document.getElementById('qzTg').href = 'https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent('Викторина «' + title + '»');
    document.getElementById('qzOpen').href = link;
    document.getElementById('qzResult').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  document.getElementById('qzCopy').addEventListener('click', function () {
    var b = this, v = document.getElementById('qzLink').value;
    if (navigator.clipboard) navigator.clipboard.writeText(v).then(function () { var t = b.textContent; b.textContent = 'Скопировано'; setTimeout(function () { b.textContent = t; }, 1600); });
  });

  // questions from the AI assistant: one line per question "question | right | wrong | wrong | wrong"
  document.getElementById('qzGen').addEventListener('click', function () {
    var btn = this;
    var subj = document.getElementById('qzSubj').value.trim();
    var topic = document.getElementById('qzTopic').value.trim();
    if (!subj || !topic) { showErr('Для вопросов от ИИ укажите предмет и тему.'); return; }
    showErr('');
    btn.disabled = true;
    var old = btn.textContent;
    btn.textContent = 'Придумываю…';
    fetch('/api/ai', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: 'quiz', subject: subj, topic: topic, grade: document.getElementById('qzGrade').value, notes: 'Количество вопросов: ' + document.getElementById('qzN').value, code: codeEl.value.trim() })
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (res.status !== 'success') { showErr(res.message || 'Не удалось получить вопросы.'); return; }
      var added = 0;
      res.text.split('\n').forEach(function (line) {
        var p = line.replace(/^\s*\d+[.)]\s*/, '').split('|').map(function (x) { return x.trim(); });
        if (p.length >= 3 && p[0] && p[1]) {
          var opts = p.slice(1, 5);
          // shuffle so the right answer is not always first; remember where it went
          var right = opts[0];
          for (var i = opts.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = opts[i]; opts[i] = opts[j]; opts[j] = t; }
          if (count() < limit()) { addQ({ q: p[0], o: opts, c: opts.indexOf(right) }); added++; }
        }
      });
      if (!added) showErr('ИИ ответил в неожиданном формате. Попробуйте ещё раз.');
      else if (!document.getElementById('qzTitle').value) document.getElementById('qzTitle').value = topic;
    }).catch(function () { showErr('Нет связи с сервером.'); }).then(function () { btn.disabled = false; btn.textContent = old; });
  });

  const game=document.getElementById('inGame');
  if(document.documentElement.lang==='kk') game.textContent='Сабақта ойнау';
  game.onclick=()=>{
    const qs=collect();
    if(!qs.length || qs.length!==count())return showErr(document.documentElement.lang==='kk'?'Сұрақтар мен жауаптарды толтырыңыз.':'Заполните вопросы и ответы.');
    const lines=qs.map(({q,o,c})=>[q,o[c],...o.filter((_,i)=>i!==c)].join(' | '));
    try{
      sessionStorage.setItem('ul_quizToGame',JSON.stringify(lines.join('\n')));
      location.assign('/lesson#game');
    }catch{showErr(document.documentElement.lang==='kk'?'Браузерде дерек сақтауға рұқсат беріңіз.':'Разрешите хранение данных в браузере.')}
  };
  try {
    const imported=JSON.parse(sessionStorage.getItem('ul_gameToQuiz'));
    if(imported?.qs?.length && imported.qs.length<=FREE_MAX){
      document.getElementById('qzTitle').value=imported.title;
      imported.qs.forEach(addQ);
      sessionStorage.removeItem('ul_gameToQuiz');
    }
  }catch{}
  if(!count())addQ();
  checkCode();
})();
