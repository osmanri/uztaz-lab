/* Tools use the same Animata buttons as the site: the shared library maps each button to its purpose. */
(function () {
  if (document.querySelector('link[href*="an-buttons.css"]')) return;
  var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/assets/css/an-buttons.css?v=8';
  document.head.appendChild(l);
  var s = document.createElement('script'); s.src = '/assets/js/an-buttons.js?v=3'; s.defer = true;
  document.head.appendChild(s);
  // Icons for actions, document marks and messages, the same on every tool (tools only)
  var c = document.createElement('link'); c.rel = 'stylesheet'; c.href = '/assets/css/tool-ui.css?v=2';
  document.head.appendChild(c);
  var u = document.createElement('script'); u.src = '/assets/js/tool-ui.js?v=2'; u.defer = true;
  document.head.appendChild(u);
})();
/* CSV for Excel in Kazakhstan and Russia: the tools write ordinary comma CSV; ulExcelCsv turns it into what Excel opens
   correctly on a double click: a UTF-8 BOM (otherwise Cyrillic turns into garbage), ";" between columns (the regional list
   separator; with "," everything lands in one column), a decimal comma in numbers, CRLF line ends. */
window.ulExcelCsv = function (text) {
  text = String(text).replace(/^\ufeff/, '');
  var rows = [], row = [], cell = '', q = false, i, ch;
  for (i = 0; i < text.length; i++) {
    ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return '\ufeff' + rows.map(function (r) {
    return r.map(function (v) {
      if (/^-?\d+\.\d+$/.test(v)) v = v.replace('.', ',');
      return /[;"\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    }).join(';');
  }).join('\r\n') + '\r\n';
};
/* One confirmation window for all tools, instead of the browser's confirm(): it is translated, it names the action on
   its buttons, it works in messenger browsers that hide system dialogs, and Esc or a tap outside means "Отмена".
   ulConfirm(message, {ok}) resolves true or false. */
(function () {
  var KK = {
    'Удалить эту карточку из набора?': 'Бұл карточканы жинақтан жою керек пе?',
    'Вы уверены, что хотите очистить весь набор?': 'Бүкіл жинақты тазалау керек пе?',
    'Загрузить демонстрационный набор «Информатика»? Текущие слова будут заменены.': '«Информатика» үлгі жинағын жүктеу керек пе? Қазіргі сөздер ауыстырылады.',
    'Вы уверены, что хотите удалить все слова из набора?': 'Жинақтағы барлық сөзді жою керек пе?',
    'Очистить все введенные вами ответы?': 'Енгізген барлық жауабыңызды тазалау керек пе?',
    'У вас уже есть работа. Хотите сменить её?': 'Сізде жұмыс бар. Оны ауыстырғыңыз келе ме?',
    'Вы уверены, что хотите уволиться?': 'Жұмыстан шығуды растайсыз ба?',
    'Снять депозит досрочно? Потеряете накопленные проценты!': 'Депозитті мерзімінен бұрын алу керек пе? Жинақталған пайыздар жоғалады!',
    'Удалить эту колонку? Заметки из неё будут перемещены в первую колонку.': 'Бұл бағанды жою керек пе? Ондағы жазбалар бірінші бағанға ауыстырылады.',
    'Вы уверены, что хотите полностью очистить все заметки на доске?': 'Тақтадағы барлық жазбаны толық тазалау керек пе?',
    'Завершить текущую битву и перейти к итогам?': 'Қазіргі шайқасты аяқтап, қорытындыға өту керек пе?',
    'Сбросить накопленную статистику?': 'Жиналған статистиканы нөлдеу керек пе?',
    'Очистить поле ввода?': 'Енгізу өрісін тазалау керек пе?'
  };
  function kk() { return document.documentElement.lang === 'kk' || (window.UL_I18N && window.UL_I18N.lang === 'kk'); }
  window.ulConfirm = function (message, o) {
    o = o || {};
    var k = kk(), text = k && KK[message] ? KK[message] : message;
    return new Promise(function (done) {
      var d = document.createElement('dialog');
      d.setAttribute('aria-labelledby', 'ulcT');
      d.style.cssText = 'max-width:min(420px,92vw);border:0;border-radius:16px;padding:20px;box-shadow:0 20px 50px rgba(0,0,0,.35);font:16px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#000';
      d.innerHTML = '<p id="ulcT" style="margin:0 0 16px;font-weight:600"></p><div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end">' +
        '<button type="button" data-v="0" style="min-height:44px;padding:0 18px;border-radius:10px;border:1px solid #d4d4d4;background:#fff;color:#000;font:inherit;cursor:pointer"></button>' +
        '<button type="button" data-v="1" style="min-height:44px;padding:0 18px;border-radius:10px;border:0;background:#b3261e;color:#fff;font:inherit;font-weight:600;cursor:pointer"></button></div>';
      d.querySelector('p').textContent = text;
      d.querySelector('[data-v="0"]').textContent = k ? 'Болдырмау' : 'Отмена';
      d.querySelector('[data-v="1"]').textContent = o.ok || (k ? 'Иә, жалғастыру' : 'Да, продолжить');
      var opener = document.activeElement, finished = false;
      // the answer is given here, not in the dialog's "close" event, which some pages never receive
      function finish(v) {
        if (finished) return;
        finished = true;
        if (d.open) d.close();
        d.remove();
        if (opener && opener.focus) opener.focus();
        done(v);
      }
      d.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('button[data-v]');
        if (b) finish(b.getAttribute('data-v') === '1');
        else if (e.target === d) finish(false);
      });
      d.addEventListener('cancel', function (e) { e.preventDefault(); finish(false); });   // Esc
      d.addEventListener('close', function () { finish(false); });
      document.body.appendChild(d);
      if (d.showModal) { d.showModal(); d.querySelector('[data-v="0"]').focus(); }
      else { d.remove(); done(window.confirm(text)); }   // very old browsers: the system window
    });
  };
})();
/* Shared fixes for all tools, found by the button audit:
   - a label written right before its field is tied to it, so the field has a name for screen readers and a tap on the label focuses it;
   - on touch screens the small header buttons (language, sound, full screen, print) get a 44 px target; with a mouse at least 24 px;
   - on screens up to 400 px rows of buttons wrap instead of running off the right edge. */
(function () {
  function labels() {
    Array.prototype.forEach.call(document.querySelectorAll('label:not([for])'), function (l, i) {
      var f = l.nextElementSibling;
      if (!f || !/^(INPUT|SELECT|TEXTAREA)$/.test(f.tagName) || f.type === 'hidden' || l.querySelector('input,select,textarea')) return;
      if (!f.id) f.id = 'ul-f-' + i;
      l.htmlFor = f.id;
    });
  }
  // a close button that shows only "✕" or "×" is read aloud as "multiplication sign"; it gets the name "Закрыть"
  function closeNames() {
    Array.prototype.forEach.call(document.querySelectorAll('button:not([aria-label])'), function (b) {
      if (/^[✕×✖xX]$/.test(b.textContent.trim()) && !b.querySelector('img,svg')) b.setAttribute('aria-label', 'Закрыть');
    });
  }
  var css = '@media (pointer:coarse){' +
      '.lang-btn,.lang-switch,.icon-action-btn,.icon-header-btn,.icon-ctrl-btn,.btn-icon,.btn-sm,.theme-swatch,.modal-close-btn,.step-delete-btn,#btnLangRu,#btnLangKz,#btnLangKk,#btnLangEn,.btn-outline-secondary,.btn-problem-action,.btn-icon-action,.math-key-btn,.hud-btn,.stepper-btn,.btn-tool,.note-action-btn,.btn-fav-star,.tool-btn,.icon-btn,.numpad-key,.key-btn,.term-clear-btn,.cat-pill{min-height:44px!important;min-width:44px!important}' +
      '.footer-link{display:inline-flex!important;align-items:center;min-height:44px}}' +
    '.app-header a,header nav a,.breadcrumbs a,.breadcrumb a,.footer-links a{display:inline-flex;align-items:center;min-height:24px}' +
    '@media (pointer:coarse){.footer-links a{min-height:44px}.modal-close-btn{min-width:44px!important;min-height:44px!important}}' +
    '@media (pointer:fine){.lang-btn,.lang-switch,.btn-sm,.footer-link,.step-delete-btn,.modal-close-btn,.cat-pill,.note-action-btn,.term-clear-btn{min-height:24px;min-width:24px}.footer-link{display:inline-flex;align-items:center}}' +
    '@media (max-width:400px){body>main,body>header,body>section,body>div{min-width:0!important;max-width:100%!important}' +
      '.lang-switcher,.header-right,.toolbar-group,.strip-actions-group,.mode-pill-toggle,.form-selectors-wrap,.tab-group,.d-flex,.sentence-strip-card,.controls-panel-card,.app-header{flex-wrap:wrap}.header-right,.toolbar-group,.strip-actions-group,.form-selectors-wrap,.toolbar-row{min-width:0;max-width:100%}.reading-grid{grid-template-columns:minmax(0,1fr)!important}.reading-grid>*{min-width:0;max-width:100%}.game-board{grid-template-columns:repeat(4,minmax(0,1fr))!important}.game-board .cell{min-width:0;padding:12px 4px}.toolbar-group>*,.form-selectors-wrap>*,.form-group-inline,.form-group-inline>*,.ui-select,.ui-input{min-width:0!important;max-width:100%!important}table.tf-table{display:block;max-width:100%;overflow-x:auto}}';
  function add() {
    labels();
    closeNames();
    if (document.getElementById('ulFix')) return;
    var st = document.createElement('style');
    st.id = 'ulFix';
    st.textContent = css;
    document.head.appendChild(st);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
})();
/* A quiet brand line at the end of every tool: the mark plus a link back to the catalog.
   It sits in the normal page flow, so it never covers the tool. Hidden in print and with ?embed=1. */
(function () {
  if (/[?&]embed=1/.test(location.search) || document.getElementById('ulBrand')) return;
  function add() {
    if (document.getElementById('ulBrand')) return;
    var a = document.createElement('a');
    a.id = 'ulBrand';
    a.href = '/for-teachers/app';
    a.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:8px;margin:18px auto 14px;padding:6px 12px;width:max-content;max-width:92%;border-radius:20px;font:600 13px/1.2 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#000;background:rgba(255,255,255,.95);text-decoration:none;box-shadow:0 1px 4px rgba(0,0,0,.18)';
    var i = document.createElement('img');
    i.src = '/images/favicon.svg?v=6'; i.alt = ''; i.width = 22; i.height = 22;
    i.style.cssText = 'display:block;width:22px;height:22px;border-radius:6px';
    var t = document.createElement('span');
    t.textContent = 'Ustaz Lab · все инструменты';
    a.appendChild(i); a.appendChild(t);
    var s = document.createElement('style');
    s.textContent = '@media print{#ulBrand{display:none!important}}';
    document.head.appendChild(s);
    document.body.appendChild(a);
  }
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
})();
/* Without internet: the whole site, these tools included, is kept in this browser by /sw.js (registered here too,
   for teachers who open a tool straight from a search). While offline a short notice says what still works. */
(function () {
  if (!('serviceWorker' in navigator) || !(location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) return;
  navigator.serviceWorker.register('/sw.js').then(function () { return navigator.serviceWorker.ready; }).then(function (r) {
    var w = navigator.serviceWorker.controller || r.active;
    if (!w) return;
    w.postMessage({ type: 'warm', urls: performance.getEntriesByType('resource').map(function (x) { return x.name; }) });
    w.postMessage({ type: 'status' });
  }).catch(function () {});
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({ type: 'status' });
  });
  var saved = false;
  try { var nav = performance.getEntriesByType('navigation')[0]; saved = !!(nav && nav.serverTiming && nav.serverTiming.some(function (t) { return t.name === 'ul-saved'; })); } catch (e) {}
  function strip() {
    var b = document.getElementById('ulOffline');
    if (navigator.onLine && !saved) { if (b) b.remove(); return; }
    if (b || !document.body) return;
    var kk = document.documentElement.lang === 'kk';
    b = document.createElement('div');
    b.id = 'ulOffline'; b.setAttribute('role', 'status');
    b.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:99999;width:min(560px,calc(100vw - 24px));display:flex;gap:10px;align-items:center;padding:10px 10px 10px 14px;border-radius:14px;background:#fef3c7;border:1.5px solid #fcd34d;color:#000;font:600 14px/1.4 system-ui,sans-serif;box-shadow:0 10px 28px -10px rgba(0,0,0,.35)';
    b.innerHTML = '<span style="flex:1"></span><button type="button" style="border:0;background:none;font-size:20px;line-height:1;cursor:pointer;color:#000;padding:4px 8px">×</button>';
    b.firstChild.textContent = kk ? 'Интернет жоқ. Құрал жұмыс істейді, деректер осы браузерде сақталады.' : 'Нет интернета. Инструмент работает, данные сохраняются в этом браузере.';
    setTimeout(function () { b.remove(); }, 8000); // a short notice: it must not cover the tool's own buttons
    b.lastChild.setAttribute('aria-label', kk ? 'Жабу' : 'Закрыть');
    b.lastChild.onclick = function () { b.remove(); };
    document.body.appendChild(b);
  }
  addEventListener('offline', strip);
  addEventListener('online', function () { saved = false; strip(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', strip); else strip();
})();
