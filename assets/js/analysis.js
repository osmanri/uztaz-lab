/* SOR/SOCh results analysis: all numbers are computed here, the AI only writes the text around them. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  if (!$('anGo')) return;
  try { $('anCode').value = localStorage.getItem('ai_code') || ''; } catch (e) {}

  var stats = null, aiText = '';

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function pct(a, b) { return b ? Math.round(a / b * 1000) / 10 : 0; }

  // One number per line is taken from the end of the line, so "Иванов А. 15" works too.
  function parse(text) {
    var out = [];
    text.split(/\n/).forEach(function (line) {
      var nums = line.replace(/,/g, '.').match(/\d+(\.\d+)?/g);
      if (!nums) return;
      if (/[a-zа-яёәіңғүұқөһ]/i.test(line)) out.push(+nums[nums.length - 1]);
      else nums.forEach(function (n) { out.push(+n); });
    });
    return out;
  }

  function grade(p, t) { return p >= t[2] ? 5 : p >= t[1] ? 4 : p >= t[0] ? 3 : 2; }

  function compute() {
    var mode = $('anMode').value;
    var max = parseFloat($('anMax').value);
    var t = [+$('anT3').value, +$('anT4').value, +$('anT5').value];
    var vals = parse($('anScores').value);
    if (!vals.length) return { err: 'Вставьте баллы или оценки учеников.' };
    if (mode === 'points' && !(max > 0)) return { err: 'Укажите максимальный балл.' };
    var g = { 2: 0, 3: 0, 4: 0, 5: 0 }, lv = { low: 0, mid: 0, high: 0 }, sumP = 0;
    for (var i = 0; i < vals.length; i++) {
      var v = vals[i], p, mark;
      if (mode === 'points') {
        if (v > max) return { err: 'Балл ' + v + ' больше максимального (' + max + '). Проверьте данные.' };
        p = v / max * 100;
        mark = grade(p, t);
        sumP += p;
        if (p < t[0]) lv.low++; else if (p < t[2]) lv.mid++; else lv.high++;
      } else {
        mark = Math.round(v);
        if (mark < 2 || mark > 5) return { err: 'Оценка ' + v + ' вне диапазона 2–5.' };
      }
      g[mark]++;
    }
    var n = vals.length;
    var avgMark = (2 * g[2] + 3 * g[3] + 4 * g[4] + 5 * g[5]) / n;
    return {
      mode: mode, n: n, g: g, lv: lv,
      usp: pct(g[3] + g[4] + g[5], n),
      kach: pct(g[4] + g[5], n),
      sou: Math.round((g[5] + 0.64 * g[4] + 0.36 * g[3] + 0.16 * g[2]) / n * 1000) / 10,
      avgMark: Math.round(avgMark * 100) / 100,
      avgP: mode === 'points' ? Math.round(sumP / n * 10) / 10 : null,
      t: t
    };
  }

  function bars(s) {
    var rows = [['«5»', s.g[5], '#2e8b57'], ['«4»', s.g[4], '#4a7bd0'], ['«3»', s.g[3], '#e8b73c'], ['«2»', s.g[2], '#c0392b']];
    return '<div class="an-bars">' + rows.map(function (r) {
      var w = s.n ? r[1] / s.n * 100 : 0;
      return '<div class="an-bar"><span>' + r[0] + '</span><div><i style="width:' + w + '%;background:' + r[2] + '"></i></div><b>' + r[1] + ' (' + pct(r[1], s.n) + '%)</b></div>';
    }).join('') + '</div>';
  }

  function table(s) {
    var r = [['Писали работу', s.n], ['«5»', s.g[5]], ['«4»', s.g[4]], ['«3»', s.g[3]], ['«2»', s.g[2]],
      ['Успеваемость', s.usp + '%'], ['Качество знаний', s.kach + '%'], ['СОУ', s.sou + '%'], ['Средняя оценка', s.avgMark]];
    if (s.mode === 'points') {
      r.push(['Средний процент выполнения', s.avgP + '%'], ['Высокий уровень (' + s.t[2] + '–100%)', s.lv.high], ['Средний уровень (' + s.t[0] + '–' + (s.t[2] - 1) + '%)', s.lv.mid], ['Низкий уровень (0–' + (s.t[0] - 1) + '%)', s.lv.low]);
    }
    return '<table class="an-table"><tbody>' + r.map(function (x) { return '<tr><td>' + x[0] + '</td><td>' + x[1] + '</td></tr>'; }).join('') + '</tbody></table>';
  }

  function summary(s) {
    var t = 'Писали: ' + s.n + '. «5» — ' + s.g[5] + ', «4» — ' + s.g[4] + ', «3» — ' + s.g[3] + ', «2» — ' + s.g[2] +
      '. Успеваемость ' + s.usp + '%, качество знаний ' + s.kach + '%, СОУ ' + s.sou + '%, средняя оценка ' + s.avgMark + '.';
    if (s.mode === 'points') t += ' Средний процент выполнения ' + s.avgP + '%. Уровни: высокий ' + s.lv.high + ', средний ' + s.lv.mid + ', низкий ' + s.lv.low + '.';
    return t;
  }

  function err(t) { $('anErr').textContent = t || ''; $('anErr').hidden = !t; }

  $('anGo').addEventListener('click', function () {
    err('');
    var s = compute();
    if (s.err) { err(s.err); return; }
    stats = s;
    aiText = '';
    $('anRes').hidden = false;
    $('anNums').innerHTML = table(s) + bars(s);
    $('anText').innerHTML = '';
    $('anRes').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  function md(text) {
    var html = '', list = false;
    text.split('\n').forEach(function (line) {
      var l = esc(line).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
      if (/^\s*[-•*]\s+/.test(line)) { if (!list) { html += '<ul>'; list = true; } html += '<li>' + l.replace(/^\s*[-•*]\s+/, '') + '</li>'; return; }
      if (list) { html += '</ul>'; list = false; }
      if (/^#{1,4}\s/.test(line)) html += '<h4>' + l.replace(/^#{1,4}\s/, '') + '</h4>';
      else if (line.trim()) html += '<p>' + l + '</p>';
    });
    return html + (list ? '</ul>' : '');
  }

  $('anAi').addEventListener('click', function () {
    if (!stats) return;
    var b = this, old = b.textContent;
    var subject = $('anSubj').value.trim();
    if (!subject) { err('Укажите предмет: он нужен для текста анализа.'); return; }
    err('');
    b.disabled = true; b.textContent = 'Пишу анализ… до минуты';
    var code = $('anCode').value.trim();
    try { localStorage.setItem('ai_code', code); } catch (e) {}
    var notes = summary(stats) + ($('anHard').value.trim() ? ' Затруднения по данным учителя: ' + $('anHard').value.trim() : '');
    fetch('/api/ai', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: 'soch', subject: subject, grade: $('anGrade').value, topic: $('anKind').value + ' ' + $('anPeriod').value, notes: notes, lang: $('anLang').value, code: code })
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (res.status !== 'success') { err(res.message || 'Не удалось получить текст.'); return; }
      aiText = res.text;
      $('anText').innerHTML = md(res.text);
    }).catch(function () { err('Нет связи с сервером.'); }).then(function () { b.disabled = false; b.textContent = old; });
  });

  $('anWord').addEventListener('click', function () {
    if (!stats) return;
    var title = 'Анализ ' + $('anKind').value + ' ' + $('anPeriod').value + ', ' + $('anSubj').value + ' ' + $('anGrade').value;
    var html = '<html><head><meta charset="utf-8"><style>body{font-family:Calibri,Arial,sans-serif;font-size:12pt}table{border-collapse:collapse}td{border:1px solid #666;padding:4px 8px}h4{font-size:13pt;margin:12pt 0 4pt}.an-bars{display:none}</style></head><body><h3>' + esc(title) + '</h3>' +
      table(stats) + $('anText').innerHTML + '</body></html>';
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿', html], { type: 'application/msword' }));
    a.download = title.replace(/[^\wа-яёәіңғүұқөһ -]/gi, '').trim().replace(/\s+/g, '_').slice(0, 60) + '.doc';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  });

  $('anMode').addEventListener('change', function () {
    var p = this.value === 'points';
    $('anMaxL').hidden = !p; $('anScale').hidden = !p;
    $('anScores').placeholder = p ? 'Баллы учеников, по одному в строке или через пробел.\nМожно вставить колонку из журнала: «Иванов А. 15»' : 'Оценки 2–5 по одной в строке или через пробел';
  });
})();
