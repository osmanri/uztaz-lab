window.ULPrivate.ready.then(() => {
/* Quiz constructor: everything lives in the link (#d=...), no server storage. */
(function () {
  var list = document.getElementById('qzList');
  if (!list) return;
  var FREE_MAX = 5, PRO_MAX = 30;
  var codeEl = document.getElementById('qzCode');
  var errEl = document.getElementById('qzErr');
  var proOk = false;
  var nextId = 0;
  function invalidate() {
    var result = document.getElementById('qzResult');
    if (result.hidden) return;
    result.hidden = true;
    document.getElementById('qzLink').value = '';
    ['qzWa', 'qzTg', 'qzOpen'].forEach(function (id) {
      document.getElementById(id).removeAttribute('href');
    });
  }
  list.addEventListener('input', invalidate);
  document.getElementById('qzTitle').addEventListener('input', invalidate);
  codeEl.addEventListener('input', invalidate);
  try { codeEl.value = window.ULPrivate.local.getItem('ai_code') || ''; } catch (e) {}

  function limit() { return proOk ? PRO_MAX : FREE_MAX; }
  function count() { return list.querySelectorAll('.qz-q').length; }
  function updCount() {
    document.getElementById('qzCount').textContent = count() + L(' из ', ' / ') + limit();
  }
  function showErr(t) { errEl.textContent = t; errEl.hidden = !t; }
  var KK = document.documentElement.lang === 'kk';
  function L(ru, kk) { return KK ? kk : ru; }
  // A question with no text and no options is an unused draft: it must not take a slot.
  document.getElementById('qzDisclosure').textContent=L('Только для тренировки, не для защищённого экзамена. Любой получатель ссылки может прочитать название, вопросы, все варианты и ключ. Не вводите имена, оценки или другие личные данные.',
    'Тек жаттығуға арналған, қорғалған емтихан емес. Сілтемені алған адам атауды, сұрақтарды, барлық жауап нұсқаларын және кілтті оқи алады. Аты-жөнді, бағаларды немесе басқа жеке деректерді енгізбеңіз.');
  function isBlank(d) {
    return !d.querySelector('.qz-qt').value.trim() && ![].some.call(d.querySelectorAll('.qz-ot'), function (x) { return x.value.trim(); });
  }
  function dropBlanks() {
    list.querySelectorAll('.qz-q').forEach(function (d) { if (isBlank(d)) d.remove(); });
    renumber();
  }
  // Adds as many questions as fit and says plainly how many did not.
  function addMany(qs) {
    dropBlanks();
    var room = Math.max(0, limit() - count()), added = qs.slice(0, room);
    added.forEach(addQ);
    var lost = qs.length - added.length;
    if (lost) showErr(L('Добавлено ' + added.length + ' из ' + qs.length + ' вопросов. В бесплатной викторине до ' + FREE_MAX + ' вопросов, с ранее выданным кодом до ' + PRO_MAX + '. Остальные ' + lost + ' не добавлены: удалите лишние или введите ранее выданный код и повторите.',
      added.length + ' / ' + qs.length + ' сұрақ қосылды. Тегін викторинада ' + FREE_MAX + ' сұраққа дейін, бұрын берілген кодпен ' + PRO_MAX + ' сұраққа дейін. Қалған ' + lost + ' сұрақ қосылмады.'));
    if (!count()) addQ();
    return added.length;
  }

  function addQ(q, restoring) {
    if (restoring !== true && count() >= limit()) { showErr('Достигнут лимит вопросов: ' + limit() + (proOk ? '' : '. Удалите лишний вопрос или введите ранее выданный код.')); return; }
    showErr('');
    invalidate();
    var n = count() + 1, group = ++nextId;
    var d = document.createElement('div');
    d.className = 'qz-q';
    var o = (q && q.o) || ['', '', '', ''];
    var c = q && typeof q.c === 'number' ? q.c : 0;
    var h = '<div class="qz-qh"><b tabindex="-1">Вопрос ' + n + '</b><button type="button" class="qz-del" aria-label="Удалить вопрос">Удалить</button></div>' +
      '<input class="qz-qt" maxlength="200" placeholder="Текст вопроса" value="">';
    for (var i = 0; i < 4; i++) {
      var num = i + 1, choice = L('Вариант ' + num, num + '-нұсқа');
      var mark = L('Отметить вариант ' + num + ' как правильный', num + '-нұсқаны дұрыс жауап ретінде белгілеу');
      h += '<div class="qz-opt"><label class="qz-mark"><input type="radio" aria-label="' + mark + '" name="c' + group + '" value="' + i + '"' + (i === c ? ' checked' : '') + '></label><input class="qz-ot" maxlength="120" aria-label="' + choice + '"></div>';
    }
    d.innerHTML = h;
    d.querySelector('.qz-qt').value = (q && q.q) || '';
    d.querySelectorAll('.qz-ot').forEach(function (el, i) { el.value = o[i] || ''; });
    function syncChoices() {
      d.querySelectorAll('.qz-opt').forEach(function (row, i) {
        var field = row.querySelector('.qz-ot'), num = i + 1;
        field.placeholder = row.querySelector('input[type=radio]').checked
          ? L('Верный ответ', 'Дұрыс жауап') : L('Вариант ' + num, num + '-нұсқа');
      });
    }
    syncChoices();
    d.addEventListener('change', function (event) { if (event.target.type === 'radio') syncChoices(); });
    d.querySelector('.qz-del').addEventListener('click', function () {
      var nearby = d.nextElementSibling || d.previousElementSibling;
      invalidate(); d.remove(); renumber();
      (nearby ? nearby.querySelector('.qz-qh b') : document.getElementById('qzAdd')).focus();
    });
    list.appendChild(d);
    updCount();
    return d;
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
        var right = opts.slice(0, c).filter(Boolean).length;
        var clean = opts.filter(Boolean);
        qs.push({ q: q, o: clean, c: right });
      }
    });
    return qs;
  }

  function checkCode() {
    var code = codeEl.value.trim();
    if (!code) { proOk = false; updCount(); return Promise.resolve(); }
    return fetch('/api/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: code }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { proOk = !!(j && j.valid); document.getElementById('qzHint').textContent = proOk ? 'Код подтверждён: до ' + PRO_MAX + ' вопросов, без подписи платформы.' : (j && j.configured === false ? 'Проверка кодов ещё не настроена, действует бесплатный лимит.' : 'Код не найден. Действует бесплатный лимит.'); })
      .catch(function () { proOk = false; })
      .then(updCount);
  }
  codeEl.addEventListener('change', checkCode);

  let pendingQuestion;
  document.getElementById('qzAdd').addEventListener('click', function (event) {
    const added = addQ();
    // Leave restored, imported and rejected questions still; acknowledge only this insertion.
    if (added && event.isTrusted) {
      if (event.detail === 0) added.querySelector('.qz-qt').focus();
      pendingQuestion?.();
      pendingQuestion = window.ULStudioMotion?.onceVisible(added.querySelector('.qz-qh'), 'studio-inserted');
    }
  });

  document.getElementById('qzMake').addEventListener('click', function () {
    dropBlanks();
    var bad = [], duplicates = [];
    list.querySelectorAll('.qz-q').forEach(function (d, i) {
      var q = d.querySelector('.qz-qt').value.trim();
      var opts = [].map.call(d.querySelectorAll('.qz-ot'), function (x) { return x.value.trim(); });
      var cEl = d.querySelector('input[type=radio]:checked');
      var labels = opts.filter(Boolean).map(function (x) { return x.normalize('NFC').replace(/\s+/g, ' '); });
      if (new Set(labels).size !== labels.length) duplicates.push(i + 1);
      if (!q || !opts[cEl ? +cEl.value : 0] || opts.filter(Boolean).length < 2) bad.push(i + 1);
    });
    if (duplicates.length) {
      invalidate();
      showErr(L('Одинаковые варианты ответа в вопросах № ' + duplicates.join(', ') + '. Измените или удалите повторы.',
        'Жауап нұсқалары қайталанған сұрақтар № ' + duplicates.join(', ') + '. Қайталанған нұсқаларды өзгертіңіз немесе өшіріңіз.'));
      return;
    }
    if (bad.length) {
      showErr(L('Не заполнены вопросы № ' + bad.join(', ') + ': нужен текст вопроса, отмеченный верный ответ и ещё хотя бы один вариант. Заполните или удалите их, ссылка пока не создана.',
        bad.join(', ') + ' сұрақтар толық емес: сұрақ мәтіні, белгіленген дұрыс жауап және тағы бір нұсқа керек. Сілтеме әлі жасалған жоқ.'));
      document.getElementById('qzResult').hidden = true;
      return;
    }
    if (count() > limit()) {
      showErr(L('Черновик восстановлен. Для создания ссылки подтвердите ранее выданный код или сократите число вопросов.',
        'Жоба қалпына келтірілді. Сілтеме жасау үшін бұрын берілген кодты растаңыз немесе сұрақ санын азайтыңыз.'));
      return;
    }
    var qs = collect();
    var title = document.getElementById('qzTitle').value.trim() || 'Викторина';
    if (!qs.length) { showErr(L('Добавьте хотя бы один вопрос с текстом и двумя вариантами ответа.', 'Мәтіні және екі жауап нұсқасы бар кемінде бір сұрақ қосыңыз.')); return; }
    showErr('');
    const packed=ULQuizLink.encode({t:title,q:qs,p:proOk?1:0});
    if(!packed){invalidate();showErr(L('Ссылка слишком длинная или вопрос не помещается. Сократите текст или разделите викторину. Черновик остался здесь.',
      'Сілтеме тым ұзын немесе сұрақ сыймайды. Мәтінді қысқартыңыз не викторинаны бөліңіз. Нобай осында қалды.'));return;}
    var link=location.origin+'/play#d='+packed;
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
    var job = ULAi.start(btn, document.documentElement.lang === 'kk' ? 'Сұрақтар жасалуда…' : 'Готовим вопросы…');
    fetch('/api/ai', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: job.signal,
      body: JSON.stringify({ task: 'quiz', subject: subj, topic: topic, grade: document.getElementById('qzGrade').value, notes: 'Количество вопросов: ' + Math.max(1, Math.min(+document.getElementById('qzN').value || 5, limit() - [].filter.call(list.querySelectorAll('.qz-q'), function (d) { return !isBlank(d); }).length)), code: codeEl.value.trim() })
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (res.status !== 'success') { showErr(res.message || 'Не удалось получить вопросы.'); return; }
      var got = [];
      res.text.split('\n').forEach(function (line) {
        var p = line.replace(/^\s*\d+[.)]\s*/, '').split('|').map(function (x) { return x.trim(); });
        if (p.length >= 3 && p[0] && p[1]) {
          var opts = p.slice(1, 5);
          // shuffle so the right answer is not always first; remember where it went
          var right = opts[0];
          for (var i = opts.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = opts[i]; opts[i] = opts[j]; opts[j] = t; }
          got.push({ q: p[0], o: opts, c: opts.indexOf(right) });
        }
      });
      var added = got.length ? addMany(got) : 0;
      if (!got.length) showErr('ИИ ответил в неожиданном формате. Попробуйте ещё раз.');
      else if (!document.getElementById('qzTitle').value) document.getElementById('qzTitle').value = topic;
    }).catch(function () { if (!job.cancelled) showErr('Нет связи с сервером.'); }).then(function () { job.stop(); });
  });

  const game=document.getElementById('inGame');
  if(document.documentElement.lang==='kk') game.textContent='Сабақта ойнау';
  game.onclick=()=>{
    const qs=collect();
    if(!qs.length || qs.length!==count())return showErr(document.documentElement.lang==='kk'?'Сұрақтар мен жауаптарды толтырыңыз.':'Заполните вопросы и ответы.');
    const lines=qs.map(({q,o,c})=>[q,o[c],...o.filter((_,i)=>i!==c)].join(' | '));
    try{
      window.ULPrivate.session.setItem('ul_quizToGame',JSON.stringify(lines.join('\n')));
      location.assign('/lesson#game');
    }catch{showErr(document.documentElement.lang==='kk'?'Браузерде дерек сақтауға рұқсат беріңіз.':'Разрешите хранение данных в браузере.')}
  };
  let imported=null;
  try { imported=JSON.parse(window.ULPrivate.session.getItem('ul_gameToQuiz')); window.ULPrivate.session.removeItem('ul_gameToQuiz'); } catch {}
  const saved = window.UL_I18N?.draft?.('quiz', () => Array.from(list.querySelectorAll('.qz-q'), d => ({
    q:d.querySelector('.qz-qt').value,
    o:Array.from(d.querySelectorAll('.qz-ot'), el => el.value),
    c:Number(d.querySelector('input[type=radio]:checked')?.value || 0)
  })));
  if (!imported && Array.isArray(saved)) saved.slice(0, PRO_MAX).forEach(q => addQ(q, true));
  if(!count())addQ();
  checkCode().then(()=>{
    if(!imported?.qs?.length)return;
    if(imported.title)document.getElementById('qzTitle').value=imported.title;
    addMany(imported.qs);
  });
})();

});
