/* Site shell: profile panel (Pro code, moving data between devices, other sections, sign out),
   the phone tab bar marker, and a shared "Share" helper. Everything stays in this browser. */
(function () {
  'use strict';
  var KK = document.documentElement.lang === 'kk';
  function T(ru, kk) { return KK ? kk : ru; }
  function get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function set(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); return true; } catch (e) { return false; } }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  if (document.querySelector('.tabbar')) document.body.classList.add('has-tabbar');

  // ---------- Share: the phone's own share sheet, otherwise copy the link ----------
  function toast(msg) {
    var t = document.createElement('div');
    t.setAttribute('role', 'status');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:3000;max-width:90vw;padding:12px 18px;border-radius:12px;background:#16302a;color:#fff;font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,.25)';
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2600);
  }
  window.ULShare = function (title, text, url) {
    if (navigator.share) {
      return navigator.share({ title: title, text: text, url: url }).catch(function () {});
    }
    var v = url || text || '';
    if (navigator.clipboard) {
      return navigator.clipboard.writeText(v).then(function () { toast(T('Ссылка скопирована. Вставьте её в чат.', 'Сілтеме көшірілді. Оны чатқа қойыңыз.')); });
    }
    window.prompt(T('Скопируйте ссылку', 'Сілтемені көшіріңіз'), v);
    return Promise.resolve();
  };
  window.ULToast = toast;

  // ---------- Profile ----------
  var LINKS = [
    ['/schools', 'school', T('Для школ', 'Мектептерге')],
    ['/pricing', 'tags', T('Тарифы и Pro', 'Тарифтер және Pro')],
    ['/for-teachers/seminar-webinar', 'chalkboard-teacher', T('Обучение', 'Оқыту')],
    ['/order', 'paper-plane', T('Заказать материал', 'Материал тапсырыс беру')],
    ['/attestation', 'award', T('Аттестация', 'Аттестаттау')],
    ['/for-teachers/help', 'question-circle', T('Помощь', 'Көмек')],
    ['/home/about', 'info-circle', T('О платформе', 'Платформа туралы')],
    ['/contacts', 'phone', T('Контакты', 'Байланыс')]
  ];
  var dlg;
  function build() {
    dlg = document.createElement('dialog');
    dlg.className = 'profile';
    dlg.setAttribute('aria-labelledby', 'profileTitle');
    dlg.innerHTML =
      '<div class="profile-in">' +
      '<div class="profile-head"><h2 id="profileTitle">' + T('Профиль', 'Профиль') + '</h2><button type="button" class="profile-close" aria-label="' + T('Закрыть', 'Жабу') + '">×</button></div>' +
      '<section><h3>' + T('Подписка Pro', 'Pro жазылымы') + '</h3>' +
      '<p>' + T('Без кода: все инструменты и 6 материалов ИИ в сутки. С кодом Pro: до 60 материалов в час.', 'Кодсыз: барлық құралдар және тәулігіне 6 ЖИ материалы. Pro кодымен: сағатына 60 материалға дейін.') + '</p>' +
      '<div class="row"><input type="text" id="pfCode" maxlength="60" autocomplete="off" placeholder="' + T('Код доступа', 'Қол жеткізу коды') + '" aria-label="' + T('Код Pro', 'Pro коды') + '"><button type="button" class="pbtn primary" id="pfCheck">' + T('Проверить', 'Тексеру') + '</button></div>' +
      '<div class="status" id="pfStatus" role="status"></div></section>' +
      '<section><h3>' + T('Мои данные', 'Менің деректерім') + '</h3>' +
      '<p>' + T('Уроки, материалы и избранное хранятся в этом браузере. Чтобы перенести их на другой компьютер, сохраните копию и загрузите её там.', 'Сабақтар, материалдар және таңдаулылар осы браузерде сақталады. Басқа компьютерге көшіру үшін көшірмені сақтап, сол жерде жүктеңіз.') + '</p>' +
      '<div class="row"><button type="button" class="pbtn" id="pfExport">' + T('Сохранить копию', 'Көшірмені сақтау') + '</button><label class="pbtn" style="display:inline-flex;align-items:center">' + T('Загрузить копию', 'Көшірмені жүктеу') + '<input type="file" id="pfImport" accept="application/json,.json" hidden></label></div>' +
      '<div class="status" id="pfDataStatus" role="status"></div></section>' +
      '<section><h3>' + T('Разделы', 'Бөлімдер') + '</h3><div class="profile-links">' +
      LINKS.map(function (l) { return '<a href="' + l[0] + '"><i class="fa fa-' + l[1] + '" aria-hidden="true"></i>' + esc(l[2]) + '</a>'; }).join('') +
      '</div></section>' +
      '<section><button type="button" class="logout" id="pfLogout">' + T('Выйти из аккаунта', 'Аккаунттан шығу') + '</button>' +
      '<p style="margin:8px 0 0">' + T('Код Pro будет удалён с этого устройства. Ваши материалы останутся.', 'Pro коды осы құрылғыдан өшіріледі. Материалдарыңыз сақталады.') + '</p></section>' +
      '</div>';
    document.body.appendChild(dlg);
    var $ = function (id) { return dlg.querySelector('#' + id); };
    dlg.querySelector('.profile-close').onclick = function () { dlg.close(); };
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });

    function status(id, cls, msg) { var el = $(id); el.className = 'status ' + cls; el.textContent = msg; }
    function syncCode() {
      var code = get('ai_code');
      $('pfCode').value = code;
      $('pfLogout').disabled = !code;
      $('pfLogout').style.opacity = code ? '1' : '.5';
      if (!code) status('pfStatus', '', T('Код не введён. Работает бесплатный доступ.', 'Код енгізілмеген. Тегін қолжетімділік жұмыс істейді.'));
    }
    $('pfCheck').onclick = function () {
      var code = $('pfCode').value.trim();
      if (!code) { set('ai_code', ''); syncCode(); return; }
      status('pfStatus', '', T('Проверяем…', 'Тексерілуде…'));
      fetch('/api/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: code }) })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (j && j.valid) { set('ai_code', code); syncCode(); status('pfStatus', 'ok', T('Код Pro подтверждён и сохранён на этом устройстве.', 'Pro коды расталды және осы құрылғыда сақталды.')); }
          else if (j && j.configured === false) status('pfStatus', 'warn', T('Проверка кодов на сайте ещё не настроена. Напишите нам.', 'Сайтта кодтарды тексеру әлі бапталмаған. Бізге жазыңыз.'));
          else status('pfStatus', 'err', T('Код не найден. Проверьте его или напишите нам.', 'Код табылмады. Оны тексеріңіз немесе бізге жазыңыз.'));
        })
        .catch(function () { status('pfStatus', 'err', T('Нет связи. Попробуйте ещё раз.', 'Байланыс жоқ. Қайталап көріңіз.')); });
    };
    $('pfLogout').onclick = function () {
      if (!confirm(T('Удалить код Pro с этого устройства? Материалы останутся.', 'Pro кодын осы құрылғыдан өшіру керек пе? Материалдар сақталады.'))) return;
      set('ai_code', '');
      syncCode();
      status('pfStatus', 'ok', T('Вы вышли. Код Pro удалён с этого устройства.', 'Сіз шықтыңыз. Pro коды осы құрылғыдан өшірілді.'));
    };
    // Copy of the teacher's data: every ul_* key of this site. The Pro code is not included.
    $('pfExport').onclick = function () {
      var data = {};
      try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^ul_/.test(k)) data[k] = localStorage.getItem(k); } } catch (e) {}
      var blob = new Blob([JSON.stringify({ app: 'ustaz-lab', saved: new Date().toISOString(), data: data })], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'ustaz-lab-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      status('pfDataStatus', 'ok', T('Копия сохранена в загрузки.', 'Көшірме жүктеулерге сақталды.'));
    };
    $('pfImport').onchange = function () {
      var f = this.files[0];
      if (!f) return;
      f.text().then(function (txt) {
        var j = JSON.parse(txt);
        if (!j || j.app !== 'ustaz-lab' || typeof j.data !== 'object') throw new Error('format');
        var keys = Object.keys(j.data).filter(function (k) { return /^ul_/.test(k); });
        if (!confirm(T('Загрузить копию? Данные этого браузера в тех же разделах будут заменены.', 'Көшірмені жүктеу керек пе? Осы браузердегі сол бөлімдердің деректері ауыстырылады.'))) return;
        keys.forEach(function (k) { localStorage.setItem(k, String(j.data[k])); });
        status('pfDataStatus', 'ok', T('Копия загружена. Обновите страницу.', 'Көшірме жүктелді. Бетті жаңартыңыз.'));
      }).catch(function () { status('pfDataStatus', 'err', T('Это не копия данных Ұстаз Лаб.', 'Бұл Ұстаз Лаб деректерінің көшірмесі емес.')); });
      this.value = '';
    };
    syncCode();
  }
  // ---------- Icon buttons: recognisable pictures with a short label under them ----------
  var ICONS = [
    [/^(Скачать в Word|Word|Word-қа жүктеу)$/, 'word', 'Word', 'Word'],
    [/^(Печать|Басып шығару)$/, 'print', 'Печать', 'Басып шығару'],
    [/^(Поделиться с коллегой|Поделиться|Әріптесімен бөлісу|Бөлісу)$/, 'share', 'Поделиться', 'Бөлісу'],
    [/^(Скопировать|Көшіру)$/, 'copy', 'Копировать', 'Көшіру'],
    [/^(В мои материалы|Материалдарыма|Менің материалдарыма)$/, 'save', 'Сохранить', 'Сақтау'],
    [/^(В WhatsApp|WhatsApp)$/, 'wa', 'WhatsApp', 'WhatsApp'],
    [/^Telegram$/, 'tg', 'Telegram', 'Telegram']
  ];
  var FA = { wa: 'fab fa-whatsapp', tg: 'fab fa-telegram-plane' };
  function decorate(b) {
    if ((b.classList.contains('act') && b.querySelector('.ico')) || b.closest('.site-header, .tabbar, dialog.profile, .site-footer')) return;
    var text = b.textContent.replace(/\s+/g, ' ').trim();
    for (var i = 0; i < ICONS.length; i++) {
      if (!ICONS[i][0].test(text)) continue;
      var kind = ICONS[i][1];
      b.classList.add('act');
      b.title = text;
      b.setAttribute('data-noi18n', '');
      b.innerHTML = '<span class="ico ico-' + kind + '" aria-hidden="true">' + (FA[kind] ? '<i class="' + FA[kind] + '"></i>' : '') + '</span><span>' + esc(T(ICONS[i][2], ICONS[i][3])) + '</span>';
      if (kind === 'print' && !b.classList.contains('small') && !(b.previousElementSibling && b.previousElementSibling.classList.contains('act-pdf'))) addPdf(b);
      return;
    }
  }
  // PDF: the browser's print window, where "Save as PDF" is one of the printers
  function addPdf(printBtn) {
    var p = document.createElement('button');
    p.type = 'button';
    p.className = 'act act-pdf';
    p.setAttribute('data-noi18n', '');
    p.title = T('Сохранить как PDF', 'PDF ретінде сақтау');
    p.innerHTML = '<span class="ico ico-pdf" aria-hidden="true"></span><span>PDF</span>';
    p.addEventListener('click', function () {
      toast(T('В окне печати выберите «Сохранить как PDF».', 'Басып шығару терезесінде «PDF ретінде сақтау» таңдаңыз.'));
      setTimeout(function () { printBtn.click(); }, 700);
    });
    printBtn.parentNode.insertBefore(p, printBtn);
  }
  function scan(root) {
    if (!root.querySelectorAll) return;
    Array.prototype.forEach.call(root.querySelectorAll('button, a.ai-btn'), decorate);
  }
  var main = document.querySelector('main') || document.body;
  scan(main);
  new MutationObserver(function (list) {
    list.forEach(function (m) { if (m.target.matches && m.target.matches('button.act, a.act')) decorate(m.target); Array.prototype.forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) { if (n.matches('button, a.ai-btn')) decorate(n); scan(n); } }); });
  }).observe(main, { childList: true, subtree: true });

  function openProfile() {
    if (!dlg) build();
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-profile]');
    if (b) { e.preventDefault(); openProfile(); }
  });
  if (location.hash === '#profile') openProfile();
})();
