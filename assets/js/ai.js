/* AI assistant page: sends the form to /api/ai, renders a small safe subset of markdown. */
(function () {
  var FREE_PER_DAY = 3;
  var form = document.getElementById('aiForm');
  if (!form) return;
  var out = document.getElementById('aiOut');
  var empty = document.getElementById('aiEmpty');
  var tools = document.getElementById('aiTools');
  var limitEl = document.getElementById('aiLimit');
  var btn = document.getElementById('aiGo');
  var codeInput = document.getElementById('aiCode');
  var lastText = '';

  try { codeInput.value = localStorage.getItem('ai_code') || ''; } catch (e) {}

  function today() { return new Date().toISOString().slice(0, 10); }
  function used() {
    try {
      var d = JSON.parse(localStorage.getItem('ai_used') || '{}');
      return d.day === today() ? d.n : 0;
    } catch (e) { return 0; }
  }
  function bump() {
    try { localStorage.setItem('ai_used', JSON.stringify({ day: today(), n: used() + 1 })); } catch (e) {}
  }
  function showLimit() {
    if (codeInput.value.trim()) { limitEl.textContent = 'Режим Pro'; return; }
    var left = Math.max(0, FREE_PER_DAY - used());
    limitEl.textContent = 'Бесплатно сегодня осталось: ' + left + ' из ' + FREE_PER_DAY;
  }
  showLimit();
  codeInput.addEventListener('input', showLimit);

  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function inline(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
  function render(md) {
    var html = '', list = false;
    md.split('\n').forEach(function (line) {
      var l = line.trim();
      var li = /^[-*•]\s+(.*)/.exec(l) || /^\d+[.)]\s+(.*)/.exec(l);
      if (li) { if (!list) { html += '<ul>'; list = true; } html += '<li>' + inline(li[1]) + '</li>'; return; }
      if (list) { html += '</ul>'; list = false; }
      var h = /^#{1,4}\s+(.*)/.exec(l);
      if (h) html += '<h4>' + inline(h[1]) + '</h4>';
      else if (l) html += '<p>' + inline(l) + '</p>';
    });
    if (list) html += '</ul>';
    return html;
  }
  function show(html, isError) {
    empty.hidden = true;
    out.hidden = false;
    out.className = 'ai-out' + (isError ? ' ai-err' : '');
    out.innerHTML = html;
    tools.hidden = !!isError;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var data = {};
    new FormData(form).forEach(function (v, k) { data[k] = v; });
    var code = (data.code || '').trim();
    if (!code && used() >= FREE_PER_DAY) {
      show('<p>Бесплатные материалы на сегодня закончились. Завтра лимит обновится, а с кодом Pro можно работать без ограничений.</p>', true);
      return;
    }
    try { localStorage.setItem('ai_code', code); } catch (err) {}
    btn.disabled = true;
    btn.classList.add('is-busy');
    btn.querySelector('span').textContent = 'Готовлю материал…';
    show('<p class="ai-wait">Это занимает до минуты. Не закрывайте страницу.</p>', false);
    tools.hidden = true;

    fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json().catch(function () { return { status: 'error', message: 'Сервер вернул неожиданный ответ.' }; }); })
      .then(function (res) {
        if (res.status === 'success') {
          lastText = res.text;
          if (!res.pro) bump();
          show(render(res.text), false);
          tools.hidden = false;
        } else {
          show('<p>' + esc(res.message || 'Не удалось подготовить материал.') + '</p>', true);
        }
      })
      .catch(function () { show('<p>Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.</p>', true); })
      .then(function () {
        btn.disabled = false;
        btn.classList.remove('is-busy');
        btn.querySelector('span').textContent = 'Подготовить материал';
        showLimit();
      });
  });

  document.getElementById('aiCopy').addEventListener('click', function () {
    var b = this;
    function done() { var t = b.textContent; b.textContent = 'Скопировано'; setTimeout(function () { b.textContent = t; }, 1600); }
    if (navigator.clipboard) navigator.clipboard.writeText(lastText).then(done);
  });
  document.getElementById('aiPrint').addEventListener('click', function () { window.print(); });
})();
