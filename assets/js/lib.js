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

  // Small safe markdown subset: headings, lists, tables
  function render(md) {
    var lines = String(md).split('\n');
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
      '<style>body{font-family:Calibri,Arial,sans-serif;font-size:12pt}table{border-collapse:collapse;width:100%}td,th{border:1px solid #666;padding:4px;vertical-align:top;font-size:10pt}th{background:#e9efe6}h4{font-size:14pt;margin:14pt 0 4pt}</style></head><body>' + html + '</body></html>';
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

  window.ULLib = {
    shareFlow: shareFlow,
    render: render, esc: esc, all: all, save: save, get: get, remove: remove, setNote: setNote, store: store,
    title: title, label: label, labels: LABELS, shareUrl: shareUrl, unpack: unpack, wordDownload: wordDownload, copyText: copyText
  };
})();
