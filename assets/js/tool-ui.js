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
    home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
    minus: '<path d="M5 12h14"/>',
    volume: '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14"/>',
    dice: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1" fill="currentColor"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    bolt: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
    tools: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    chart: '<path d="M18 20V10M12 20V4M6 20v-6"/>',
    scale: '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1z"/><path d="M7 21h10M12 3v18M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-1.02 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98 1.02 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    rocket: '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
    folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z"/>',
    file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M8 13h8M8 17h8"/>',
    flask: '<path d="M10 2v7.31L4.5 19a2 2 0 0 0 1.73 3h11.54A2 2 0 0 0 19.5 19L14 9.31V2M8.5 2h7M7 16h10"/>',
    map: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    crown: '<path d="m2 4 3 12h14l3-12-6 3-4-5-4 5z"/><path d="M5 20h14"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
    volumeOff: '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m22 9-6 6M16 9l6 6"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>'
  };
  /* Emoji that tools used as button icons -> the same icon set (only functional ones; content emoji such as subjects stay as they are) */
  var EMO = {
    '✕': 'close', '✖': 'close', '❌': 'close', '🖨': 'print', '🔍': 'search', '✏': 'pencil', '🔄': 'repeat', '🔁': 'repeat',
    '↺': 'restart', '↻': 'restart', '🎯': 'target', '📥': 'download', '📤': 'upload', '🗑': 'trash', '🚀': 'rocket',
    '📖': 'book', '📚': 'book', '🔊': 'volume', '🔈': 'volume', '🔇': 'volumeOff', '🛠': 'tools', '🔧': 'tools', '⚡': 'bolt', '📋': 'copy', '🏠': 'home',
    '⚖': 'scale', '💡': 'bulb', '🏆': 'trophy', '⛶': 'expand', '🎲': 'dice', '➕': 'plus', '➖': 'minus', '💾': 'save',
    '🖼': 'image', '📷': 'image', '📊': 'chart', '📈': 'chart', '📉': 'chart', '⏸': 'pause', '▶': 'play', '🚪': 'back',
    '↩': 'back', '📁': 'folder', '📄': 'file', '📑': 'file', '🧪': 'flask', '🔬': 'flask', '🗺': 'map', '⚙': 'gear',
    '❓': 'help', '✅': 'check', '👁': 'eye', '📍': 'pin', '🌐': 'globe', '🌍': 'globe', '🌎': 'globe', '🌏': 'globe', '👑': 'crown', '⏳': 'clock', '⏱': 'clock'
  };
  // Pages where emoji are the content (pictograms, cards), not button decoration
  var EMO_OFF = /\/app\/(aac-board|visual-schedule|syllable-builder)(\.html)?$/;
  var EMO_RE = /^[\s ]*((?:\p{Extended_Pictographic}|[✕✖✗✘⛶↺↻⟲⟳▶◀▸◂⏸⏹])(?:️|‍\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*)[\s ]*/u;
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
    ['grid', /^(каталог приложений|каталог|қолданбалар каталогы)/],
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
  var BTN = 'button,a.btn,label.btn,a.btn-icon,a.icon-ctrl-btn,[role=button],[role=tab],.nav-btn,.tab-btn';
  var SKIP_EMO = '.ul-confirm,dialog,.leaflet-control,.ul-no-ic,[role=switch],[role=radio],[role=option],[role=menuitem],.lang-switcher,[data-site-languages],.preset-pill,.stepper-btn,.ui-switch,.nav-mode-btn';
  var ARIA = {
    close: ['Закрыть', 'Жабу', 'Close'], expand: ['На весь экран', 'Толық экран', 'Full screen'], volume: ['Озвучить', 'Дыбыстау', 'Play sound'],
    plus: ['Добавить', 'Қосу', 'Add'], minus: ['Убрать', 'Алу', 'Remove'], print: ['Печать', 'Басып шығару', 'Print'], trash: ['Удалить', 'Жою', 'Delete'],
    restart: ['Заново', 'Қайтадан', 'Restart'], repeat: ['Повторить', 'Қайталау', 'Repeat'], pencil: ['Изменить', 'Өзгерту', 'Edit'],
    help: ['Подсказка', 'Көмек', 'Help'], search: ['Найти', 'Іздеу', 'Search'], copy: ['Копировать', 'Көшіру', 'Copy'], back: ['Назад', 'Артқа', 'Back'],
    bulb: ['Подсказка', 'Кеңес', 'Hint'], pause: ['Пауза', 'Кідіріс', 'Pause'], play: ['Старт', 'Бастау', 'Start'], gear: ['Настройки', 'Баптаулар', 'Settings'],
    save: ['Сохранить', 'Сақтау', 'Save'], eye: ['Показать', 'Көрсету', 'Show']
  };
  function firstText(el) {
    var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), n;
    while ((n = w.nextNode())) if (/\S/.test(n.data)) return n;
    return null;
  }
  function leadEmoji(el) {
    if (EMO_OFF.test(location.pathname)) return null;
    var n = firstText(el);
    if (!n) return null;
    // the emoji must come before any element that carries text (icons are not text)
    var m = EMO_RE.exec(n.data);
    if (!m) return null;
    return {node: n, key: m[1].replace(/️/g, ''), re: m};
  }
  var kkWait = 0;
  // Remove the emoji from the label. In Kazakh the full label is translated first, because the dictionary keys include the emoji.
  function stripEmoji(el, em) {
    var n = em.node, v = n.data;
    if (lang() === 'kk') {
      if (!window.UL_KK && kkWait++ < 40) { setTimeout(function () { if (el.isConnected) enhance(el); }, 150); return false; }
      var one = v.replace(/\s+/g, ' ').trim(), t = tr(one);
      if (t && t !== one) v = ' ' + t + ' ';
    }
    var rest = v.replace(EMO_RE, '');
    n.data = rest;
    var p = n.parentNode;
    // the emoji sat alone in its own element (often one the tool updates later, e.g. a sound on/off mark): keep the element, only hide it
    if (!/\S/.test(rest) && p && p !== el && p.childNodes.length === 1) p.style.display = 'none';
    return true;
  }
  function enhance(el) {
    if (el.nodeType !== 1 || !el.matches(BTN)) return;
    if (el.closest('.ul-confirm,dialog,.leaflet-control,.ul-no-ic') || el.querySelector('div,p,h1,h2,h3,h4,img.card-img')) return;
    var had = el.__ulic;
    printHint(el);
    var skipped = el.matches(SKIP) || el.closest(SKIP);
    var pl = skipped ? null : plan(el);
    var ok = pl && !dense(el) && !chooser(el);
    var hasSide = el.querySelector(SIDE_ICON);
    var em = (!hasSide && !el.matches(SKIP_EMO) && !el.closest(SKIP_EMO)) ? leadEmoji(el) : null;
    if (em && !EMO[em.key]) em = null;
    if (!ok) pl = em ? {name: EMO[em.key]} : (el.__ulemo && el.__ulemoText === (el.textContent || '') ? {name: el.__ulemo} : null);
    if (!pl) { if (had) clear(el); return; }
    // a symbol (not an emoji we know) used as the icon: leave it, the tool decides
    if (!em) {
      var raw = (el.textContent || '').trim();
      if (!(el.__ulemo && el.__ulemoText === (el.textContent || '')) && /^[^\p{L}\p{N}]/u.test(raw) && !hasSide) return;
    }
    if (em) {
      if (!stripEmoji(el, em)) return;
      if (!ok) { el.__ulemo = pl.name; }
      else el.__ulemo = null;
      el.__ulemoText = el.textContent || '';
      if (!/[A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]/.test(el.__ulemoText) && !el.getAttribute('aria-label')) {
        var a = ARIA[ok ? pl.name : EMO[em.key]];
        el.setAttribute('aria-label', el.getAttribute('title') || (a ? T(a[0], a[1], a[2]) : ''));
      }
    }
    var key = pl.doc ? 'doc-' + pl.doc[0] : pl.name;
    if (had === key && el.__ulnode && el.__ulnode.parentNode === el) return;
    clear(el);
    var node;
    if (pl.doc) {
      node = document.createElement('span');
      node.className = 'ul-doc ul-doc-' + pl.doc[0]; node.setAttribute('aria-hidden', 'true'); node.textContent = pl.doc[1];
    } else node = icon(pl.name);
    el.insertBefore(node, el.firstChild);
    // the tool's own icon sitting inside a wrapper (<span class="btn-icon"><i class="fas ..."></i></span>) is hidden too: one icon per button
    var own = el.querySelectorAll('i[class*="fa-"],svg:not(.ul-ic)');
    for (var q = 0; q < own.length; q++) {
      var w = own[q];
      while (w.parentNode && w.parentNode !== el) w = w.parentNode;
      if (w !== node && w.parentNode === el && w !== own[q] && !(w.textContent || '').trim()) w.classList.add('ul-own-ic');
    }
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
    var par = el.parentNode;
    if (!par) return;
    var ps = par.nodeType === 1 ? getComputedStyle(par) : null;
    if (ps && /flex/.test(ps.display) && ps.flexDirection.indexOf('row') === 0 && par.children.length > 1 && par.parentNode) {
      // button sits in a title/button row: the hint goes under the whole row, so the row keeps its layout
      n.className += ' ul-hint-row';
      par.parentNode.insertBefore(n, par.nextSibling);
    } else {
      par.insertBefore(n, el.nextSibling);
    }
  }
  function clear(el) {
    if (el.__ulnode && el.__ulnode.parentNode === el) el.removeChild(el.__ulnode);
    var hid = el.querySelectorAll('.ul-own-ic');
    for (var h = 0; h < hid.length; h++) hid[h].classList.remove('ul-own-ic');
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
    if (root.matches && root.matches(BTN)) enhance(root);
    var list = root.querySelectorAll ? root.querySelectorAll(BTN) : [];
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
        // the browser refused: show the text, already selected, so it can be copied by hand
        showText(T('Не удалось скопировать автоматически. Скопируйте текст вручную (Ctrl+C):', 'Автоматты көшіру мүмкін болмады. Мәтінді қолмен көшіріңіз (Ctrl+C):', 'Could not copy automatically. Copy the text by hand (Ctrl+C):'), String(text));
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

  /* ask(): replaces prompt(). Resolves with the entered text, or null when cancelled.
     o: {value, type:'number'|'text', min, max, step, ok, validate(text)->error text or ''} */
  function ask(message, o) {
    o = o || {};
    return new Promise(function (done) {
      var d = document.createElement('dialog'); d.className = 'ul-notice ul-ask';
      var p = document.createElement('p'); p.textContent = tr(String(message));
      var inp = document.createElement('input'); inp.type = o.type || 'text';
      if (o.type === 'number') inp.inputMode = 'numeric';
      ['min', 'max', 'step'].forEach(function (k) { if (o[k] != null) inp[k] = o[k]; });
      if (o.value != null) inp.value = o.value;
      inp.setAttribute('aria-label', p.textContent);
      var err = document.createElement('p'); err.className = 'ul-ask-err'; err.setAttribute('role', 'alert');
      var row = document.createElement('div'); row.className = 'ul-ask-row';
      var no = document.createElement('button'); no.type = 'button'; no.className = 'ul-ask-no'; no.setAttribute('data-an', 'none'); no.textContent = T('Отмена', 'Болдырмау', 'Cancel');
      var yes = document.createElement('button'); yes.type = 'button'; yes.setAttribute('data-an', 'none'); yes.textContent = o.ok || T('Готово', 'Дайын', 'OK');
      row.appendChild(no); row.appendChild(yes);
      d.appendChild(p); d.appendChild(inp); d.appendChild(err); d.appendChild(row);
      var opener = document.activeElement, fin = false;
      function finish(v) {
        if (fin) return; fin = true;
        if (d.open) d.close(); d.remove();
        if (opener && opener.focus) opener.focus();
        done(v);
      }
      function submit() {
        var v = inp.value.trim(), msg = o.validate ? o.validate(v) : '';
        if (msg) { err.textContent = msg; inp.focus(); return; }
        finish(v);
      }
      yes.addEventListener('click', submit);
      no.addEventListener('click', function () { finish(null); });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
      d.addEventListener('cancel', function (e) { e.preventDefault(); finish(null); });
      d.addEventListener('click', function (e) { if (e.target === d) finish(null); });
      document.body.appendChild(d);
      if (d.showModal) d.showModal(); else d.setAttribute('open', '');
      inp.focus(); if (inp.select) inp.select();
    });
  }
  /* showText(): replaces prompt('Copy by hand:', text). The text is selected so Ctrl+C works. */
  function showText(message, text) {
    var d = document.createElement('dialog'); d.className = 'ul-notice ul-ask';
    var p = document.createElement('p'); p.textContent = tr(String(message));
    var ta = document.createElement('textarea'); ta.readOnly = true; ta.value = text; ta.setAttribute('aria-label', p.textContent);
    var row = document.createElement('div'); row.className = 'ul-ask-row';
    var ok = document.createElement('button'); ok.type = 'button'; ok.setAttribute('data-an', 'none'); ok.textContent = T('Закрыть', 'Жабу', 'Close');
    row.appendChild(ok); d.appendChild(p); d.appendChild(ta); d.appendChild(row);
    function done() { if (d.open) d.close(); d.remove(); }
    ok.addEventListener('click', done);
    d.addEventListener('cancel', function () { setTimeout(done, 0); });
    document.body.appendChild(d);
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
    ta.focus(); ta.select();
  }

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
            else if (n.nodeType === 3 && m.target.nodeType === 1) queue.push(m.target.closest(BTN) || m.target);
          }
        } else if (m.type === 'characterData' && m.target.parentElement) {
          var b = m.target.parentElement.closest(BTN);
          if (b) queue.push(b);
        }
      }
      if (queue.length && !raf) raf = requestAnimationFrame(flush);
    }).observe(document.body, {childList: true, subtree: true, characterData: true});
    if (mq && mq.addEventListener) mq.addEventListener('change', function () { fixInputs(document.body); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  window.ULToolUI = {toast: toast, copy: copy, icon: icon, scan: scan, ask: ask, showText: showText};
  window.ulToast = toast;
})();
