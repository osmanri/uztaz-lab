/* Ustaz Lab tools: one set of action icons, document marks, feedback messages and small safety fixes.
   Loaded only on /app/ pages (from brand.js). It adds to a page and never removes anything the tool made.
   Icons: simple 24px outline shapes drawn for this project in the style of Lucide (lucide.dev, ISC licence). */
(function () {
  'use strict';
  if (window.ULToolUI) return;

  function lang() {
    var l = (window.UL_I18N && window.UL_I18N.lang) || document.documentElement.lang || 'ru';
    return l === 'kk' || l === 'en' ? l : 'ru';
  }
  function T(ru, kk, en) { var l = lang(); return l === 'kk' ? kk : l === 'en' ? (en || ru) : ru; }

  /* ---------- icons ---------- */
  var P = {
    plus: '<path d="M5 12h14M12 5v14"/>',
    pencil: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6M14 11v6"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5M12 3v12"/>',
    share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="m16 6-4-4-4 4M12 2v13"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    duplicate: '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"/><path d="M15 12v6M12 15h6"/>',
    print: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    back: '<path d="m12 19-7-7 7-7M19 12H5"/>',
    repeat: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
    restart: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    play: '<path d="M6 3l14 9-14 9z"/>',
    pause: '<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>',
    stop: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
    skip: '<path d="M5 4l10 8-10 8z"/><path d="M19 5v14"/>',
    gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    expand: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
    compress: '<path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/>',
    eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><path d="m2 2 20 20"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    shuffle: '<path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22"/><path d="m18 2 4 4-4 4"/><path d="M2 6h1.9c1.5 0 2.9.9 3.6 2.2"/><path d="M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8"/><path d="m18 14 4 4-4 4"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    filter: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01"/>',
    bulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6M10 22h4"/>',
    home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>'
  };
  var SPRITE_ID = 'ulToolIcons';
  function sprite() {
    if (document.getElementById(SPRITE_ID) || !document.body) return;
    var s = '<svg id="' + SPRITE_ID + '" xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">';
    for (var k in P) s += '<symbol id="ulic-' + k + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + P[k] + '</symbol>';
    var d = document.createElement('div'); d.innerHTML = s + '</svg>';
    document.body.appendChild(d.firstChild);
  }
  function icon(name) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('class', 'ul-ic'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    s.setAttribute('viewBox', '0 0 24 24');
    var u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    u.setAttributeNS('http://www.w3.org/1999/xlink', 'href', '#ulic-' + name);
    u.setAttribute('href', '#ulic-' + name);
    s.appendChild(u);
    return s;
  }

  /* ---------- which button gets which icon (RU, KK, EN; first match wins) ---------- */
  var RULES = [
    ['compress', /^(выйти из (полного|полноэкранного)|толық экраннан шығу|exit fullscreen|exit full screen)/],
    ['expand', /^(на весь экран|во весь экран|полный экран|полноэкранный|толық экран|full ?screen)/],
    ['bulb', /^(загрузить|вставить|показать|открыть|жүктеу|көрсету|load|try|use)?\s*(пример|демо|үлгі|demo|example|sample)/],
    ['bulb', /^(подсказка|кеңес|hint)/],
    ['pause', /^(пауза|кідіріс|pause)/],
    ['stop', /^(стоп|остановить|тоқтат|stop)/],
    ['restart', /^(сброс|сбросить|нөлдеу|reset|заново|начать заново|сначала|рестарт|restart|қайта бастау|новый круг|жаңа айналым|новая игра|жаңа ойын|ещё раз|еще раз|снова|тағы бір рет|play again|new game)/],
    ['repeat', /^(повторить|қайталау|retry|repeat)/],
    ['skip', /^(пропустить|өткізіп|skip)/],
    ['play', /^(старт|начать|начни|бастау|играть|сыграть|ойнау|ойна|start|play|запустить|продолжить|жалғастыр|resume|вращать|крутить|айналдыр|spin)/],
    ['duplicate', /^(дублировать|создать копию|копия|дубликат|duplicate|клонир)/],
    ['copy', /^(скопировать|копировать|копир|көшір|copy)/],
    ['share', /^(поделиться|бөлісу|share)/],
    ['print', /(печат|басып шығ|print)/],
    ['trash', /^(удалить|убрать|өшір|жою|delete|remove|очистить|тазала|clear|стереть)/],
    ['pencil', /^(редактир|изменить|правка|өзгерт|өңде|edit|rename|переименов)/],
    ['download', /^(скачать|жүктеп алу|download|экспорт|export|сохранить (в|как|набор|результат|файл|поле))/],
    ['upload', /^(загрузить|импорт|выбрать файл|жүктеу|upload|import|открыть файл)/],
    ['save', /^(сохранить|сақта|save)/],
    ['plus', /^(добавить|добавь|создать|создай|новый|новая|новое|қосу|қос|жаңа|құру|add|create|new)(\s|$)/],
    ['back', /^(назад|артқа|back|вернуться|предыдущ|алдыңғы|previous)/],
    ['home', /^(в основное меню|в главное меню|на главную|в каталог|басты мәзір|каталог)/],
    ['gear', /(настройк|баптау|settings)/],
    ['eyeOff', /^(скрыть ответ|жауапты жасыр|hide answer)/],
    ['eye', /^(показать ответ|жауапты көрсет|show answer)/],
    ['check', /^(проверить|проверка|тексер|check)/],
    ['shuffle', /(случайн|жребий|жеребьёв|жеребьев|перемешать|перемешив|араласт|shuffle|random|рандом)/],
    ['search', /^(найти|поиск|іздеу|search)/],
    ['filter', /^(фильтр|сүзгі|filter)/],
    ['help', /^(помощь|справка|как играть|как пользоваться|нұсқаулық|көмек|help)/]
  ];
  // Document marks: a coloured tile that matches the real file format
  var DOCS = [
    ['w', 'W', /(\bword\b|\.docx\b|\bdocx\b)/],
    ['x', 'X', /(\bexcel\b|\.xlsx\b|\bxlsx\b)/],
    ['p', 'P', /(powerpoint|\.pptx\b|\bpptx\b)/],
    ['csv', 'CSV', /\bcsv\b/],
    ['png', 'PNG', /\bpng\b/],
    ['json', '{ }', /\bjson\b/],
    ['pdf', 'PDF', /\bpdf\b/]
  ];
  var VERB = /^(скачать|жүктеп алу|download|экспорт|export|сохранить|сақта|save|открыть|распечатать|жүктеу)/;

  var SKIP = '[role=tab],[role=menuitem],[role=option],[role=switch],[role=radio],.lang-switcher,[data-site-languages],.nav-link,.nav-mode-btn,.tab-btn,.preset-pill,.stepper-btn,.ui-switch,.ul-confirm,dialog,.leaflet-control,.ul-no-ic';
  var SIDE_ICON = 'i.fa,i.fas,i.far,i.fab,i[class*="fa-"],.ui-ico,svg:not(.ul-ic),img';

  function label(el) {
    var t = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!/[A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]/.test(t)) t = (el.getAttribute('aria-label') || el.getAttribute('title') || '').trim();
    return t.toLowerCase().replace(/^[^a-zа-яёәғқңөұүһі0-9]+/, '').replace(/[.:!…]+$/, '');
  }
  function dense(el) {
    var p = el.parentElement;
    if (!p || p.children.length < 12) return false;
    var c = String(el.className).replace(/\s+/g, ' ');
    var same = 0;
    for (var i = 0; i < p.children.length; i++) if (String(p.children[i].className).replace(/\s+/g, ' ') === c) same++;
    return same >= 12;
  }
  function chooser(el) {
    var p = el.parentElement;
    if (!p) return false;
    if (p.matches('[role=tablist],.nav-tabs,.nav-pills,.segmented,.btn-group,.tabs,.mode-switch,.toggle-group')) return true;
    var sibs = p.querySelectorAll(':scope > button');
    if (sibs.length < 3) return false;
    for (var i = 0; i < sibs.length; i++) {
      var s = sibs[i];
      if (s.classList.contains('active') || s.classList.contains('selected') || s.getAttribute('aria-pressed') === 'true' || s.getAttribute('aria-selected') === 'true') return true;
    }
    return false;
  }
  function plan(el) {
    var t = label(el);
    if (!t || t.length > 44 || t.split(' ').length > 6) return null;
    var i, d;
    for (i = 0; i < DOCS.length; i++) {
      d = DOCS[i];
      if (d[2].test(t) && (VERB.test(t) || t.split(' ').length <= 3) && !/(печат|басып|print)/.test(t)) return {doc: d};
    }
    for (i = 0; i < RULES.length; i++) if (RULES[i][1].test(t)) return {name: RULES[i][0]};
    return null;
  }
  function enhance(el) {
    if (el.nodeType !== 1 || !el.matches('button,a.btn,[role=button]')) return;
    if (el.matches(SKIP) || el.closest(SKIP) || el.querySelector('div,p,h1,h2,h3,h4,img.card-img')) return;
    var had = el.__ulic;
    printHint(el);
    var pl = plan(el);
    if (!pl || dense(el) || chooser(el)) { if (had) clear(el); return; }
    // emoji or a symbol used as the icon: leave it, the tool decides
    var raw = (el.textContent || '').trim();
    if (/^[^\p{L}\p{N}]/u.test(raw) && !el.querySelector(SIDE_ICON)) return;
    var key = pl.doc ? 'doc-' + pl.doc[0] : pl.name;
    if (had === key && el.__ulnode && el.__ulnode.parentNode === el) return;
    clear(el);
    var node;
    if (pl.doc) {
      node = document.createElement('span');
      node.className = 'ul-doc ul-doc-' + pl.doc[0]; node.setAttribute('aria-hidden', 'true'); node.textContent = pl.doc[1];
    } else node = icon(pl.name);
    el.insertBefore(node, el.firstChild);
    el.setAttribute('data-ul-ic', key);
    el.__ulic = key; el.__ulnode = node;
  }
  // "Print / Save as PDF" only opens the browser's print window: say where the PDF comes from
  var PDF_PRINT = /(печат[^]*pdf|pdf[^]*печат|басып[^]*pdf|pdf[^]*(басып|сақта)|print[^]*pdf)/;
  function printHint(el) {
    if (!el.matches('button,a.btn') || el.__ulhint || !PDF_PRINT.test(label(el))) return;
    el.__ulhint = 1;
    var n = document.createElement('span');
    n.className = 'ul-hint ul-hint-print';
    n.textContent = T('Откроется окно печати. Чтобы получить файл, выберите принтер «Сохранить как PDF».',
      'Басып шығару терезесі ашылады. Файл алу үшін «PDF ретінде сақтау» принтерін таңдаңыз.',
      'The print window opens. To get a file, choose the printer “Save as PDF”.');
    if (el.parentNode) el.parentNode.insertBefore(n, el.nextSibling);
  }
  function clear(el) {
    if (el.__ulnode && el.__ulnode.parentNode === el) el.removeChild(el.__ulnode);
    el.removeAttribute('data-ul-ic'); el.__ulic = null; el.__ulnode = null;
  }

  /* ---------- touch size: dense grids are marked so they keep their own size ---------- */
  function markDense(root) {
    var list = root.querySelectorAll('button');
    for (var i = 0; i < list.length; i++) {
      var p = list[i].parentElement;
      if (p && !p.__ulDense && p.children.length >= 12 && dense(list[i])) { p.__ulDense = 1; p.classList.add('ul-dense'); }
    }
  }
  var mq = window.matchMedia ? matchMedia('(max-width:768px)') : null;
  function fixInputs(root) {
    if (!mq || !mq.matches) return;
    var list = root.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]):not([type=hidden]),select,textarea');
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e.classList.contains('ul-fs16')) continue;
      if (parseFloat(getComputedStyle(e).fontSize) < 16) e.classList.add('ul-fs16');
    }
  }

  function scan(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.matches && root.matches('button,a.btn,[role=button]')) enhance(root);
    var list = root.querySelectorAll ? root.querySelectorAll('button,a.btn,[role=button]') : [];
    for (var i = 0; i < list.length; i++) enhance(list[i]);
    markDense(root); fixInputs(root);
  }

  /* ---------- feedback: one polite message line, the same everywhere ---------- */
  var toastEl, toastTimer;
  function toast(msg, kind) {
    if (!document.body) return;
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'ul-toast'; toastEl.setAttribute('role', 'status'); toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    clearTimeout(toastTimer);
    toastEl.setAttribute('data-kind', kind || 'ok');
    toastEl.textContent = '';
    if (kind !== 'err' && kind !== 'info') {
      var ck = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      ck.setAttribute('viewBox', '0 0 24 24'); ck.setAttribute('class', 'ul-toast-ck'); ck.setAttribute('aria-hidden', 'true');
      ck.innerHTML = '<path d="M20 6 9 17l-5-5" pathLength="1"/>';
      toastEl.appendChild(ck);
    }
    toastEl.appendChild(document.createTextNode(msg));
    toastEl.classList.remove('on'); void toastEl.offsetWidth; toastEl.classList.add('on');
    toastTimer = setTimeout(function () { toastEl.classList.remove('on'); }, Math.min(7000, Math.max(kind === 'err' ? 4000 : 2400, msg.length * 55)));
  }
  // Copy text with the same answer everywhere: "Скопировано" or a way out when the browser refuses
  function copy(text, okMsg) {
    function ok() { toast(okMsg || T('Скопировано', 'Көшірілді', 'Copied')); return true; }
    function fail() { toast(T('Не удалось скопировать. Выделите текст и нажмите Ctrl+C.', 'Көшіру мүмкін болмады. Мәтінді белгілеп, Ctrl+C басыңыз.', 'Could not copy. Select the text and press Ctrl+C.'), 'err'); return false; }
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(ok, fail);
    try {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
      document.body.appendChild(ta); ta.select(); var done = document.execCommand('copy'); ta.remove();
      return Promise.resolve(done ? ok() : fail());
    } catch (e) { return Promise.resolve(fail()); }
  }

  /* Several tools copy without handling a refusal (permission denied, frames, old browsers): nothing happened and nothing was said.
     Now a refused copy is retried the old way, and if that fails too the teacher gets one clear message; the tool's "copied" text is not shown for a copy that did not happen. */
  (function () {
    var cb = navigator.clipboard, orig = cb && cb.writeText ? cb.writeText.bind(cb) : null;
    function legacy(text) {
      try {
        var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy'); ta.remove(); return ok;
      } catch (e) { return false; }
    }
    function safe(text) {
      var attempt = orig ? orig(text) : Promise.reject(new Error('no clipboard'));
      return attempt.catch(function (err) {
        if (legacy(String(text))) return;
        toast(T('Не удалось скопировать. Выделите текст и нажмите Ctrl+C.', 'Көшіру мүмкін болмады. Мәтінді белгілеп, Ctrl+C басыңыз.', 'Could not copy. Select the text and press Ctrl+C.'), 'err');
        return new Promise(function () {});
      });
    }
    try {
      if (cb) cb.writeText = safe;
      else Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: safe}});
    } catch (e) {}
  })();

  /* ---------- alert(): the browser's blocking window becomes a message inside the page ---------- */
  function tr(s) { try { return lang() === 'kk' && window.UL_I18N && UL_I18N.t ? UL_I18N.t(s) : s; } catch (e) { return s; } }
  function kindOf(s) {
    if (/ошибок нет|қателер жоқ/i.test(s)) return 'ok';
    if (/ошибк|не удалось|не найден|недостаточно|нельзя|заполните|введите|добавьте|выберите|должн|пожалуйста|не осталось|пуст|не сходится|қате|мүмкін емес|толтырыңыз|енгізіңіз|error|invalid|failed/i.test(s)) return 'err';
    if (/успешн|скопирован|сохран|сәтті|көшірілді|saved|copied|правильно|верно|отлично/i.test(s)) return 'ok';
    return 'info';
  }
  function notice(msg) {
    var s = tr(String(msg == null ? '' : msg));
    if (!document.body) return;
    if (s.length <= 140 && s.indexOf('\n') < 0) return toast(s, kindOf(s));
    var d = document.createElement('dialog');
    d.className = 'ul-notice';
    var p = document.createElement('p'); p.textContent = s;
    var b = document.createElement('button'); b.type = 'button'; b.textContent = T('Понятно', 'Түсінікті', 'OK');
    b.setAttribute('data-an', 'none');
    d.appendChild(p); d.appendChild(b);
    function done() { if (d.open) d.close(); d.remove(); }
    b.addEventListener('click', done);
    d.addEventListener('cancel', function () { setTimeout(done, 0); });
    document.body.appendChild(d);
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
    b.focus();
  }
  window.alert = notice;

  function init() {
    sprite();
    scan(document.body);
    var queue = [], raf = 0;
    function flush() {
      raf = 0;
      var q = queue; queue = [];
      for (var i = 0; i < q.length; i++) if (q[i].isConnected) scan(q[i]);
    }
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'childList') {
          for (var j = 0; j < m.addedNodes.length; j++) {
            var n = m.addedNodes[j];
            if (n.nodeType === 1 && !(n.classList && (n.classList.contains('ul-ic') || n.classList.contains('ul-doc') || n.classList.contains('ul-toast')))) queue.push(n);
            else if (n.nodeType === 3 && m.target.nodeType === 1) queue.push(m.target.closest('button,a.btn,[role=button]') || m.target);
          }
        } else if (m.type === 'characterData' && m.target.parentElement) {
          var b = m.target.parentElement.closest('button,a.btn,[role=button]');
          if (b) queue.push(b);
        }
      }
      if (queue.length && !raf) raf = requestAnimationFrame(flush);
    }).observe(document.body, {childList: true, subtree: true, characterData: true});
    if (mq && mq.addEventListener) mq.addEventListener('change', function () { fixInputs(document.body); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  window.ULToolUI = {toast: toast, copy: copy, icon: icon, scan: scan};
  window.ulToast = toast;
})();
