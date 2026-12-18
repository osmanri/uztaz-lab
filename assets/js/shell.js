/* Site shell: profile panel (Pro code, moving data between devices, other sections, sign out),
   the phone tab bar marker, and a shared "Share" helper. Teacher files use a separate, private cloud account. */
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
    t.style.cssText = 'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:3000;max-width:90vw;padding:12px 18px;border-radius:12px;background:#1d4ed8;color:#fff;font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,.25)';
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
  // Form labels written next to their field (not around it) are tied to it: screen readers name the field, a tap on the label focuses it
  Array.prototype.forEach.call(document.querySelectorAll('label.form-label:not([for])'), function (l, i) {
    var f = l.nextElementSibling;
    if (!f || !/^(INPUT|SELECT|TEXTAREA)$/.test(f.tagName) || f.type === 'hidden' || l.querySelector('input,select,textarea')) return;
    if (!f.id) f.id = 'ul-field-' + i;
    l.htmlFor = f.id;
  });

  // ---------- Profile ----------
  var LINKS = [
    ['/schools', 'school', T('Для школ', 'Мектептерге')],
    ['/pricing', 'tags', T('Тарифы и Pro', 'Тарифтер және Pro')],
    ['/for-teachers/seminar-webinar', 'chalkboard-teacher', T('Обучение', 'Оқыту')],
    ['/order', 'paper-plane', T('Заказать материал', 'Материал тапсырыс беру')],
    ['/attestation', 'award', T('Аттестация', 'Аттестаттау')],
    ['/help', 'question-circle', T('Помощь', 'Көмек')],
    ['/home/about', 'info-circle', T('О платформе', 'Платформа туралы')],
    ['/contacts', 'phone', T('Контакты', 'Байланыс')]
  ];
  // Cloud sessions are separate from local lesson drafts and the Pro code.
  var accountKey = 'teacher-session', exitKey = 'teacher-signout';
  function account() {
    try { return JSON.parse(localStorage.getItem(accountKey) || sessionStorage.getItem(accountKey)); } catch (_) { return null; }
  }
  var idleKey='teacher-last-active', idleLimit=15*60*1000;
  function schoolSession(e) {
    try {
      if (!sessionStorage.getItem(accountKey) || localStorage.getItem(accountKey)) return;
      var last=Number(sessionStorage.getItem(idleKey)), now=Date.now();
      if (last && now-last>=idleLimit) {
        window.ULFilesExit();
        return;
      }
      if (!last || (e && e.isTrusted && now-last>1000)) sessionStorage.setItem(idleKey,String(now));
    } catch (_) {}
  }
  function clearFiles() {
    var previous=account();
    if(previous?.user?.id){
      localStorage.removeItem('lessons:'+previous.user.id);
      sessionStorage.removeItem('lessons:'+previous.user.id);
    }
    sessionStorage.removeItem(idleKey);
    window.dispatchEvent(new Event('teacher-exit'));
    sessionStorage.removeItem(accountKey);
    localStorage.removeItem(accountKey);
    if (window.indexedDB) indexedDB.deleteDatabase('teacher-files');
  }
  window.ULFilesExit = function () {
    var auth = account();
    clearFiles();
    set(exitKey, String(Date.now()));
    if (auth && navigator.onLine) {
      import('./files-config.js?v=1').then(function (c) {
        return fetch(c.endpoint + '/auth/v1/logout?scope=local', {method:'POST', keepalive:true,
          headers:{apikey:c.anon, Authorization:'Bearer '+auth.access_token}});
      }).catch(function () {});
    }
    if (dlg && dlg.open) dlg.close();
  };
  schoolSession();
  setInterval(schoolSession, 10000);
  ['keydown','pointerdown','touchstart','wheel'].forEach(function(name){
    document.addEventListener(name,schoolSession,{passive:true,capture:true});
  });
  window.addEventListener('pageshow',function(){schoolSession();});
  document.addEventListener('visibilitychange',function(){schoolSession();});
  window.addEventListener('storage', function(e) {
    if (e.key === exitKey) { sessionStorage.removeItem(accountKey); window.dispatchEvent(new Event('teacher-exit')); if (dlg && dlg.open) dlg.close(); }
  });
  window.addEventListener('pageshow', function(e){
    if (e.persisted && document.getElementById('teacherFiles')) location.reload();
  });
  // Only a pointer gesture that begins and ends on the actual backdrop dismisses a dialog.
  function dismissOutside(d) {
    let began=false;
    const outside=e=>{const r=d.getBoundingClientRect();return e.target===d &&
      (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom);};
    d.addEventListener('pointerdown',e=>{began=outside(e);});
    d.addEventListener('click',e=>{if(began && outside(e))d.close();began=false;});
  }
  const dialogStyle=document.createElement('link');dialogStyle.rel='stylesheet';
  dialogStyle.href='/assets/css/dialogs.css?v=1';document.head.append(dialogStyle);
  var profileOpener;
  var dlg;
  function build() {
    dlg = document.createElement('dialog');
    dlg.className = 'profile';
    dlg.setAttribute('aria-labelledby', 'profileTitle');
    dlg.innerHTML =
      '<div class="profile-in">' +
      '<div class="profile-head"><h2 id="profileTitle">' + T('Профиль', 'Профиль') + '</h2><button type="button" class="profile-close" aria-label="' + T('Закрыть', 'Жабу') + '">' + svg('close') + '</button></div>' +
      '<section><a class="pbtn primary" id="pfFiles" href="/my#teacherFiles"></a><button type="button" class="pbtn" id="pfFilesExit"></button></section>' +
      '<section><h3>' + T('Подписка Pro', 'Pro жазылымы') + '</h3>' +
      '<p>' + T('Без кода: все инструменты и 6 материалов ИИ в сутки. С кодом Pro: до 60 материалов в час.', 'Кодсыз: барлық құралдар және тәулігіне 6 ЖИ материалы. Pro кодымен: сағатына 60 материалға дейін.') + '</p>' +
      '<div class="row"><input type="text" id="pfCode" maxlength="60" autocomplete="off" aria-describedby="pfStatus" placeholder="' + T('Код доступа', 'Қол жеткізу коды') + '" aria-label="' + T('Код Pro', 'Pro коды') + '"><button type="button" class="pbtn primary" id="pfCheck">' + T('Проверить', 'Тексеру') + '</button></div>' +
      '<div class="status" id="pfStatus" role="status"></div></section>' +
      '<section><h3>' + T('Мои данные', 'Менің деректерім') + '</h3>' +
      '<p>' + T('Уроки, материалы и избранное хранятся в этом браузере. Чтобы перенести их на другой компьютер, сохраните копию и загрузите её там.', 'Сабақтар, материалдар және таңдаулылар осы браузерде сақталады. Басқа компьютерге көшіру үшін көшірмені сақтап, сол жерде жүктеңіз.') + '</p>' +
      '<div class="row"><button type="button" class="pbtn" id="pfExport">' + T('Сохранить копию', 'Көшірмені сақтау') + '</button><label class="pbtn" style="display:inline-flex;align-items:center">' + T('Загрузить копию', 'Көшірмені жүктеу') + '<input type="file" id="pfImport" accept="application/json,.json" hidden></label></div>' +
      '<div class="status" id="pfDataStatus" role="status"></div></section>' +
      '<section class="off-card" data-offline-card></section>' +
      '<section><h3>' + T('Разделы', 'Бөлімдер') + '</h3><div class="profile-links">' +
      LINKS.map(function (l) { return '<a href="' + l[0] + '"><i class="fa fa-' + l[1] + '" aria-hidden="true"></i>' + esc(l[2]) + '</a>'; }).join('') +
      '</div></section>' +
      '<section><button type="button" class="logout" id="pfLogout" data-action="logout">' + svg('logout') + '<span>' + T('Выйти из аккаунта', 'Аккаунттан шығу') + '</span></button>' +
      '<p style="margin:8px 0 0">' + T('Выход удалит код Pro и офлайн-копии облачных файлов. Местные уроки останутся.', 'Pro коды мен бұлттағы файлдардың офлайн көшірмелері осы құрылғыдан өшіріледі. Материалдарыңыз сақталады.') + '</p></section>' +
      '</div>';
    document.body.appendChild(dlg);
    var $ = function (id) { return dlg.querySelector('#' + id); };
    dlg.querySelector('.profile-close').onclick = function () { dlg.close(); };
    dismissOutside(dlg);
    dlg.addEventListener('close',()=>{if(!dlg.open && profileOpener?.isConnected)profileOpener.focus({preventScroll:true});});

    function status(id, cls, msg) { var el = $(id); el.className = 'status ' + cls; el.textContent = msg; }
    function syncCode() {
      var code = get('ai_code');
      $('pfCode').value = code;
      if (!code) status('pfStatus', '', T('Код не введён. Работает бесплатный доступ.', 'Код енгізілмеген. Тегін қолжетімділік жұмыс істейді.'));
    }
    $('pfCheck').onclick = function () {
      var code = $('pfCode').value.trim();
      if (!code) { set('ai_code', ''); syncCode(); return; }
      status('pfStatus', '', '');
      ULStatus(this, { busy: T('Проверяем…', 'Тексерілуде…'), done: T('Подтверждён', 'Расталды'), fail: T('Повторить', 'Қайталау') }, function () {
        return fetch('/api/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: code }) })
          .then(function (r) { return r.json(); })
          .then(function (j) {
            if (j && j.valid) { set('ai_code', code); syncCode(); status('pfStatus', 'ok', T('Код Pro подтверждён и сохранён на этом устройстве.', 'Pro коды расталды және осы құрылғыда сақталды.')); return true; }
            if (j && j.configured === false) status('pfStatus', 'warn', T('Проверка кодов на сайте ещё не настроена. Напишите нам.', 'Сайтта кодтарды тексеру әлі бапталмаған. Бізге жазыңыз.'));
            else status('pfStatus', 'err', T('Код не найден. Проверьте его или напишите нам.', 'Код табылмады. Оны тексеріңіз немесе бізге жазыңыз.'));
            return false;
          }, function () { status('pfStatus', 'err', T('Нет связи. Код остался в поле, попробуйте ещё раз.', 'Байланыс жоқ. Код өрісте қалды, қайталап көріңіз.')); return false; });
      });
    };
    $('pfLogout').onclick = function () {
      ULSheet.open(T('Выйти из аккаунта?', 'Аккаунттан шығасыз ба?'), T('Офлайн-копии облачных файлов и код Pro удалятся. Местные уроки и материалы останутся в этом браузере.', 'Pro коды мен бұлттағы файлдардың офлайн көшірмелері осы құрылғыдан өшіріледі. Сабақтар мен материалдар осы браузерде қалады.'), [
        { icon: 'back', label: T('Остаться в профиле', 'Профильде қалу'), run: function (say, d) { d.close(); } },
        { icon: 'logout', label: T('Выйти из аккаунта', 'Аккаунттан шығу'), danger: true, run: function (say, d) {
          window.ULFilesExit();
          set('ai_code', '');
          d.close();
          syncCode();
          status('pfStatus', 'ok', T('Вы вышли. Код Pro удалён с этого устройства.', 'Сіз шықтыңыз. Pro коды осы құрылғыдан өшірілді.'));
        } },
        // On someone else's computer the teacher's lessons should not stay behind
        { icon: 'logout', label: T('Выйти и удалить мои данные', 'Шығу және деректерімді өшіру'), note: T('На этом компьютере удалятся уроки, работы, заметки, данные тренажёров и избранное. Отменить нельзя.', 'Осы браузерден сабақтар, жұмыстар, жазбалар, жаттығу деректері және таңдаулылар өшіріледі. Қайтару мүмкін емес.'), danger: true, run: function (say, d) {
          try {
            window.ULFilesExit();
            Object.keys(localStorage).forEach(function (k) {
              if (k !== 'ul_lang' && (/^(ul_|ustazlab_|code_debugger_edit_|python_code_)/.test(k) ||
                  k === 'economicSimulatorSave' || k === 'ai_code')) localStorage.removeItem(k);
            });
            sessionStorage.clear();
          } catch (e) {
            say(T('Не удалось полностью удалить данные. Очистите данные сайта в браузере.', 'Деректер толық өшірілмеді. Браузердегі сайт деректерін тазалаңыз.'));
            return;
          }
          // Discard pending saves and remove open materials, including notes kept in memory.
          window.dispatchEvent(new Event('ul:clear-data'));
          location.replace(location.pathname);
        } }
      ]);
    };
    // One copy of everything the teacher keeps in this browser (see ULBackup below)
    $('pfExport').onclick = function () {
      ULBackup.save();
      status('pfDataStatus', 'ok', T('Копия сохранена в загрузки. Загрузите её на другом компьютере здесь же, в профиле.', 'Көшірме жүктеулерге сақталды. Оны басқа компьютерде осы профильде жүктеңіз.'));
    };
    $('pfImport').onchange = function () {
      var f = this.files[0];
      this.value = '';
      if (!f) return;
      ULBackup.load(f).then(function (r) {
        status('pfDataStatus', 'ok', ULBackup.say(r));
      }, function () { status('pfDataStatus', 'err', T('Это не копия данных Ұстаз Лаб.', 'Бұл Ұстаз Лаб деректерінің көшірмесі емес.')); });
    };
    offRenderAll();
    syncCode();
  }
  // ---------- Sheet: a panel with a list of choices (a bottom sheet on the phone) ----------
  // rows: {icon, label, note, danger, run(feedback)}; run may return a promise; the panel stays open for feedback.
  var sheet, opener;
  window.ULSheet = {
    open: function (title, lead, rows) {
      if(!sheet?.open)opener = document.activeElement;
      if (!sheet) {
        sheet = document.createElement('dialog');
        sheet.className = 'profile ui-sheet';
        sheet.setAttribute('aria-labelledby', 'uiSheetTitle');
        dismissOutside(sheet);
        sheet.addEventListener('close', function () { if (!sheet.open && opener?.isConnected) opener.focus({preventScroll:true}); });
        document.body.appendChild(sheet);
      }
      sheet.innerHTML = '<div class="profile-in"><div class="profile-head"><h2 id="uiSheetTitle"></h2><button type="button" class="profile-close" aria-label="' + T('Закрыть', 'Жабу') + '">' + svg('close') + '</button></div>' +
        (lead ? '<p class="ui-lead"></p>' : '') + '<div class="ui-rows"></div><div class="status" role="status" aria-live="polite"></div></div>';
      sheet.querySelector('h2').textContent = title;
      if (lead) sheet.querySelector('.ui-lead').textContent = lead;
      sheet.querySelector('.profile-close').onclick = function () { sheet.close(); };
      var fb = sheet.querySelector('.status');
      function feedback(msg, cls) { fb.className = 'status ' + (cls || ''); fb.textContent = msg; }
      rows.forEach(function (r) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'ui-row' + (r.danger ? ' danger' : '');
        b.innerHTML = (r.doc ? docIcon(r.doc) : svg(r.icon)) + '<span class="ui-txt"><b></b>' + (r.note ? '<small></small>' : '') + '</span>';
        if (r.danger) b.setAttribute('data-danger', '');
        b.querySelector('b').textContent = r.label;
        if (r.note) b.querySelector('small').textContent = r.note;
        b.onclick = function () { feedback(''); var res = r.run(feedback, sheet); if (res && res.then) { b.disabled = true; res.then(function () { b.disabled = false; }, function () { b.disabled = false; }); } };
        sheet.querySelector('.ui-rows').appendChild(b);
      });
      if (sheet.showModal) { if (!sheet.open) sheet.showModal(); } else sheet.setAttribute('open', '');
      // The explicit safe row (e.g. Cancel) is first for confirmations; otherwise focus Close.
      const firstSafe=rows[0]?.icon==='back' && !rows[0].danger ? sheet.querySelector('.ui-rows button') : null;
      (firstSafe || sheet.querySelector('.profile-close')).focus({preventScroll:true});
      return { close: function () { sheet.close(); }, feedback: feedback };
    }
  };
  // Share a link: first say what the recipient gets, then the system menu only on an explicit tap.
  window.ULShareSheet = function (opts) {
    var rows = [];
    if (navigator.share) rows.push({ icon: 'share', label: T('Выбрать приложение', 'Қолданбаны таңдау'), note: T('Откроется меню отправки этого устройства', 'Осы құрылғының жіберу мәзірі ашылады'), run: function (say) {
      return Promise.resolve(opts.url()).then(function (u) { return navigator.share({ title: opts.title, text: opts.title, url: u }); })
        .then(function () { say(T('Передано в выбранное приложение.', 'Таңдалған қолданбаға жіберілді.'), 'ok'); }, function (e) { if (e && e.name !== 'AbortError') say(T('Не открылось. Скопируйте ссылку ниже.', 'Ашылмады. Төмендегі сілтемені көшіріңіз.'), 'err'); });
    } });
    rows.push({ icon: 'link', label: T('Скопировать ссылку', 'Сілтемені көшіру'), note: T('Вставьте её в чат или письмо', 'Оны чатқа немесе хатқа қойыңыз'), run: function (say) {
      return Promise.resolve(opts.url()).then(function (u) {
        if (!navigator.clipboard) throw u;
        return navigator.clipboard.writeText(u).then(function () { say(T('Ссылка скопирована.', 'Сілтеме көшірілді.'), 'ok'); }, function () { throw u; });
      }).catch(function (u) { if (typeof u === 'string') window.prompt(T('Скопируйте ссылку', 'Сілтемені көшіріңіз'), u); else say(T('Не удалось создать ссылку. Попробуйте ещё раз.', 'Сілтеме жасалмады. Қайталап көріңіз.'), 'err'); });
    } });
    if (opts.word) rows.push({ doc: 'word', label: T('Скачать Word', 'Word жүктеу'), note: T('Прикрепите файл в чате вручную', 'Файлды чатқа өзіңіз тіркеңіз'), run: function (say) { var f = opts.word(); say(T('Начато скачивание: ', 'Жүктеу басталды: ') + (f || ''), 'ok'); } });
    return ULSheet.open(T('Поделиться', 'Бөлісу'), opts.lead || '', rows);
  };

  // ---------- One set of actions for the whole site ----------
  // Outline icons (one stroke style), a visible label, a stable data-action key. Files are rows: coloured
  // document, action, one-line note, tray arrow. Old ids and handlers stay as they are.
  var P = {
    down: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/>',
    share: '<path d="M8 9H5.5A1.5 1.5 0 0 0 4 10.5v10A1.5 1.5 0 0 0 5.5 22h13a1.5 1.5 0 0 0 1.5-1.5v-10A1.5 1.5 0 0 0 18.5 9H16M12 15V2m-4.2 4.3L12 2l4.2 4.3"/>',
    print: '<path d="M6 9V3h12v6M6 17H4q-2 0-2-2v-4q0-2 2-2h16q2 0 2 2v4q0 2-2 2h-2M6 14h12v7H6zM17.8 11.5h.5"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8q0 2 2 2"/>',
    folderPlus: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 11v6m-3-3h6"/>',
    present: '<rect x="2.5" y="3.5" width="19" height="14" rx="2"/><path d="M12 18v3M8 21h8"/><path d="M10 7.5v6l5-3z" fill="currentColor" stroke-width="1.3"/>',
    edit: '<path d="m4 16 12-12q2-2 4 0t0 4L8 20l-5 1zM14 6l4 4"/>',
    logout: '<path d="M10 3H5Q3 3 3 5v14q0 2 2 2h5m-1-9h12m-5-5 5 5-5 5"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>',
    back: '<path d="M20 12H4m7-7-7 7 7 7"/>',
    link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L12 5.6M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4L12 18.4"/>',
    table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
    chat: '<path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20.5l1.6-5A8.5 8.5 0 1 1 21 11.5z"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.7 2.7L16.2 9.5"/>',
    retry: '<path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v5h-5"/>',
    spark: '<path d="M12 3l1.8 4.9L19 9.7l-5.2 1.8L12 16.5l-1.8-5L5 9.7l5.2-1.8zM18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
    stop: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
    bookmark: '<path d="M6 3h12v18l-6-4.5L6 21z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13q.1 1 1 1h8q.9 0 1-1l1-13M10 11v6M14 11v6"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m11 12 9-9M16 7l3 3M14 9l2 2"/>',
    student: '<path d="M6 2.5h8l5 5V20a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20V4Q5 2.5 6 2.5zM14 3v5h5M8.5 13h7M8.5 17h5"/>',
    next: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    up: '<path d="M12 19V5m-6 6 6-6 6 6"/>',
    down2: '<path d="M12 5v14m-6-6 6 6 6-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>'
  };
  function svg(id) { return '<svg class="ui-ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round">' + P[id] + '</svg>'; }
  function docIcon(kind) {
    var w = kind === 'word';
    return '<svg class="ui-doc" aria-hidden="true" viewBox="0 0 44 48"><path d="M11 2H29L41 14V42Q41 46 37 46H11Q7 46 7 42V6Q7 2 11 2" fill="' + (w ? '#dbeaff' : '#ffe6e1') + '"/><path d="M29 2v8q0 4 4 4h8" fill="' + (w ? '#91baf6' : '#ffb7ae') + '"/><rect x="1" y="16" width="' + (w ? 29 : 35) + '" height="26" rx="5" fill="' + (w ? '#195bba' : '#b92e26') + '"/><text x="' + (w ? 15.5 : 18.5) + '" y="' + (w ? 35.3 : 33.5) + '" fill="white" font-family="Arial,sans-serif" font-size="' + (w ? 18 : 13) + '" font-weight="bold" text-anchor="middle">' + (w ? 'W' : 'PDF') + '</text></svg>';
  }
  window.ULIcon = svg;
  // [pattern of the old label, key, icon, label RU, label KK, note RU, note KK]
  var ACTIONS = [
    [/^(Скачать в Word|Word|Word-қа жүктеу|Скачать Word|Word жүктеу)$/, 'download-word', 'word', 'Скачать Word', 'Word жүктеу', 'Можно редактировать', 'Өзгертуге болады'],
    [/^(Печать|Басып шығару|Распечатать)$/, 'print', 'print', 'Распечатать', 'Басып шығару'],
    [/^(Поделиться с коллегой|Поделиться|Әріптесімен бөлісу|Бөлісу)$/, 'share', 'share', 'Поделиться', 'Бөлісу'],
    [/^(Скопировать|Көшіру|Скопировать текст|Мәтінді көшіру)$/, 'copy-text', 'copy', 'Скопировать текст', 'Мәтінді көшіру'],
    [/^(В мои материалы|Материалдарыма|Менің материалдарыма|Материалдарыма қосу)$/, 'save-library', 'folderPlus', 'В мои материалы', 'Материалдарыма қосу'],
    [/^(В WhatsApp|WhatsApp)$/, 'send-whatsapp', 'chat', 'WhatsApp', 'WhatsApp'],
    [/^Telegram$/, 'send-telegram', 'chat', 'Telegram', 'Telegram'],
    [/^(На экран|Экранға|Показать классу|Сыныпқа көрсету)$/, 'present', 'present', 'Показать классу', 'Сыныпқа көрсету'],
    [/^(Изменить|Өзгерту)$/, 'edit', 'edit', 'Изменить', 'Өзгерту'],
    [/^(Удалить|Жою)$/, 'delete', 'trash', 'Удалить', 'Жою'],
    [/^(CSV без имён|Аты-жөнсіз CSV)$/, 'download-csv', 'table', 'Скачать CSV', 'CSV жүктеу', 'Таблица без имён', 'Аты-жөнсіз кесте']
  ];
  function label(b, html) {
    b.innerHTML = html;
  }
  function paint(b, a, text) {
    var file = a[2] === 'word';
    var name = text || T(a[3], a[4]);
    if (file) label(b, docIcon('word') + '<span class="ui-txt"><b>' + esc(name) + '</b><small>' + esc(T(a[5], a[6])) + '</small></span>' + svg('down').replace('ui-ico', 'ui-ico ui-arr'));
    else if (a[5]) label(b, svg(a[2]) + '<span class="ui-txt"><b>' + esc(name) + '</b><small>' + esc(T(a[5], a[6])) + '</small></span>');
    else label(b, svg(a[2]) + '<span class="ui-txt">' + esc(name) + '</span>');
  }
  function decorate(b) {
    if (b.closest('.site-header, .tabbar, dialog.profile, .site-footer, #teacherFiles')) return;
    var key = b.getAttribute('data-ui');
    var text = b.textContent.replace(/\s+/g, ' ').trim();
    if (key) {
      if (b.querySelector('.ui-ico, .ui-doc')) return;
      // A handler replaced the whole label (for example "Скопировано"): keep the icon, show the new words
      var a0 = ACTIONS.filter(function (x) { return x[1] === key; })[0];
      if (a0) paint(b, a0, ACTIONS.some(function (x) { return x[0].test(text); }) ? '' : text);
      return;
    }
    for (var i = 0; i < ACTIONS.length; i++) {
      var a = ACTIONS[i];
      if (!a[0].test(text)) continue;
      b.setAttribute('data-ui', a[1]);
      if (!b.hasAttribute('data-action')) b.setAttribute('data-action', a[1]);
      b.setAttribute('data-noi18n', '');
      b.classList.add('ui-act', a[2] === 'word' ? 'ui-file' : 'ui-outline');
      if (b.classList.contains('small')) b.classList.add('ui-small');
      paint(b, a);
      if (a[1] === 'download-word') addPdf(b);
      return;
    }
  }
  // "Скачать PDF": the same content as the Word button next to it, saved at once as a PDF file (no print window).
  function addPdf(wordBtn) {
    if (!window.ULPdf || wordBtn.classList.contains('small') || (wordBtn.nextElementSibling && wordBtn.nextElementSibling.getAttribute('data-ui') === 'download-pdf')) return;
    var p = document.createElement('button');
    p.type = 'button';
    p.className = 'ui-act ui-file';
    p.setAttribute('data-ui', 'download-pdf');
    p.setAttribute('data-action', 'download-pdf');
    p.setAttribute('data-noi18n', '');
    p.innerHTML = docIcon('pdf') + '<span class="ui-txt"><b>' + esc(T('Скачать PDF', 'PDF жүктеу')) + '</b><small>' + esc(T('Готово к печати', 'Басып шығаруға дайын')) + '</small></span>' + svg('down').replace('ui-ico', 'ui-ico ui-arr');
    p.addEventListener('click', function () {
      if (!window.ULDocx) return;
      ULDocx.toPdf = true;
      try { wordBtn.click(); } finally { ULDocx.toPdf = false; }
    });
    wordBtn.after(p);
  }
  function scan(root) {
    if (!root.querySelectorAll) return;
    Array.prototype.forEach.call(root.querySelectorAll('button, a.ai-btn'), decorate);
    Array.prototype.forEach.call(root.querySelectorAll('[data-ai]'), function (b) { if (window.ULAiMark) window.ULAiMark(b); });
    Array.prototype.forEach.call(root.querySelectorAll('.ui-next:not(.ui-next-ok)'), function (a) { a.classList.add('ui-next-ok'); a.insertAdjacentHTML('beforeend', svg('next').replace('ui-ico', 'ui-ico ui-next-arr')); });
  }
  var main = document.querySelector('main') || document.body;
  scan(main);
  new MutationObserver(function (list) {
    list.forEach(function (m) {
      var t = m.target.nodeType === 1 ? m.target.closest('[data-ui]') : null;
      if (t) decorate(t);
      Array.prototype.forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) { if (n.matches('button, a.ai-btn')) decorate(n); scan(n); } });
    });
  }).observe(main, { childList: true, subtree: true, characterData: true });

  // ---------- Animata-style components, adapted: label stays in place, no idle glow, reduced motion respected ----------
  // The label node of a button: update only it, never textContent of the whole button (that wipes the icon).
  function lblNode(b) {
    var n = b.querySelector('.ui-lbl') || b.querySelector('.ui-txt b') || b.querySelector('.ui-txt') || b.querySelector(':scope > span');
    if (!n) { n = document.createElement('span'); n.className = 'ui-lbl'; n.textContent = b.textContent.trim(); b.textContent = ''; b.appendChild(n); }
    return n;
  }
  // Status Button: "Проверить" -> "Проверяем…" -> real result or "Не удалось. Повторить". No double submit, width kept.
  window.ULStatus = function (b, text, task) {
    if (b.getAttribute('aria-busy') === 'true') return Promise.resolve();
    var n = lblNode(b), idle = b.getAttribute('data-idle') || n.textContent;
    b.setAttribute('data-idle', idle);
    b.style.minWidth = b.offsetWidth + 'px';
    b.classList.add('ui-status');
    b.setAttribute('aria-busy', 'true'); b.setAttribute('data-state', 'busy'); b.disabled = true;
    n.textContent = text.busy;
    clearTimeout(b._ulT);
    return Promise.resolve().then(task).then(function (res) {
      if (res === false) throw new Error('');
      b.setAttribute('data-state', 'done'); n.textContent = text.done || idle;
      b._ulT = setTimeout(function () { b.removeAttribute('data-state'); n.textContent = idle; b.style.minWidth = ''; }, 2200);
      return res;
    }).catch(function (e) {   // also catches "false" from the task, thrown just above
      b.setAttribute('data-state', 'fail'); n.textContent = text.fail || T('Не получилось. Повторить', 'Болмады. Қайталау');
      if (text.onFail) text.onFail(e);
    }).then(function (r) { b.removeAttribute('aria-busy'); b.disabled = false; return r; });
  };
  // AI Button: names the result before the tap; animates only while the request runs; a cancel stays next to it.
  window.ULAi = {
    start: function (b, busy) {
      var ctrl = window.AbortController ? new AbortController() : null, n = lblNode(b), idle = n.textContent;
      b.disabled = true; b.setAttribute('aria-busy', 'true'); b.classList.add('ui-ai');
      n.textContent = busy;
      var c = document.createElement('button');
      c.type = 'button'; c.className = 'ui-act ui-outline ui-cancel'; c.setAttribute('data-action', 'cancel-ai');
      c.innerHTML = svg('stop') + '<span class="ui-txt">' + esc(T('Отменить', 'Болдырмау')) + '</span>';
      var job = { signal: ctrl ? ctrl.signal : undefined, cancelled: false, abort: function () { if (ctrl) ctrl.abort(); },
        stop: function () { b.disabled = false; b.removeAttribute('aria-busy'); n.textContent = idle; if (c.parentNode) c.remove(); } };
      c.onclick = function () { job.cancelled = true; if (ctrl) ctrl.abort(); job.stop(); toast(T('Запрос отменён. Введённые данные сохранены.', 'Сұрау тоқтатылды. Енгізілген деректер сақталды.')); b.focus(); };
      b.after(c);
      return job;
    }
  };
  // Mark real generation buttons once: a sparkle icon, no idle animation.
  function aiMark(b) {
    if (b.classList.contains('ui-ai-ready')) return;
    b.classList.add('ui-ai-ready');
    b.setAttribute('data-action', b.getAttribute('data-action') || 'generate');
    if (!b.querySelector('.ui-ico')) { var n = lblNode(b); n.insertAdjacentHTML('beforebegin', svg('spark')); }
  }
  window.ULAiMark = aiMark;
  Array.prototype.forEach.call(document.querySelectorAll('[data-ai]'), aiMark);
  // Fluid Tabs: a sliding marker under the chosen tab, both labels always readable, arrows/Home/End on the keyboard.
  window.ULTabs = function (list, onChange) {
    var tabs = Array.prototype.slice.call(list.querySelectorAll('[role=tab]'));
    list.classList.add('ui-tabs');
    var mark = list.querySelector('.ui-tabs-mark') || list.appendChild(Object.assign(document.createElement('span'), { className: 'ui-tabs-mark' }));
    mark.setAttribute('aria-hidden', 'true');
    function place(t) { mark.style.width = t.offsetWidth + 'px'; mark.style.transform = 'translateX(' + t.offsetLeft + 'px)'; }
    function pick(t, focus) {
      tabs.forEach(function (x) { var on = x === t; x.setAttribute('aria-selected', on ? 'true' : 'false'); x.tabIndex = on ? 0 : -1; });
      place(t); if (focus) t.focus();
      onChange(t, tabs.indexOf(t));
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { pick(t); });
      t.addEventListener('keydown', function (e) {
        var j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (j === undefined) return;
        e.preventDefault(); pick(tabs[(j + tabs.length) % tabs.length], true);
      });
    });
    var first = tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0] || tabs[0];
    tabs.forEach(function (x) { x.tabIndex = x === first ? 0 : -1; });
    requestAnimationFrame(function () { place(first); list.classList.add('ui-tabs-on'); });
    window.addEventListener('resize', function () { var s = list.querySelector('[aria-selected=true]'); if (s) place(s); });
    return { pick: pick };
  };
  // Modal for a dangerous step: names the object, red only on the confirm row, Cancel first. Resolves true/false.
  window.ULConfirm = function (o) {
    return new Promise(function (done) {
      var ok = false;
      var h = ULSheet.open(o.title, o.lead || '', [
        { icon: 'back', label: o.cancel || T('Отмена', 'Болдырмау'), run: function (say, d) { d.close(); } },
        { icon: o.icon || 'trash', label: o.confirm, note: o.note || '', danger: true, run: function (say, d) { ok = true; d.close(); } }
      ]);
      var d = document.querySelector('dialog.ui-sheet');
      d.addEventListener('close', function once() { d.removeEventListener('close', once); done(ok); });
      return h;
    });
  };
  // Algolia White Button: the header "Найти" becomes a calm light button with a magnifier.
  Array.prototype.forEach.call(document.querySelectorAll('.header-actions a[href*="#search"]'), function (a) { a.classList.add('ui-find'); });


  // ---------- Copy of the teacher's data, to move it to another computer ----------
  // Everything the site keeps in this browser: materials, favourites, lessons, class memory, tool saves.
  // Not the Pro code and not the language. Loading a copy adds materials and favourites to what is here
  // (nothing is lost) and takes lesson and tool data from the copy.
  var DATA_KEY = /^(ul_|ustazlab_|code_debugger_edit_|python_code_)|^economicSimulatorSave$/;
  var LISTS = { ul_lib: 150, ul_fav: 200, ul_recent: 30 };
  function parseList(v) { try { var a = JSON.parse(v); return Array.isArray(a) ? a : null; } catch (e) { return null; } }
  function cleanMaterial(x) {
    return { id: String(x.id), ts: +x.ts || Date.now(), task: String(x.task || 'other'), subject: String(x.subject || ''), grade: String(x.grade || ''), topic: String(x.topic || ''), text: x.text.slice(0, 30000), note: String(x.note || '').slice(0, 300) };
  }
  window.ULBackup = {
    save: function () {
      var data = {};
      try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (DATA_KEY.test(k) && k !== 'ul_lang') data[k] = localStorage.getItem(k); } } catch (e) {}
      var blob = new Blob([JSON.stringify({ app: 'ustaz-lab', v: 2, saved: new Date().toISOString(), data: data })], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'ustaz-lab-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    },
    load: function (file) {
      return file.text().then(function (txt) {
        var j = JSON.parse(txt), data;
        if (Array.isArray(j)) data = { ul_lib: JSON.stringify(j) };
        else if (j && j.app === 'ustaz-lab' && j.data && typeof j.data === 'object') data = j.data;
        else if (j && j.app === 'ustaz-lab' && Array.isArray(j.items)) data = { ul_lib: JSON.stringify(j.items) }; // copy from the old "Мои материалы" button
        else throw new Error('format');
        var r = { materials: 0, other: 0 };
        Object.keys(data).forEach(function (k) {
          if (!DATA_KEY.test(k) || k === 'ul_lang' || data[k] == null) return;
          var v = String(data[k]);
          if (LISTS[k]) {
            var mine = parseList(localStorage.getItem(k)) || [], have = {};
            mine.forEach(function (x) { if (x && x.id != null) have[x.id] = 1; });
            var fresh = (parseList(v) || []).filter(function (x) { return x && x.id != null && !have[x.id]; });
            if (k === 'ul_lib') { fresh = fresh.filter(function (x) { return typeof x.text === 'string'; }).map(cleanMaterial); r.materials += fresh.length; }
            if (!fresh.length) return;
            var all = mine.concat(fresh);
            if (k === 'ul_lib') all.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
            localStorage.setItem(k, JSON.stringify(all.slice(0, LISTS[k])));
          } else if (localStorage.getItem(k) !== v) { localStorage.setItem(k, v); r.other++; }
        });
        return r;
      });
    },
    say: function (r) {
      var parts = [];
      parts.push(r.materials ? T('Добавлено материалов: ', 'Қосылған материалдар: ') + r.materials + '.' : T('Новых материалов в копии нет.', 'Көшірмеде жаңа материал жоқ.'));
      if (r.other) parts.push(T('Уроки и данные инструментов взяты из копии.', 'Сабақтар мен құрал деректері көшірмеден алынды.'));
      if (r.materials || r.other) parts.push(T('Обновите страницу, чтобы увидеть их.', 'Оларды көру үшін бетті жаңартыңыз.'));
      return parts.join(' ');
    }
  };

  // ---------- Work without internet ----------
  // sw.js keeps the whole site in this browser. Here: how far it got, "install as an app",
  // and a calm notice while the school internet is off.
  P.wifiOff = '<path d="M2 8.8a15 15 0 0 1 4.3-2.6M10.6 5.1A15 15 0 0 1 22 8.8M5 12.9a10 10 0 0 1 5.3-2.8M15.9 10.9A10 10 0 0 1 19 12.9M8.5 16.4a5 5 0 0 1 7 0M12 20h.01M3 3l18 18"/>';
  P.wifi = '<path d="M2 8.8a15 15 0 0 1 20 0M5 12.9a10 10 0 0 1 14 0M8.5 16.4a5 5 0 0 1 7 0M12 20h.01"/>';
  P.app = '<rect x="5" y="2" width="14" height="20" rx="2.5"/><path d="M12 6.5v7m-3-3 3 3 3-3M10 18h4"/>';
  var OFF = {
    sw: 'serviceWorker' in navigator && (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)),
    status: null, prompt: null, asked: false,
    installed: (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true,
    ios: /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  };
  function offPost(msg) {
    if (!OFF.sw) return;
    navigator.serviceWorker.ready.then(function (r) { var w = navigator.serviceWorker.controller || r.active; if (w) w.postMessage(msg); });
  }
  function offState() {
    var s = OFF.status;
    if (!OFF.sw) return { cls: 'warn', text: T('Этот браузер не умеет сохранять сайт. Откройте его в Chrome, Edge, Яндекс Браузере или Safari.', 'Бұл браузер сайтты сақтай алмайды. Оны Chrome, Edge, Яндекс Браузер немесе Safari арқылы ашыңыз.') };
    if (!s || s.busy || !s.version) {
      var pct = s && s.total ? Math.min(99, Math.round(s.done / s.total * 100)) : 0;
      return { cls: 'busy', pct: pct, text: T('Сохраняем сайт в этот браузер', 'Сайтты осы браузерге сақтап жатырмыз') + (pct ? ': ' + pct + '%' : '…') + ' ' + T('Можно спокойно работать.', 'Жұмысты жалғастыра беріңіз.') };
    }
    if (Array.isArray(s.failed)&&s.failed.some(function(u){return typeof u==='string'&&!/^https?:/.test(u);})) return {cls:'warn',save:true,text:T('Часть файлов сайта не сохранена. Полная работа без интернета пока не подтверждена.','Сайт файлдарының бір бөлігі сақталмады. Офлайн жұмыстың толық мүмкіндігі әлі расталған жоқ.')};
    if (!s.extra) return { cls: 'warn', save: true, text: T('Без интернета уже откроются материалы и экран урока. Включена экономия трафика, поэтому инструменты не сохранены.', 'Интернетсіз материалдар мен сабақ экраны ашылады. Трафикті үнемдеу қосулы, сондықтан құралдар сақталмады.') };
    if (s.failed && s.failed.length) return { cls: 'warn', save: true, text: T('Почти всё сохранено. Остальное сохранится, когда вы снова откроете сайт с интернетом.', 'Барлығы дерлік сақталды. Қалғаны сайтты интернетпен қайта ашқанда сақталады.') };
    return { cls: 'ok', text: T('Готово. Материалы, экран урока и все инструменты откроются в этом браузере даже без интернета.', 'Дайын. Материалдар, сабақ экраны және барлық құралдар осы браузерде интернетсіз де ашылады.') };
  }
  function offRender(box) {
    var st = offState();
    box.innerHTML = '<div class="off-head"><span class="off-ico ' + st.cls + '">' + svg(st.cls === 'ok' ? 'check' : 'wifiOff') + '</span><div><h3>' + T('Работа без интернета', 'Интернетсіз жұмыс') + '</h3><p class="off-st" role="status"></p></div></div>' +
      (st.cls === 'busy' ? '<div class="off-bar"><i style="width:' + Math.max(4, st.pct || 0) + '%"></i></div>' : '') + '<div class="off-row"></div><p class="off-hint"></p>';
    box.querySelector('.off-st').textContent = st.text;
    var row = box.querySelector('.off-row'), hint = box.querySelector('.off-hint');
    function button(icon, label, run, main) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'pbtn' + (main ? ' primary' : '');
      b.innerHTML = svg(icon) + '<span></span>';
      b.querySelector('span').textContent = label;
      b.onclick = run; row.appendChild(b);
      return b;
    }
    if (OFF.prompt) button('app', T('Установить как приложение', 'Қолданба ретінде орнату'), function () {
      var p = OFF.prompt; OFF.prompt = null;
      p.prompt();
      p.userChoice.then(function (c) { if (c && c.outcome === 'accepted') offPersist(true); offRenderAll(); });
    }, true);
    if (st.save && navigator.onLine) button('down', T('Сохранить всё сейчас', 'Барлығын қазір сақтау'), function () {
      OFF.status = Object.assign({}, OFF.status, { busy: true, done: 0 }); offPersist(true); offPost({ type: 'save-all' }); offRenderAll();
    }, !OFF.prompt);
    var tip = '';
    if (OFF.installed) tip = T('Сайт установлен как приложение: открывайте его значком на рабочем столе или на экране телефона.', 'Сайт қолданба ретінде орнатылған: оны жұмыс үстеліндегі немесе телефон экранындағы белгішеден ашыңыз.');
    else if (OFF.ios) tip = T('На iPhone и iPad: в Safari нажмите «Поделиться», затем «На экран “Домой”». Сайт появится значком, как приложение.', 'iPhone мен iPad-та: Safari-де «Бөлісу», содан кейін «Басты экранға» түймесін басыңыз. Сайт қолданба сияқты белгіше болып шығады.');
    else if (!OFF.prompt) tip = T('Совет: добавьте сайт в закладки. Без интернета откройте его как обычно, по тому же адресу.', 'Кеңес: сайтты бетбелгіге қосыңыз. Интернетсіз оны әдеттегідей, сол мекенжаймен ашыңыз.');
    tip += (tip ? ' ' : '') + T('Уроки и материалы ИИ хранятся в этом браузере. Чтобы работать на другом компьютере, нажмите «Сохранить копию» и загрузите файл там.', 'Сабақтар мен ЖИ материалдары осы браузерде сақталады. Басқа компьютерде жұмыс істеу үшін «Көшірмені сақтау» түймесін басып, файлды сонда жүктеңіз.');
    hint.textContent = tip;
  }
  function offRenderAll() { Array.prototype.forEach.call(document.querySelectorAll('[data-offline-card]'), offRender); }
  // Ask the browser not to clear the saved site and materials when the disk fills up.
  // Chrome and Edge decide quietly; Firefox asks the teacher, so there only after a button press.
  function offPersist(byTeacher) {
    if (OFF.asked || !navigator.storage || !navigator.storage.persist) return;
    if (!byTeacher && /Firefox\//.test(navigator.userAgent)) return;
    OFF.asked = true;
    navigator.storage.persisted().then(function (yes) { if (!yes) navigator.storage.persist(); }).catch(function () {});
  }
  // This page came from the copy saved in the browser (sw.js marks it): the network did not answer
  var fromSaved = false;
  try { var nav = performance.getEntriesByType('navigation')[0]; fromSaved = !!(nav && nav.serverTiming && nav.serverTiming.some(function (t) { return t.name === 'ul-saved'; })); } catch (e) {}
  function updateNotice(ready) {
    var old=document.getElementById('ulUpdateNote');
    if(old&&old.getAttribute('data-ready')==='yes')return;
    var bar=old||document.createElement('aside');
    bar.id='ulUpdateNote';bar.setAttribute('role','status');bar.setAttribute('data-noi18n','');
    bar.setAttribute('data-ready',ready?'yes':'no');
    bar.style.cssText='background:#edf4fb;color:#153452;padding:.6rem 1rem;text-align:center;font:500 .95rem/1.5 system-ui';
    bar.textContent=ready?T('Обновление готово. Сохраните работу, закройте все вкладки сайта и откройте его снова.',
      'Жаңарту дайын. Жұмысты сақтап, сайттың барлық қойындысын жауып, оны қайта ашыңыз.'):
      T('Работа продолжается в прежней версии. Изменения пока не применены.',
      'Жұмыс бұрынғы нұсқада жалғасады. Жаңарту әлі қолданылған жоқ.');
    if(!old){var main=document.querySelector('main');if(main)main.before(bar);else document.body.prepend(bar);}
  }
  try{var held=performance.getEntriesByType('navigation')[0];if(held?.serverTiming?.some(t=>t.name==='ul-held'))updateNotice(false);}catch(e){}
  function offStrip() {
    var bar=document.getElementById('ulOffline');
    if(navigator.onLine&&!fromSaved){if(bar)bar.remove();return;}
    if(bar)return;
    bar=document.createElement('details');bar.id='ulOffline';bar.className='ul-site-offline';bar.setAttribute('data-noi18n','');
    var summary=document.createElement('summary');summary.textContent=T('Нет интернета','Интернет жоқ');
    var message=document.createElement('p');message.textContent=T('Доступны сохранённые на этом устройстве страницы и файлы.','Осы құрылғыда сақталған беттер мен файлдар қолжетімді.');
    bar.append(summary,message);
    var main=document.querySelector('main');
    if(main)main.before(bar);else document.body.prepend(bar);
  }
  window.addEventListener('offline', offStrip);
  window.addEventListener('online', function () { fromSaved = false; offStrip(); toast(T('Интернет снова есть.', 'Интернет қайта қосылды.')); offPost({ type: 'status' }); });
  offStrip();
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); OFF.prompt = e; offRenderAll(); });
  window.addEventListener('appinstalled', function () { OFF.prompt = null; OFF.installed = true; offPersist(true); offRenderAll(); toast(T('Готово: значок Ұстаз Лаб на рабочем столе.', 'Дайын: Ұстаз Лаб белгішесі жұмыс үстелінде.')); });
  if (OFF.sw) {
    navigator.serviceWorker.addEventListener('message', function (e) {
      if (!e.data || e.data.type !== 'ul-offline') return;
      OFF.status = e.data.status;
      if (OFF.status && !OFF.status.busy && OFF.status.version) offPersist(false);
      offRenderAll();
    });
    navigator.serviceWorker.startMessages && navigator.serviceWorker.startMessages();
    // A new version of the site took over while this page is open: let it save itself now, not on the next page
    navigator.serviceWorker.addEventListener('controllerchange', function () { offPost({ type: 'status' }); });
    navigator.serviceWorker.register('/sw.js').then(function (reg) {
      function watch(){
        if(reg.waiting&&navigator.serviceWorker.controller)updateNotice(true);
        var w=reg.installing;
        if(w)w.addEventListener('statechange',function(){
          if(w.state==='installed'&&navigator.serviceWorker.controller)updateNotice(true);
        });
      }
      watch();reg.addEventListener('updatefound',watch);
      // files this page loaded before the worker was running (fonts picked for this browser, pictures)
      var urls = (performance.getEntriesByType ? performance.getEntriesByType('resource') : []).map(function (r) { return r.name; });
      offPost({ type: 'warm', urls: urls });
      offPost({ type: 'status' });
    }).catch(function () { OFF.sw = false; offRenderAll(); });
  }
  offRenderAll();

  function openProfile() {
    if (!dlg) build();
    var user = account();
    document.getElementById('pfFiles').textContent = user ? T('Мои файлы','Файлдарым') : T('Войти или создать аккаунт','Кіру немесе тіркелу');
    document.getElementById('pfFiles').onclick = function(){ dlg.close(); };
    var out = document.getElementById('pfFilesExit');
    out.hidden = !user;
    out.style.display = user ? 'inline-flex' : 'none';
    out.textContent = T('Выйти и убрать офлайн-файлы','Шығу және офлайн файлдарды өшіру');
    out.onclick = window.ULFilesExit;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    dlg.querySelector('.profile-close').focus({preventScroll:true});
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-profile]');
    if (b) { e.preventDefault(); profileOpener=b; openProfile(); }
  });
  if (location.hash === '#profile') openProfile();
})();
