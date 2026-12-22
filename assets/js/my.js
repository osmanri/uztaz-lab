window.ULPrivate.ready.then(() => {
/* "Мои материалы": library of saved AI materials, favourite and recent tools, sharing by link, backup file.
   Everything lives in this browser (window.ULPrivate.local). */
(function () {
  var L = window.ULLib;
  if (!L) return;
  var $ = function (id) { return document.getElementById(id); };
  var listEl = $('myList'), emptyEl = $('myEmpty'), barEl = $('myBar'), viewEl = $('myView'), outEl = $('myOut');
  var bannerEl = $('myBanner');
  var T = function (x) { return window.UL_I18N && UL_I18N.t ? UL_I18N.t(x) : x; };
  var cur = null, kv = { has: false, html: function () { return ''; }, text: function () { return ''; }, name: function (n) { return n; } };       // the item that is open now (saved or shared)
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
    var kept = works();
    emptyEl.hidden = all.length > 0 || kept > 0;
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

  // ---- lessons and СОР/СОЧ kept on this device: the newest first, one tap opens the work
  function works() {
    var KK = document.documentElement.lang === 'kk', t = function (ru, kk) { return KK ? kk : ru; };
    var host = $('myWorks'), rows = [], sor = null, plans = [];
    if (!host) return 0;
    try { plans = JSON.parse(window.ULPrivate.local.getItem('ul_planner') || '[]'); } catch (e) {}
    try { sor = JSON.parse(window.ULPrivate.local.getItem('ul_sor_workspace') || 'null'); } catch (e) {}
    var kinds = { bundle: t('Урок', 'Сабақ'), week: t('План на неделю', 'Апталық жоспар'), bridge: t('Заметка об уроке', 'Сабақ жазбасы') };
    (Array.isArray(plans) ? plans : []).forEach(function (r) {
      if (!r || !r.id || !r.parts || !kinds[r.task]) return;
      rows.push({ tag: kinds[r.task], title: r.topic || kinds[r.task], meta: [r.subject, r.grade, r.date], href: '/lesson#resume=' + encodeURIComponent(r.id) });
    });
    (sor && Array.isArray(sor.works) ? sor.works : []).forEach(function (w) {
      if (!w || !w.id) return;
      var kind = KK ? (w.kind === 'СОЧ' ? 'ТЖБ' : 'БЖБ') : w.kind;
      rows.push({ tag: kind, title: w.section || w.subject || kind, meta: [w.subject, w.grade], href: '/sor-builder', sor: w.id });
    });
    host.innerHTML = '';
    rows.slice(0, 60).forEach(function (r) {
      var a = el('a', 'my-card');
      a.href = r.href;
      a.appendChild(el('span', 'my-tag', r.tag));
      a.appendChild(el('b', 'my-card-t', String(r.title)));
      a.appendChild(el('span', 'my-meta', r.meta.filter(Boolean).join(' · ')));
      // The builder opens its current work: make the chosen one current first.
      if (r.sor) a.addEventListener('click', function () {
        try {
          var p = JSON.parse(window.ULPrivate.local.getItem('ul_sor_workspace'));
          if (p.works.some(function (w) { return w.id === r.sor; })) { p.current = r.sor; window.ULPrivate.local.setItem('ul_sor_workspace', JSON.stringify(p)); }
        } catch (e) {}
      });
      host.appendChild(a);
    });
    return rows.length;
  }

  // ---- viewer
  function open(x, saved) {
    cur = x; curSaved = saved;
    $('myViewTitle').textContent = L.title(x);
    outEl.innerHTML = L.render(x.text);
    kv = L.keyView(outEl);
    viewEl.hidden = false;
    $('myNote').value = x.note || '';
    $('myNote').parentNode.hidden = !saved;
    $('myDel').hidden = !saved;
    viewEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function close() { viewEl.hidden = true; cur = null; }
  $('myClose').addEventListener('click', close);

  // copy, Word, PDF and print take only what the tab shows: without answers unless the teacher chose "Ответы учителю"
  $('myCopy').addEventListener('click', function () { var b = this; if (cur) L.copyText(kv.has ? kv.text() : cur.text).then(function () { flash(b, T('Скопировано')); }); });
  $('myWord').addEventListener('click', function () { if (cur) L.wordDownload(kv.name(L.title(cur)), kv.html()); });
  $('myPrint').addEventListener('click', function () { if (cur) L.printHtml(kv.name(L.title(cur)), kv.html()); });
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

  // ---- backup file: one copy of everything the teacher keeps here (shell.js, ULBackup), to move it to another computer
  const archiveImport=$('myImport');
  if(archiveImport){
    archiveImport.disabled=true;
  }
  $('myExport').addEventListener('click', function () { if (window.ULBackup) ULBackup.save(); });
  $('myImport').addEventListener('change', function () {
    var f = this.files && this.files[0], inp = this;
    inp.value = '';
    if (!f || !window.ULBackup) return;
    ULBackup.load(f).then(function (r) {
      fillTypes(); draw(); drawTools();
      if (window.ULToast) ULToast(ULBackup.say(r).replace(/ ?(Обновите страницу|Оларды көру үшін)[^.]*\./, ''));
    }, function () { alert(T('Не удалось прочитать файл. Нужна копия, сохранённая на этой странице.')); });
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
  function readList(k) { try { var a = JSON.parse(window.ULPrivate.local.getItem(k) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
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
  window.addEventListener('ul:kept', draw);
  window.addEventListener('ul:private-change', draw);
})();

});
