import { gradeStats } from './score-model.js?v=2';
import { grid, tr } from './score-grid.js?v=3';
/* Whole-school SOR/SOCh report: the table is parsed and counted in the browser, names never leave it.
   Only the summary numbers (no names) go to the server for the pedagogical council text. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  if (!$('scGo')) return;
  var T = function (x) { return window.UL_I18N && UL_I18N.t ? UL_I18N.t(x) : x; };
  function dc(v) { return String(v).replace('.', ','); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function err(t) { $('scErr').textContent = t || ''; $('scErr').hidden = !t; }
  try { $('scCode').value = localStorage.getItem('ai_code') || ''; } catch (e) {}
  var rep = null;


  const read = grid('sc', function () {
    rep = null;
    $('scRes').hidden = true;
    $('scText').replaceChildren();
    $('scOut').replaceChildren();
    err('');
  });
  function normClass(c) { return c.replace(/\s+/g, '').replace(/[«»"']/g, '').toUpperCase(); }
  function classKey(c) { var m = /^(\d+)(.*)$/.exec(c); return m ? m[1].padStart(2, '0') + m[2] : c; }

  function compute() {
    const result = read();
    if (!result) return null;
    const {mode, n: rows} = result;
    const groups = Object.create(null);
    for (const item of result.rows) {
      if (item.absent) continue;
      const cls = normClass(item.cls), subj = item.subj, name = item.name, m = item.mark;
      var key = cls + '\u0001' + subj;
      var g = groups[key] || (groups[key] = { cls: cls, subj: subj, n: 0, g: { 2: 0, 3: 0, 4: 0, 5: 0 }, two: [] });
      g.n++; g.g[m]++;
      if (m === 2) g.two.push(name || '');
    }
    var list = Object.keys(groups).map(function (k) { return fin(groups[k]); });
    list.sort(function (a, b) { return classKey(a.cls) < classKey(b.cls) ? -1 : classKey(a.cls) > classKey(b.cls) ? 1 : a.subj < b.subj ? -1 : 1; });
    const all = { ...gradeStats(result.g, result.n), avg: result.avgMark };
    return { absent: result.absent, rows, list, all, mode };
  }
  function fin(group) {
    const stats = gradeStats(group.g, group.n);
    return { ...group, ...stats, avg: stats.avgMark };
  }

  function cellClass(g, all) { return g.kach < all.kach - 10 ? 'sc-low' : g.kach > all.kach + 10 ? 'sc-high' : ''; }

  function tableHtml(r) {
    var h = '<div class="ai-tablewrap"><table class="an-table sc-table"><thead><tr><th>' + T('Класс') + '</th><th>' + T('Предмет') + '</th><th>' + T('Писали') + '</th><th>«5»</th><th>«4»</th><th>«3»</th><th>«2»</th><th>' + T('Успеваемость') + '</th><th>' + T('Качество знаний') + '</th><th>' + T('СОУ') + '</th><th>' + T('Средняя оценка') + '</th></tr></thead><tbody>';
    r.list.forEach(function (g) {
      h += '<tr class="' + cellClass(g, r.all) + '"><td>' + esc(g.cls) + '</td><td>' + esc(g.subj) + '</td><td>' + g.n + '</td><td>' + g.g[5] + '</td><td>' + g.g[4] + '</td><td>' + g.g[3] + '</td><td>' + g.g[2] + '</td><td>' + dc(g.usp) + '%</td><td>' + dc(g.kach) + '%</td><td>' + dc(g.sou) + '%</td><td>' + dc(g.avg) + '</td></tr>';
    });
    var a = r.all;
    h += '<tr class="sc-total"><td colspan="2">' + T('По школе') + '</td><td>' + a.n + '</td><td>' + a.g[5] + '</td><td>' + a.g[4] + '</td><td>' + a.g[3] + '</td><td>' + a.g[2] + '</td><td>' + dc(a.usp) + '%</td><td>' + dc(a.kach) + '%</td><td>' + dc(a.sou) + '%</td><td>' + dc(a.avg) + '</td></tr></tbody></table></div>';
    return h;
  }

  function twosHtml(r) {
    var byClass = Object.create(null), cnt = 0;
    r.list.forEach(function (g) {
      if (!g.two.length) return;
      (byClass[g.cls] = byClass[g.cls] || []).push({ subj: g.subj, names: g.two });
      cnt += g.two.length;
    });
    if (!cnt) return '<p class="sc-good">' + T('Учеников с «2» нет.') + '</p>';
    var h = '<h4>' + T('Ученики с «2»') + ': ' + cnt + '</h4><ul class="sc-twos">';
    Object.keys(byClass).sort(function (a, b) { return classKey(a) < classKey(b) ? -1 : 1; }).forEach(function (c) {
      byClass[c].forEach(function (x) {
        var names = x.names.filter(Boolean);
        h += '<li><b>' + esc(c) + '</b>, ' + esc(x.subj) + ': ' + (names.length ? esc(names.join(', ')) + (names.length < x.names.length ? ' + ' + (x.names.length - names.length) : '') : x.names.length) + '</li>';
      });
    });
    return h + '</ul>';
  }

  function highlights(r) {
    var eligible = r.list.filter(function (g) { return g.n >= 5; });
    if (eligible.length < 2) return '';
    var s = eligible.slice().sort(function (a, b) { return b.kach - a.kach || b.sou - a.sou; });
    function line(g) { return esc(g.cls) + ' ' + esc(g.subj) + ' (' + T('качество') + ' ' + dc(g.kach) + '%, ' + T('СОУ') + ' ' + dc(g.sou) + '%)'; }
    var k = Math.min(3, Math.floor(s.length / 2)), best = s.slice(0, k), worst = s.slice(-k).reverse();
    return '<div class="sc-cols"><div><h4>' + T('Сильные результаты') + '</h4><ul>' + best.map(function (g) { return '<li>' + line(g) + '</li>'; }).join('') + '</ul></div><div><h4>' + T('Требуют внимания') + '</h4><ul>' + worst.map(function (g) { return '<li>' + line(g) + '</li>'; }).join('') + '</ul></div></div><p class="qz-hint">' + T('В рейтинг берутся группы от 5 учеников. Жёлтым в таблице отмечены группы с качеством знаний ниже среднего по школе более чем на 10 пунктов, зелёным выше.') + '</p>';
  }

  function summary(r) {
    var a = r.all;
    var t = T('Вид работы') + ': ' + $('scKind').value + ' ' + $('scPeriod').value + '. По школе писали ' + a.n + ' работ: «5» ' + a.g[5] + ', «4» ' + a.g[4] + ', «3» ' + a.g[3] + ', «2» ' + a.g[2] + '; успеваемость ' + a.usp + '%, качество знаний ' + a.kach + '%, СОУ ' + a.sou + '%, средняя оценка ' + a.avg + '. По группам (класс, предмет: писали, «2», успеваемость, качество, СОУ): ';
    t += r.list.map(function (g) { return g.cls + ' ' + g.subj + ': ' + g.n + ', ' + g.g[2] + ', ' + g.usp + '%, ' + g.kach + '%, ' + g.sou + '%'; }).join('; ');
    return t.slice(0, 3800);
  }

  $('scGo').addEventListener('click', function () {
    err('');
    var r = compute();
    if (!r) return;
    rep = r;
    $('scRes').hidden = false;
    $('scOut').innerHTML = '<p>' + tr('Пропущено по отсутствию', 'Келмегендер саны') + ' — ' + r.absent + '</p>' + tableHtml(r) + highlights(r) + twosHtml(r);
    $('scText').innerHTML = '';
    $('scRes').scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  $('scAi').addEventListener('click', function () {
    if (!rep) return;
    var b = this, old = b.textContent, requested = rep;
    const lang = $('scLang').value;
    err('');
    b.disabled = true; b.textContent = T('Пишу справку… до минуты');
    var code = $('scCode').value.trim();
    try { localStorage.setItem('ai_code', code); } catch (e) {}
    fetch('/api/ai', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: 'schoolreport', subject: '', grade: '', topic: 'Итоги ' + $('scKind').value + ' ' + $('scPeriod').value, notes: summary(rep), lang: $('scLang').value, code: code })
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (requested !== rep || lang !== $('scLang').value) return;
      if (res.status !== 'success') { err(res.message || T('Не удалось получить текст.')); return; }
       $('scText').innerHTML = md(res.text);
    }).catch(function () { if (requested === rep) err(T('Нет связи с сервером.')); }).then(function () { b.disabled = false; b.textContent = old; });
  });

  function docHtml() {
    var title = esc(tr('Сводный отчёт по итогам ', 'Жиынтық есеп ') + $('scKind').value + ' ' + $('scPeriod').value);
    return { title: title, html: '<h3>' + title + '</h3>' + $('scOut').innerHTML + $('scText').innerHTML };
  }
  $('scWord').addEventListener('click', function () {
    if (!rep) return;
    var d = docHtml();
    var doc = '<html><head><meta charset="utf-8"><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt}table{border-collapse:collapse;width:100%}td,th{border:1px solid #666;padding:3px 5px;font-size:10pt}th{background:#e9efe6}h4{font-size:12pt;margin:10pt 0 3pt}</style></head><body>' + d.html + '</body></html>';
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff', doc], { type: 'application/msword' }));
    a.download = 'svodnyj-otchet-' + new Date().toISOString().slice(0, 10) + '.doc';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  });
  $('scPrint').addEventListener('click', function () {
    if (!rep) return;
    var d = docHtml(), w = window.open('', '_blank');
    if (!w) return;
    w.document.write('<!doctype html><meta charset="utf-8"><title>' + d.title + '</title><style>body{font:13px/1.45 Calibri,Arial,sans-serif;margin:20px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #666;padding:3px 5px}th{background:#eee}h4{margin:12px 0 3px}.sc-low td{background:#fdecc8}.sc-high td{background:#dcefdc}.sc-total td{font-weight:700}</style>' + d.html);
    w.document.close(); w.focus(); setTimeout(function () { w.print(); }, 250);
  });
})();
