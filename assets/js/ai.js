/* AI assistant page: sends the form to /api/ai, renders a small safe subset of markdown (headings, lists, tables). */
(function () {
  var FREE_PER_DAY = 3;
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
  function cells(line) {
    var t = line.trim().replace(/^\|/, '').replace(/\|$/, '');
    return t.split('|').map(function (c) { return c.trim(); });
  }
  function isSep(line) { return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(line.trim()); }

  function render(md) {
    var lines = md.split('\n');
    var html = '', list = false, i = 0;
    function closeList() { if (list) { html += '</ul>'; list = false; } }
    while (i < lines.length) {
      var l = lines[i].trim();
      // table: a header row followed by a separator row
      if (l.charAt(0) === '|' && i + 1 < lines.length && isSep(lines[i + 1])) {
        closeList();
        var head = cells(l);
        html += '<div class="ai-tablewrap"><table><thead><tr>' + head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') + '</tr></thead><tbody>';
        i += 2;
        while (i < lines.length && lines[i].trim().charAt(0) === '|') {
          html += '<tr>' + cells(lines[i]).map(function (c) { return '<td>' + inline(c).replace(/ • /g, '<br>• ') + '</td>'; }).join('') + '</tr>';
          i++;
        }
        html += '</tbody></table></div>';
        continue;
      }
      var li = /^[-*•]\s+(.*)/.exec(l) || /^\d+[.)]\s+(.*)/.exec(l);
      if (li) {
        if (!list) { html += '<ul>'; list = true; }
        html += '<li>' + inline(li[1]) + '</li>';
      } else {
        closeList();
        var h = /^#{1,4}\s+(.*)/.exec(l);
        if (h) html += '<h4>' + inline(h[1]) + '</h4>';
        else if (l) html += '<p>' + inline(l) + '</p>';
      }
      i++;
    }
    closeList();
    return html;
  }

  function show(html, isError) {
    empty.hidden = true;
    out.hidden = false;
    out.className = 'ai-out' + (isError ? ' ai-err' : '');
    out.innerHTML = html;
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
      show('<p>Бесплатные материалы на сегодня закончились. Завтра лимит обновится, а с кодом Pro можно работать без ограничений.</p>', true);
      return;
    }
    try { localStorage.setItem('ai_code', code); } catch (err) {}
    setBusy(true);
    show('<p class="ai-wait">Это занимает до минуты. Не закрывайте страницу.</p>', false);
    tools.hidden = true;
    revise.hidden = true;

    fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json().catch(function () { return { status: 'error', message: 'Сервер вернул неожиданный ответ.' }; }); })
      .then(function (res) {
        if (res.status === 'success') {
          lastText = res.text + (res.pro ? '' : '\n\nСделано в «Ұстаз Лаб» — uztaz-lab.vercel.app');
          lastData = data;
          if (!res.pro) bump();
          lastText = plainMath(lastText);
          show(render(lastText), false);
          setOrderLink(data);
        } else {
          show('<p>' + esc(res.message || 'Не удалось подготовить материал.') + '</p>', true);
        }
      })
      .catch(function () { show('<p>Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.</p>', true); })
      .then(function () { setBusy(false); showLimit(); });
  }

  // Fields depend on the mode: source text for adapt/translate, optional topic for a substitute lesson
  var MODES = {
    adapt: { source: true, topic: false, notes: 'Тип трудности: например, трудности чтения, внимания, мелкой моторики, плохо понимает язык обучения' },
    translate: { source: true, topic: false, lang: 'На какой язык перевести', notes: 'Необязательно: что важно сохранить' },
    zamena: { source: false, topic: 'opt', notes: 'Сколько минут, уровень класса, что можно использовать' }
  };
  var taskSel = document.getElementById('aiTask');
  function applyMode() {
    var m = MODES[taskSel.value] || {};
    var srcL = document.getElementById('aiSourceL'), topicL = document.getElementById('aiTopicL'), topic = document.getElementById('aiTopic');
    srcL.hidden = !m.source;
    document.getElementById('aiSource').required = !!m.source;
    topicL.hidden = m.topic === false;
    topic.required = !MODES[taskSel.value];
    document.getElementById('aiTopicOpt').hidden = m.topic !== 'opt';
    document.getElementById('aiGoalsL').hidden = !!MODES[taskSel.value];
    form.subject.required = taskSel.value !== 'translate';
    document.getElementById('aiLangL').textContent = m.lang || 'Язык';
    document.getElementById('aiNotes').placeholder = m.notes || 'Длительность урока, групповая работа, уровень класса, что уже проходили...';
  }
  taskSel.addEventListener('change', applyMode);
  applyMode();

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var data = {};
    new FormData(form).forEach(function (v, k) { data[k] = v; });
    // fields hidden for this mode are not sent
    if (document.getElementById('aiSourceL').hidden) delete data.source;
    if (document.getElementById('aiTopicL').hidden) delete data.topic;
    if (document.getElementById('aiGoalsL').hidden) delete data.goals;
    lastText = '';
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
    if (navigator.clipboard) navigator.clipboard.writeText(lastText).then(done);
  });
  // Word opens an HTML file saved as .doc, so no library is needed
  document.getElementById('aiWord').addEventListener('click', function () {
    var name = ((lastData && lastData.topic) || 'material').replace(/[^\wа-яёәіңғүұқөһ -]/gi, '').trim().replace(/\s+/g, '_').slice(0, 50) || 'material';
    var html = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>' + esc(name) + '</title>' +
      '<style>body{font-family:Calibri,Arial,sans-serif;font-size:12pt}table{border-collapse:collapse;width:100%}td,th{border:1px solid #666;padding:4px;vertical-align:top;font-size:10pt}th{background:#e9efe6}h4{font-size:14pt;margin:14pt 0 4pt}</style></head><body>' + out.innerHTML + '</body></html>';
    var blob = new Blob(['﻿', html], { type: 'application/msword' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name + '.doc';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  });
  document.getElementById('aiPrint').addEventListener('click', function () { window.print(); });
})();
