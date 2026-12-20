/* Quiz player: reads the quiz from the link, shows questions, tells the score. */
(function () {
  var card = document.getElementById('plCard');
  if (!card) return;

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  const L=(ru,kk)=>document.documentElement.lang==='kk'?kk:ru;
  function loadQuiz(){
  const quiz=window.ULQuizLink?.decode(location.hash);
  if (!quiz) {
    document.title=L('Викторина','Викторина')+' | Ұстаз Лаб';
    const h=document.createElement('h1'),hint=document.createElement('p'),back=document.createElement('a');
    h.textContent=L('Викторина не найдена','Викторина табылмады');
    hint.textContent=L('Ссылка неполная, повреждена или слишком длинная. Попросите полную тренировочную ссылку.','Сілтеме толық емес, бүлінген немесе тым ұзын. Толық жаттығу сілтемесін сұраңыз.');
    back.href='/constructor/';back.textContent=L('Составить свою викторину','Өз викторинаңызды жасау');back.className='btn btn-secondary';
    card.replaceChildren(h,hint,back);
    return;
  }

  var title = String(quiz.t || 'Викторина').slice(0, 80);
  document.title = title + ' | Ұстаз Лаб';
  var i = 0, score = 0, answered = false, guestAlias = '';

  function foot() {
    return quiz.p ? '' : '<p class="pl-foot">Сделано в «Ұстаз Лаб». <a href="/constructor">Составить свою викторину</a></p>';
  }

  const disclosure=L('Тренировка без входа. Ключ содержится в ссылке и доступен каждому получателю. Это не защищённый экзамен.','Аккаунтсыз жаттығу. Кілт сілтемеде бар, оны кез келген алушы оқи алады. Бұл қорғалған емтихан емес.');
  function start() {
    card.innerHTML = '<h1 data-noi18n>' + esc(title) + '</h1><p>Вопросов: ' + quiz.q.length + '. Выбирайте ответ, правильный покажем сразу.</p>' +
      '<p class="pl-disclosure" data-noi18n>'+disclosure+'</p><label class="ai-l" data-noi18n>'+L('Псевдоним (необязательно). Не указывайте настоящее имя.','Бүркеншік ат (міндетті емес). Нақты атыңызды жазбаңыз.')+'<input id="plName" maxlength="40" autocomplete="off"></label>' +
      '<button type="button" class="pl-go" id="plStart"><span>Начать игру</span></button>' + foot();
    document.getElementById('plStart').addEventListener('click', function () {
      guestAlias = document.getElementById('plName').value.trim();
      show();
    });
  }

  function show() {
    answered = false;
    var q = quiz.q[i];
    var h = '<div class="pl-top"><span>Вопрос ' + (i + 1) + ' из ' + quiz.q.length + '</span><span>Верно: ' + score + '</span></div>' +
      '<div class="att-bar"><div class="att-fill" style="width:' + (i / quiz.q.length * 100) + '%"></div></div>' +
      '<h3 class="pl-q" data-noi18n>' + esc(q.q) + '</h3><div class="pl-opts">';
    q.o.forEach(function (o, k) { h += '<button type="button" class="pl-opt" data-k="' + k + '"><span data-noi18n>' + esc(o) + '</span></button>'; });
    h += '</div><p class="pl-said" role="status" aria-live="polite"></p><button type="button" class="btn btn-slide pl-next" id="plNext" hidden><span>' + (i + 1 < quiz.q.length ? 'Дальше' : 'Результат') + '</span><i aria-hidden="true">→</i></button>' + foot();
    card.innerHTML = h;
    card.querySelectorAll('.pl-opt').forEach(function (b) {
      b.addEventListener('click', function (e) {
        if (answered) return;
        answered = true;
        // Ripple: a short touch response; the result itself is written out below, not left to colour
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
          var r = b.getBoundingClientRect(), w = document.createElement('span');
          w.className = 'pl-ripple';
          w.style.left = ((e.clientX || r.left + r.width / 2) - r.left) + 'px';
          w.style.top = ((e.clientY || r.top + r.height / 2) - r.top) + 'px';
          b.appendChild(w);
          setTimeout(function () { w.remove(); }, 450);
        }
        var k = +b.dataset.k, right = q.c;
        // Old links may still have two identical options. Accept either copy.
        const label = (v) => String(v).trim().normalize('NFC').replace(/\s+/g, ' ');
        const correct = (idx) => idx === right || label(q.o[idx]) === label(q.o[right]);
        if (correct(k)) score++;
        card.querySelector('.pl-top span:last-child').textContent = 'Верно: ' + score;
        card.querySelector('.att-fill').style.width = ((i + 1) / quiz.q.length * 100) + '%';
        card.querySelectorAll('.pl-opt').forEach(function (x) {
          x.disabled = true;
          if (correct(+x.dataset.k)) { x.classList.add('ok'); x.insertAdjacentHTML('beforeend', '<b class="pl-mark">✓ Верный ответ</b>'); }
          else if (x === b) { x.classList.add('bad'); x.insertAdjacentHTML('beforeend', '<b class="pl-mark">✗ Ваш ответ</b>'); }
        });
        card.querySelector('.pl-said').textContent = correct(k) ? 'Верно!' : 'Неверно. Правильный ответ отмечен.';
        document.getElementById('plNext').hidden = false;
        document.getElementById('plNext').focus();
      });
    });
    document.getElementById('plNext').addEventListener('click', function () {
      i++;
      if (i < quiz.q.length) show(); else finish();
    });
  }

  function finish() {
    var n = quiz.q.length, name = guestAlias;
    var pct = Math.round(score / n * 100);
    var verdict = pct >= 80 ? 'Отлично!' : pct >= 50 ? 'Хорошо, но есть что повторить.' : 'Стоит повторить тему.';
    var text = (name ? name + ': ' : '') + score + L(' из ',' / ') + n + ' (' + pct + '%) — «' + title + '»';
    card.innerHTML = '<h2>' + score + ' из ' + n + '</h2><p class="pl-verdict">' + verdict + '</p>' +
      '<p data-noi18n>'+L('Повтор начнёт счёт с нуля. Результат можно скопировать; учителю он автоматически не отправляется.','Қайталағанда ұпай нөлден басталады. Нәтижені көшіріп алуға болады; ол мұғалімге автоматты түрде жіберілмейді.')+'</p><div class="qz-actions">' +
      '<a class="ai-btn ai-link" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=' + encodeURIComponent(text) + '">В WhatsApp</a>' +
      '<button type="button" class="ai-btn" id="plCopy">Скопировать результат</button>' +
      '<button type="button" class="ai-btn" id="plAgain">Пройти ещё раз</button></div>' + foot();
    document.getElementById('plCopy').addEventListener('click', function () {
      var b = this;
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { var t = b.textContent; b.textContent = 'Скопировано'; setTimeout(function () { b.textContent = t; }, 1600); });
    });
    document.getElementById('plAgain').addEventListener('click', function () { i = 0; score = 0; show(); });
  }

  start();
  }
  window.addEventListener('hashchange',loadQuiz);
  loadQuiz();
})();
