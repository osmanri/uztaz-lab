/* "Мои материалы": library of saved AI materials, favourite and recent tools, sharing by link, backup file.
   Everything lives in this browser (localStorage). */
(function () {
  var L = window.ULLib;
  if (!L) return;
  var $ = function (id) { return document.getElementById(id); };
  var listEl = $('myList'), emptyEl = $('myEmpty'), barEl = $('myBar'), viewEl = $('myView'), outEl = $('myOut');
  var bannerEl = $('myBanner');
  var T = function (x) { return window.UL_I18N && UL_I18N.t ? UL_I18N.t(x) : x; };
  var cur = null;       // the item that is open now (saved or shared)
  var curSaved = false; // false for a material that came by a link and is not stored yet

  function fmt(ts) { try { return new Date(ts).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; } }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function flash(btn, msg) { var t = btn.getAttribute('data-t') || btn.textContent; btn.setAttribute('data-t', t); btn.textContent = msg; setTimeout(function () { btn.textContent = t; }, 1800); }

  // ---- list
  function fillTypes() {
    var sel = $('myType'), seen = {};
    L.all().forEach(function (x) { seen[x.task] = 1; });
    var keep = sel.value;
    sel.innerHTML = '<option value="">Все типы</option>';
    Object.keys(seen).forEach(function (k) { var o = document.createElement('option'); o.value = k; o.textContent = L.label(k); sel.appendChild(o); });
    sel.value = keep;
  }
  function draw() {
    var q = $('mySearch').value.trim().toLowerCase(), ty = $('myType').value;
    var all = L.all();
    var items = all.filter(function (x) {
      if (ty && x.task !== ty) return false;
      if (!q) return true;
      return (L.title(x) + ' ' + x.subject + ' ' + L.label(x.task) + ' ' + (x.note || '')).toLowerCase().indexOf(q) >= 0;
    });
    listEl.innerHTML = '';
    emptyEl.hidden = all.length > 0;
    barEl.hidden = all.length === 0 && !$('myImport').value;
    items.forEach(function (x) {
      var c = el('button', 'my-card');
      c.type = 'button';
      c.appendChild(el('span', 'my-tag', L.label(x.task)));
      c.appendChild(el('b', 'my-card-t', L.title(x)));
      var meta = [x.subject, x.grade ? x.grade + ' класс' : '', fmt(x.ts)].filter(Boolean).join(' · ');
      c.appendChild(el('span', 'my-meta', meta));
      if (x.note) c.appendChild(el('span', 'my-card-note', x.note));
      c.addEventListener('click', function () { open(x, true); });
      listEl.appendChild(c);
    });
    if (all.length && !items.length) listEl.appendChild(el('p', 'my-hint', T('Ничего не найдено. Измените запрос.')));
  }

  // ---- viewer
  function open(x, saved) {
    cur = x; curSaved = saved;
    $('myViewTitle').textContent = L.title(x);
    outEl.innerHTML = L.render(x.text);
    viewEl.hidden = false;
    $('myNote').value = x.note || '';
    $('myNote').parentNode.hidden = !saved;
    $('myDel').hidden = !saved;
    viewEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function close() { viewEl.hidden = true; cur = null; }
  $('myClose').addEventListener('click', close);

  $('myCopy').addEventListener('click', function () { var b = this; if (cur) L.copyText(cur.text).then(function () { flash(b, T('Скопировано')); }); });
  $('myWord').addEventListener('click', function () { if (cur) L.wordDownload(L.title(cur), outEl.innerHTML); });
  $('myPrint').addEventListener('click', function () {
    var w = window.open('', '_blank');
    if (!w) return;
    w.document.write('<!doctype html><meta charset="utf-8"><title>' + L.esc(L.title(cur)) + '</title><style>body{font:14px/1.5 Calibri,Arial,sans-serif;margin:24px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #666;padding:4px;vertical-align:top}h4{margin:14px 0 4px}</style>' + outEl.innerHTML);
    w.document.close(); w.focus(); setTimeout(function () { w.print(); }, 250);
  });
  $('myShare').addEventListener('click', function () { if (cur) L.shareFlow(cur, this); });
  $('myDel').addEventListener('click', function () {
    if (!cur || !curSaved) return;
    var item = cur;
    // Modal: names the material, Cancel first, red only on the confirm row
    ULConfirm({ title: T('Удалить материал?'), lead: L.title(item), confirm: T('Удалить с этого устройства'), note: T('Вернуть его будет нельзя') }).then(function (yes) {
      if (!yes) return;
      L.remove(item.id); close(); fillTypes(); draw();
      if (window.ULToast) ULToast(T('Материал удалён.'));
    });
  });
  $('myNote').addEventListener('change', function () { if (cur && curSaved) { L.setNote(cur.id, this.value); cur.note = this.value; draw(); } });

  $('mySearch').addEventListener('input', draw);
  $('myType').addEventListener('change', draw);

  // ---- backup file
  $('myExport').addEventListener('click', function () {
    var blob = new Blob([JSON.stringify({ app: 'ustaz-lab', v: 1, items: L.all() })], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'moi-materialy-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  });
  $('myImport').addEventListener('change', function () {
    var f = this.files && this.files[0], inp = this;
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      var added = 0;
      try {
        var d = JSON.parse(r.result), arr = Array.isArray(d) ? d : d.items;
        var have = {}; L.all().forEach(function (x) { have[x.id] = 1; });
        var merged = L.all();
        (arr || []).forEach(function (x) {
          if (!x || typeof x.text !== 'string' || have[x.id]) return;
          merged.push({ id: String(x.id || Date.now() + '' + added), ts: +x.ts || Date.now(), task: String(x.task || 'other'), subject: String(x.subject || ''), grade: String(x.grade || ''), topic: String(x.topic || ''), text: x.text.slice(0, 30000), note: String(x.note || '').slice(0, 300) });
          added++;
        });
        merged.sort(function (a, b) { return b.ts - a.ts; });
        L.store(merged.slice(0, 150));
        alert(added ? T('Добавлено материалов:') + ' ' + added : T('Новых материалов в файле нет.'));
      } catch (e) { alert(T('Не удалось прочитать файл. Нужна копия, сохранённая на этой странице.')); }
      inp.value = ''; fillTypes(); draw();
    };
    r.readAsText(f);
  });

  // ---- material that came by a link
  function fromHash() {
    var m = /^#s=(.+)$/.exec(location.hash);
    if (!m) return;
    L.unpack(m[1]).then(function (x) {
      bannerEl.hidden = false;
      bannerEl.innerHTML = '';
      bannerEl.appendChild(el('span', '', T('Коллега поделился с вами материалом:') + ' ' + L.title(x) + '. ' + T('Он пока не сохранён у вас.')));
      var b = el('button', 'ai-btn', T('Сохранить себе'));
      b.type = 'button';
      b.addEventListener('click', function () {
        var id = L.save(x);
        bannerEl.hidden = true;
        history.replaceState(null, '', location.pathname);
        x.id = id; open(x, true); fillTypes(); draw();
      });
      bannerEl.appendChild(b);
      open(x, false);
    }, function () {
      bannerEl.hidden = false;
      bannerEl.textContent = T('Ссылка повреждена или обрезана мессенджером. Попросите коллегу отправить её ещё раз.');
    });
  }

  // ---- favourite and recent tools
  function readList(k) { try { var a = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function toolCard(t, removable) {
    var a = el('a', 'my-tool');
    a.href = t.href; a.target = '_blank'; a.rel = 'noopener';
    a.appendChild(el('i', 'fas fa-puzzle-piece'));
    a.appendChild(el('span', '', T(t.title)));
    return a;
  }
  function drawTools() {
    var fav = readList('ul_fav'), rec = readList('ul_recent');
    var fe = $('myFavs'), re = $('myRecent');
    fe.innerHTML = ''; re.innerHTML = '';
    fav.forEach(function (t) { fe.appendChild(toolCard(t)); });
    var favIds = {}; fav.forEach(function (t) { favIds[t.id] = 1; });
    var recent = rec.filter(function (t) { return !favIds[t.id]; }).slice(0, 8);
    recent.forEach(function (t) { re.appendChild(toolCard(t)); });
    $('myRecentH').hidden = !recent.length;
    $('myFavEmpty').hidden = fav.length > 0 || recent.length > 0;
  }

  fillTypes(); draw(); drawTools(); fromHash();
  window.addEventListener('hashchange', fromHash);
})();
