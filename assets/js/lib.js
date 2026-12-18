/* Teacher's library: materials from the AI assistant are kept in this browser (localStorage), nothing is sent to a server.
   Shared by /ai and /my. Sharing a material to a colleague packs it into a link (#s=...), also without a server. */
(function () {
  var KEY = 'ul_lib';
  var MAX = 150;
  var LABELS = {
    lesson: 'План урока', kmzh: 'ҚМЖ', test: 'Тест', sor: 'СОР / СОЧ', tasks: 'Задания на трёх уровнях',
    analysis: 'Самоанализ урока', portfolio: 'Портфолио', adapt: 'Адаптация для ООП', translate: 'Перевод',
    zamena: 'Урок на замену', parents: 'Письмо родителям', character: 'Характеристика ученика',
    protocol: 'Протокол собрания', report: 'Отчёт классного руководителя', soch: 'Анализ СОР / СОЧ', other: 'Материал'
  };

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function inline(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
  function cells(line) { return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (c) { return c.trim(); }); }
  function isSep(line) { return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(line.trim()); }

  // Game input is "question | correct | distractors". A printable copy has its
  // own stable order, so the key still matches when the two sheets are saved separately.
  function gameSheet(raw, kk) {
    const questions = [], keys = [];
    for (const line of raw.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const [question, ...options] = line.trim().replace(/^\||\|$/g, '').split('|').map(v => v.trim());
      if (!question || options.length < 2 || options.length > 4 || options.some(x => !x)) return null;
      const n = questions.length + 1;
      const correct = options.shift();
      const pos = (n + 1) % (options.length + 1);
      options.splice(pos, 0, correct);
      const letters = 'ABCD';
      questions.push('**' + n + '. ' + question + '**\n' + options.map((x,i) => letters[i] + ') ' + x).join('\n'));
      keys.push('№' + n + '. ' + letters[pos] + ') ' + correct);
    }
    if (!keys.length) return null;
    return { student: questions.join('\n\n'), teacher: (kk ? 'Ойын сұрақтарының жауаптары' : 'Ответы к игре') + '\n' + keys.join('\n') };
  }
  // Convert older library entries at read time, keeping the saved text intact.
  function printableLesson(md) {
    let answers = '';
    const text = md.replace(/^(## (Вопросы для игры|Ойын сұрақтары)[ \t]*\r?\n)([\s\S]*?)(?=^## |(?![\s\S]))/gm,
      (all, heading, label, rows) => {
        const kk = label === 'Ойын сұрақтары';
        const sheet = gameSheet(rows, kk);
        if (!sheet) return all;
        answers = '\n\n## ' + (kk ? 'Мұғалімге' : 'Для учителя') + '\n' + sheet.teacher;
        return heading + sheet.student + '\n\n';
      });
    return text + answers;
  }

  // Small safe markdown subset: headings, lists, tables
  function render(md) {
    var lines = printableLesson(String(md)).split('\n');
    var html = '', list = false, i = 0;
    function closeList() { if (list) { html += '</ul>'; list = false; } }
    while (i < lines.length) {
      var l = lines[i].trim();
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
      var h = /^(#{1,6})\s+(.*)/.exec(l);
      var li = /^[-*•]\s+(.*)/.exec(l) || /^\d+[.)]\s+(.*)/.exec(l);
      var body = h ? h[2] : li ? li[1] : l;
      // Inline keys belong only to their own line. Keep the preceding question visible.
      var key = /(?:^|\s)(?:\*\*)?(?:(?:правильный\s+)?ответ|решение|(?:дұрыс\s+)?жауап(?:ы)?|шешуі)(?:\*\*)?\s*[:=](?:\*\*)?\s*(?=[^_\s])/iu.exec(body);
      var question = key ? body.slice(0, key.index).trim() : body;
      if (li && question) {
        if (!list) { html += '<ul>'; list = true; }
        html += '<li>' + inline(question) + '</li>';
      } else {
        closeList();
        if (h && question) html += '<h4 data-depth="' + h[1].length + '">' + inline(question) + '</h4>';
        else if (question) html += '<p>' + inline(question) + '</p>';
      }
      if (key) {
        closeList();
        html += '<p data-inline-key>' + inline(body.slice(key.index).trim()) + '</p>';
      }
      i++;
    }
    closeList();
    return html;
  }

  function all() {
    try { var a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function store(list) {
    // if the storage is full, drop the oldest items until it fits
    for (var n = list.length; n >= 0; n--) {
      try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, n))); return n; } catch (e) { /* try fewer */ }
    }
    return 0;
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  // add a new item, or update the one with the given id (when the teacher asked for a revision)
  function save(item) {
    var list = all();
    var now = Date.now();
    var id = item.id;
    var at = -1;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) { at = i; break; }
    var rec = {
      id: id || uid(), ts: now, task: item.task || 'other', subject: item.subject || '', grade: item.grade || '',
      topic: item.topic || '', text: String(item.text || '').slice(0, 30000), note: item.note || ''
    };
    if (at >= 0) { rec.note = list[at].note || rec.note; list.splice(at, 1); }
    list.unshift(rec);
    if (list.length > MAX) list.length = MAX;
    store(list);
    return rec.id;
  }
  // Add a verified version without evicting old material or silently truncating it on a full device.
  function saveRevision(id, before, next) {
    var list = all(), old = list.find(function (r) { return r.id === id; });
    if (!old || old.text !== before || typeof next !== 'string' || next.length > 30000 || list.length >= MAX) return null;
    var copy = Object.assign({},old,{id:uid(),ts:Date.now(),text:next});
    try { localStorage.setItem(KEY,JSON.stringify([copy].concat(list))); return copy.id; } catch (_) { return null; }
  }
  function get(id) { return all().filter(function (x) { return x.id === id; })[0] || null; }
  function remove(id) { store(all().filter(function (x) { return x.id !== id; })); }
  function setNote(id, note) {
    var list = all();
    list.forEach(function (x) { if (x.id === id) x.note = String(note).slice(0, 300); });
    store(list);
  }

  function title(x) { return x.topic || LABELS[x.task] || 'Материал'; }
  function label(task) { return LABELS[task] || 'Материал'; }

  // ---- sharing: pack into the URL fragment
  function b64u(bytes) {
    var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64u(str) {
    str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '=';
    var s = atob(str), a = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return a;
  }
  function pipe(stream, bytes) {
    var w = stream.writable.getWriter(); w.write(bytes); w.close();
    return new Response(stream.readable).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function pack(x) {
    var raw = new TextEncoder().encode(JSON.stringify({ k: x.task, s: x.subject, g: x.grade, t: x.topic, x: x.text }));
    if (typeof CompressionStream === 'function') {
      return pipe(new CompressionStream('deflate-raw'), raw).then(function (z) { return 'z' + b64u(z); }, function () { return 'p' + b64u(raw); });
    }
    return Promise.resolve('p' + b64u(raw));
  }
  function unpack(str) {
    var mode = str.charAt(0), bytes;
    try { bytes = unb64u(str.slice(1)); } catch (e) { return Promise.reject(e); }
    var done = function (u8) { var o = JSON.parse(new TextDecoder().decode(u8)); return { task: o.k || 'other', subject: o.s || '', grade: o.g || '', topic: o.t || '', text: String(o.x || '') }; };
    if (mode === 'z') {
      if (typeof DecompressionStream !== 'function') return Promise.reject(new Error('no support'));
      return pipe(new DecompressionStream('deflate-raw'), bytes).then(done);
    }
    return Promise.resolve(done(bytes));
  }
  function shareUrl(x) {
    return pack(x).then(function (p) { return location.origin + '/my#s=' + p; });
  }

  function wordDownload(name, html) {
    if (window.ULDocx) return window.ULDocx.download(name, html);
    name = (name || 'material').replace(/[^\wа-яёәіңғүұқөһ -]/gi, '').trim().replace(/\s+/g, '_').slice(0, 50) || 'material';
    var doc = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>' + esc(name) + '</title>' +
      '<style>body{font-family:Calibri,Arial,sans-serif;font-size:12pt}table{border-collapse:collapse;width:100%}td,th{border:1px solid #666;padding:4px;vertical-align:top;font-size:10pt}th{background:#eeeeee}h4{font-size:14pt;margin:14pt 0 4pt}</style></head><body>' + html + '</body></html>';
    var blob = new Blob(['﻿', doc], { type: 'application/msword' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name + '.doc';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t);
    return new Promise(function (res, rej) {
      var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? res() : rej(); } catch (e) { rej(e); }
      ta.remove();
    });
  }

  // copy the share link; if the browser refuses, show it so it can be copied by hand
  function shareFlow(x, btn) {
    // The site-wide share panel: what the colleague gets, then the system menu or a copied link.
    if (window.ULShareSheet) {
      var kk = document.documentElement.lang === 'kk';
      return window.ULShareSheet({
        title: title(x),
        lead: kk ? 'Әріптесіңіз осы материалдың көшірмесін алады. Сіздің жазбаларыңыз жіберілмейді.' : 'Коллега получит копию этого материала. Ваши заметки не передаются.',
        url: function () { return shareUrl(x); },
        word: function () { return wordDownload(title(x), render(x.text)); }
      });
    }
    var t = btn.getAttribute('data-t') || btn.textContent; btn.setAttribute('data-t', t);
    var T = function (x) { return window.UL_I18N && UL_I18N.t ? UL_I18N.t(x) : x; };
    function say(m) { btn.textContent = T(m); setTimeout(function () { btn.textContent = t; }, 2200); }
    return shareUrl(x).then(function (u) {
      return copyText(u).then(function () { say('Ссылка скопирована'); }, function () { window.prompt(T('Скопируйте ссылку и отправьте коллеге:'), u); });
    }, function () { say('Не удалось'); });
  }

  // ---- answers stay with the teacher
  // A section is the teacher's when its heading names answers, a key or a scoring scheme. "Ответьте…" is a task, not a key.
  var KEY_RE = /^(?:для учителя|ответы|ответ(?: к)?|ключ(?:и)?|схема (?:выставления|оценивания)|правильные ответы|решени[ея]|мұғалімге|жауаптар(?:ы)?|жауап|шешуі|кілт|балл қою)(?=$|[\s.:–—-])/iu;
  function markKey(root) {
    var depth = 0, n = 0;
    Array.prototype.forEach.call(root.children, function (el) {
      var heading = /^H[1-6]$/.test(el.tagName);
      var level = heading ? Number(el.dataset.depth || el.tagName[1]) : 0;
      var label = el.textContent.trim().replace(/^[#\s\d.)]+/, '');
      var inlineKey = el.hasAttribute('data-inline-key');
      var bold = el.tagName === 'P' && el.firstElementChild;
      var standalone = bold && /^(B|STRONG)$/.test(bold.tagName) &&
        bold.textContent.trim() === el.textContent.trim();
      var plainKey = el.tagName === 'P' && /^(?:ответы|ключ|решение|жауаптар|шешуі)\s*:?$/iu.test(label);
      // Subheadings such as "Задание 1" must not end a teacher section.
      if (!inlineKey && (!depth || (level && level <= depth))) {
        if ((heading || standalone || plainKey) && KEY_RE.test(label)) depth = level || 1;
        else if (heading) depth = 0;
      }
      if (depth || inlineKey) { el.setAttribute('data-part', 'key'); n++; }
      else el.removeAttribute('data-part');
    });
    return n;
  }
  // Plain text of rendered blocks: tables row by row, lists with bullets
  function blockText(root) {
    var out = [];
    Array.prototype.forEach.call(root.children, function (el) {
      if (el.querySelector && el.querySelector('table')) {
        Array.prototype.forEach.call(el.querySelectorAll('tr'), function (tr) { out.push(Array.prototype.map.call(tr.cells, function (c) { return c.textContent.trim(); }).join(' | ')); });
      } else if (el.tagName === 'UL' || el.tagName === 'OL') {
        Array.prototype.forEach.call(el.children, function (li) { out.push('• ' + li.textContent.trim()); });
      } else out.push(el.textContent.trim());
      out.push('');
    });
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  // Tabs above a rendered material with answers: "Без ответов" (default) and "Ответы учителю" (key icon).
  // Copy, Word, PDF and print take only what the chosen tab shows.
  function keyView(out) {
    var kk = document.documentElement.lang === 'kk';
    var tr = function (ru, k) { return kk ? k : ru; };
    var bar = out.previousElementSibling && out.previousElementSibling.classList.contains('ul-keybar') ? out.previousElementSibling : null;
    var has = markKey(out) > 0, view = 'student';
    out.classList.remove('ul-view-student', 'ul-view-key');
    if (!has) { if (bar) bar.remove(); }
    else {
      if (!bar) {
        bar = document.createElement('div');
        bar.className = 'ul-keybar';
        bar.setAttribute('data-noi18n', '');
        var ic = function (id) { return window.ULIcon ? window.ULIcon(id) : ''; };
        bar.innerHTML = '<div class="view-tabs" role="tablist" aria-label="' + tr('Что показать', 'Нені көрсету') + '">' +
          '<button type="button" role="tab" aria-selected="true" data-view="student">' + ic('student') + tr('Без ответов', 'Жауапсыз') + '</button>' +
          '<button type="button" role="tab" aria-selected="false" data-view="key" data-key>' + ic('key') + tr('Ответы учителю', 'Мұғалімге жауаптар') + '</button></div>' +
          '<p class="view-note" aria-live="polite"></p>';
        out.parentNode.insertBefore(bar, out);
        var list = bar.querySelector('[role=tablist]');
        var pick = function (t) {
          bar.view = t.getAttribute('data-view');
          out.classList.toggle('ul-view-student', bar.view === 'student');
          out.classList.toggle('ul-view-key', bar.view === 'key');
          bar.querySelector('.view-note').textContent = bar.view === 'key'
            ? tr('Только для вас: ответы и критерии. Не выводите на экран класса.', 'Тек сізге: жауаптар мен критерийлер. Сынып экранына шығармаңыз.')
            : tr('Так получат ученики: без ответов. Копирование, Word, PDF и печать берут только эту часть.', 'Оқушылар осылай алады: жауапсыз. Көшіру, Word, PDF және басып шығару тек осы бөлікті алады.');
        };
        var start = function () {
          if (window.ULTabs) window.ULTabs(list, pick);
          else Array.prototype.forEach.call(list.children, function (t) { t.addEventListener('click', function () { Array.prototype.forEach.call(list.children, function (x) { x.setAttribute('aria-selected', x === t ? 'true' : 'false'); }); pick(t); }); });
        };
        bar.pick = pick;
        if (window.ULTabs || document.readyState !== 'loading') start(); else document.addEventListener('DOMContentLoaded', start);
      }
      // a new material always opens without answers
      var first = bar.querySelector('[data-view=student]');
      Array.prototype.forEach.call(bar.querySelectorAll('[role=tab]'), function (t) { t.setAttribute('aria-selected', t === first ? 'true' : 'false'); t.tabIndex = t === first ? 0 : -1; });
      bar.pick(first);
      if (window.ULTabs) requestAnimationFrame(function () { var m = bar.querySelector('.ui-tabs-mark'); if (m) { m.style.width = first.offsetWidth + 'px'; m.style.transform = 'translateX(' + first.offsetLeft + 'px)'; } });
    }
    function part() {
      var c = out.cloneNode(true), v = has ? bar.view : 'all';
      Array.prototype.slice.call(c.children).forEach(function (el) {
        var key = el.getAttribute('data-part') === 'key';
        if ((v === 'student' && key) || (v === 'key' && !key)) el.remove();
      });
      return c;
    }
    return {
      has: has,
      view: function () { return has ? bar.view : 'all'; },
      html: function () { return part().innerHTML; },
      text: function () { return blockText(part()); },
      name: function (n) { return has && bar.view === 'key' ? n + (kk ? ' — жауаптар' : ' — ответы') : n; }
    };
  }
  // Print through a hidden frame: no new tab, no pop-up blocker; only the given part of the page is printed
  function printHtml(title, html) {
    var f = document.createElement('iframe');
    f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(f);
    var d = f.contentDocument;
    d.open();
    d.write('<!doctype html><meta charset="utf-8"><title>' + esc(title) + '</title><style>body{font:12pt/1.45 Calibri,Arial,sans-serif;margin:16mm;color:#111}h1,h2,h3,h4{color:#000;margin:14px 0 6px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #666;padding:4px 6px;vertical-align:top;text-align:left}th{background:#eeeeee}thead{display:table-header-group}tr{break-inside:avoid}</style>' + html);
    d.close();
    setTimeout(function () { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(function () { f.remove(); }, 60000); }, 200);
  }

  window.ULLib = {
    gameSheet: gameSheet, keyView: keyView, markKey: markKey, printHtml: printHtml, blockText: blockText,
    shareFlow: shareFlow,
    render: render, esc: esc, all: all, save: save, saveRevision: saveRevision, get: get, remove: remove, setNote: setNote, store: store,
    title: title, label: label, labels: LABELS, shareUrl: shareUrl, unpack: unpack, wordDownload: wordDownload, copyText: copyText
  };
})();
