/* Tools use the same Animata buttons as the site: the shared library maps each button to its purpose. */
(function () {
  if (document.querySelector('link[href*="an-buttons.css"]')) return;
  var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/assets/css/an-buttons.css?v=10';
  document.head.appendChild(l);
  var s = document.createElement('script'); s.src = '/assets/js/an-buttons.js?v=5'; s.defer = true;
  document.head.appendChild(s);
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
/* Match the site's wordmark without adding a second Home or Catalog link.
   Keep the actual tool header, game surfaces, actions and local footer intact. */
(function () {
  if (!/^\/app\/[a-z0-9-]+\.html$/.test(location.pathname) ||
      new URLSearchParams(location.search).get('embed') === '1') return;
  function add() {
    if (document.getElementById('ulBrand')) return;
    var footer = document.querySelector('footer.app-footer');
    var home = footer && footer.querySelector('a[href="/"]');
    if (!home) {
      var homes = document.querySelectorAll('a[href="/"]');
      if (homes.length !== 1) return;
      home = homes[0]; // Spinner uses a separate navigation row below its form.
    }
    var styles = document.createElement('link');
    styles.rel = 'stylesheet'; styles.href = '/assets/css/tool-brand.css?v=3';
    document.head.appendChild(styles);
    var kk = document.documentElement.lang === 'kk' || (window.UL_I18N && window.UL_I18N.lang === 'kk');
    var strip = document.createElement('div'), inner = document.createElement('div');
    strip.className = 'ul-tool-brand-strip no-print';
    home.id = 'ulBrand'; home.className = 'an-skip';
    home.removeAttribute('data-key'); // Function Plotter otherwise rewrites the wordmark as plain text.
    home.setAttribute('data-noi18n', '');
    home.setAttribute('aria-label', kk ? 'Ұстаз Лаб — басты бет' : 'Ұстаз Лаб — главная страница');
    home.replaceChildren();
    var logo = document.createElement('img');
    logo.src = '/images/logo.svg?v=7'; logo.alt = ''; logo.width = 155; logo.height = 38;
    var tagline = document.createElement('span');
    tagline.className = 'ul-tool-brand-tagline'; tagline.setAttribute('aria-hidden', 'true');
    tagline.textContent = kk ? 'Мұғалімдерге арналған платформа' : 'Платформа для учителей';
    home.append(logo, tagline);
    inner.appendChild(home);
    var back=document.createElement('a');
    back.className='ul-catalog-return'; back.setAttribute('data-noi18n','');
    back.href='/for-teachers/app/?lang='+(kk?'kk':'ru');
    // The decoration moves, never the hit target or either language's label.
    var arrow=document.createElement('span');
    arrow.className='ul-return-arrow'; arrow.setAttribute('aria-hidden','true'); arrow.textContent='←';
    back.append(arrow, document.createTextNode(kk?' Каталогқа':' В каталог'));
    inner.appendChild(back); strip.appendChild(inner);
    // If a teacher activates the new link during loading, wait for its short-lived history handshake.
    var wiring=import('/assets/js/catalog-return.js?v=1').catch(()=>{});
    back.addEventListener('click',function(e){
      if(window.ULCatalogReturn?.follow || e.button!==0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)return;
      e.preventDefault();
      wiring.then(()=>window.ULCatalogReturn?.follow ? window.ULCatalogReturn.follow() : location.replace(back.href));
    });
    document.body.prepend(strip);
    if (footer) footer.classList.add('ul-tool-footer');

    // Economy uses two position:fixed screens. Keep the same link in the normal
    // flow of their active container, not underneath it or hovering over actions.
    if (location.pathname === '/app/economic-simulator.html') {
      var menu = document.getElementById('main-menu'), game = document.getElementById('game-screen');
      var achievements = document.getElementById('achievements-screen');
      var achievementsContent = achievements && achievements.querySelector('.achievements-container');
      if (menu && game && achievementsContent) {
        function mountEconomyBrand() {
          var destination = game.classList.contains('active') ? game :
            (achievements.classList.contains('active') ? achievementsContent : document.body);
          if (strip.parentElement !== destination) destination.prepend(strip);
        }
        var observer = new MutationObserver(mountEconomyBrand);
        [menu, game, achievements].forEach(function (screen) {
          observer.observe(screen, { attributes: true, attributeFilter: ['class'] });
        });
        mountEconomyBrand();
      }
    }

    // Nine old fake logo badges: keep a Catalog shortcut if this is its only
    // header occurrence, and remove only a redundant badge or former host label.
    var badge = document.querySelector('header.app-header .app-brand-badge');
    if (badge) {
      var catalog = badge.closest('a[href="/for-teachers/app"]');
      var header = badge.closest('header');
      if (!catalog || Array.prototype.some.call(header.querySelectorAll('a[href="/for-teachers/app"]'),
        function (a) { return a !== catalog; })) {
        var superseded = catalog || badge;
        superseded.hidden = true;
        superseded.setAttribute('data-ul-replaced-brand', '');
      } else {
        catalog.setAttribute('data-noi18n', '');
        catalog.setAttribute('aria-label', kk ? 'Құралдар каталогы' : 'Каталог инструментов');
        badge.textContent = kk ? 'Құралдар' : 'Каталог';
      }
    }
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
    b.id = 'ulOffline'; b.className = 'ul-inline-offline';
    b.innerHTML = '<span role="status"></span><button type="button" class="ul-inline-action an-skip">×</button>';
    b.firstChild.textContent = kk ? 'Интернет жоқ. Осы құрылғыда сақталған беттер мен деректер қолжетімді.' : 'Нет интернета. Доступны страницы и данные, сохранённые на этом устройстве.';
    b.lastChild.setAttribute('aria-label', kk ? 'Жабу' : 'Закрыть');
    b.lastChild.onclick = function () { b.remove(); };
    if (window.UL_I18N && window.UL_I18N.mountToolChrome) window.UL_I18N.mountToolChrome(b,false);
    else document.body.prepend(b);
  }
  addEventListener('offline', strip);
  addEventListener('online', function () { saved = false; strip(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', strip); else strip();
})();
