/* Teacher pilot (/test): seven tasks without hints, the result of each, and an anonymous form.
   Answers are kept in this browser (ul_pilot) until sent to /api/feedback. */
(function () {
  'use strict';
  var KEY = 'ul_pilot';
  var TASKS = [
    ['Запустите таймер на 5 минут', 'Начните с главной страницы. Засеките, за сколько касаний получится.', '/'],
    ['Разделите класс из 23 учеников на 4 группы', 'Так, как сделали бы перед групповой работой.', '/'],
    ['Подготовьте задания по своей теме', 'Свой класс и тему урока. Нужен лист, который можно распечатать.', '/'],
    ['Посчитайте результаты СОР', 'Вставьте баллы: один ученик отсутствовал, у одного 0 баллов. Узнайте, какие задания нужно повторить.', '/'],
    ['Скачайте анализ в Word или PDF', 'Тот анализ, что получился в задании 4.', '/sor-analysis'],
    ['Найдите инструмент через поиск', 'Например, кроссворд или таблицу Менделеева. Можно искать на казахском.', '/'],
    ['Вернитесь к своей работе на следующий день', 'На том же устройстве откройте сайт и найдите подготовленный урок или анализ.', '/']
  ];
  // First-click tasks: the moderator reads them aloud without naming any button
  var FIRST = [
    ['Хочу изменить этот лист в Word', 'Откройте готовый урок или анализ СОР', '/lesson?sample=bundle#bundle'],
    ['Нужно передать задания детям без решений', 'Тот же готовый урок', '/lesson?sample=bundle#bundle'],
    ['Выведи первое задание на проектор', 'Тот же готовый урок', '/lesson?sample=bundle#bundle'],
    ['Вернись к материалам, оставаясь в аккаунте', 'С любой страницы урока', '/lesson?sample=bundle#bundle'],
    ['Ты закончил работу на чужом компьютере. Выйди из учётной записи', 'С любой страницы', '/']
  ];
  var RESULTS = ['Получилось сам', 'С подсказкой', 'Не получилось'];
  var TIMES = ['До 1 минуты', '1–3 минуты', 'Больше 3 минут'];
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function seg(name, list) {
    return '<div class="seg">' + list.map(function (v) { return '<label><input type="radio" name="' + name + '" value="' + esc(v) + '"><span>' + esc(v) + '</span></label>'; }).join('') + '</div>';
  }
  $('pTasks').innerHTML = TASKS.map(function (t, i) {
    var n = i + 1;
    return '<div class="box task"><div class="task-head"><span class="num">' + n + '</span><div><b>' + esc(t[0]) + '</b><p>' + esc(t[1]) + '</p></div></div>' +
      '<a class="open" href="' + t[2] + '" target="_blank" rel="noopener">Открыть сайт <i class="fa fa-external-link-alt" aria-hidden="true"></i></a>' +
      '<div><p class="q">Результат</p>' + seg('r' + n, RESULTS) + '</div>' +
      '<div><p class="q">Сколько времени ушло</p>' + seg('t' + n, TIMES) + '</div>' +
      '<div><p class="q">Где остановились или что было непонятно</p><textarea rows="2" maxlength="400" data-note="' + n + '"></textarea></div></div>';
  }).join('');

  $('pFirst').innerHTML = FIRST.map(function (t, i) {
    var n = 'f' + (i + 1);
    return '<div class="box task"><div class="task-head"><span class="num">' + (i + 1) + '</span><div><b>«' + esc(t[0]) + '»</b><p>' + esc(t[1]) + '</p></div></div>' +
      '<a class="open" href="' + t[2] + '" target="_blank" rel="noopener">Открыть экран <i class="fa fa-external-link-alt" aria-hidden="true"></i></a>' +
      '<div><p class="q">Куда нажал первым</p><input type="text" maxlength="120" data-f="' + n + '-first" placeholder="Например: «Поделиться» в правой панели"></div>' +
      '<div><p class="q">Первый выбор верный?</p>' + seg(n + 'ok', ['Да', 'Нет']) + '</div>' +
      '<div><p class="q">Секунд до результата</p><input type="text" inputmode="numeric" maxlength="4" data-f="' + n + '-sec"></div>' +
      '<div><p class="q">Сколько раз возвращался назад</p>' + seg(n + 'back', ['0', '1', '2', '3 и больше']) + '</div>' +
      '<div><p class="q">Нужна была подсказка</p>' + seg(n + 'hint', ['Нет', 'Да']) + '</div></div>';
  }).join('');

  var main = document.querySelector('.pilot');
  function collect() {
    var pick = function (name) { var el = main.querySelector('input[name="' + name + '"]:checked'); return el ? el.value : ''; };
    return {
      about: {
        device: pick('device'), lang: pick('lang'), subject: $('pSubject').value.trim(), level: pick('level'), rating: pick('rating'), pay: pick('pay'),
        hard: $('pHard').value.trim(), good: $('pGood').value.trim(), wish: $('pWish').value.trim(), version: $('pVersion').value
      },
      first: FIRST.map(function (t, i) {
        var n = 'f' + (i + 1);
        return { n: i + 1, title: t[0], click: main.querySelector('[data-f="' + n + '-first"]').value.trim(), ok: pick(n + 'ok'), sec: main.querySelector('[data-f="' + n + '-sec"]').value.trim(), back: pick(n + 'back'), hint: pick(n + 'hint') };
      }),
      tasks: TASKS.map(function (t, i) {
        var n = i + 1;
        return { n: n, title: t[0], result: pick('r' + n), time: pick('t' + n), note: main.querySelector('[data-note="' + n + '"]').value.trim() };
      })
    };
  }
  function save() { try { window.ULPrivate.local.setItem(KEY, JSON.stringify(collect())); } catch (e) {} }
  function restore() {
    var d; try { d = JSON.parse(window.ULPrivate.local.getItem(KEY)); } catch (e) {}
    if (!d) return;
    var check = function (name, v) { if (!v) return; var el = main.querySelector('input[name="' + name + '"][value="' + v.replace(/"/g, '\\"') + '"]'); if (el) el.checked = true; };
    var a = d.about || {};
    ['device', 'lang', 'level', 'rating', 'pay'].forEach(function (k) { check(k, a[k]); });
    $('pSubject').value = a.subject || ''; $('pHard').value = a.hard || ''; $('pGood').value = a.good || ''; $('pWish').value = a.wish || '';
    if (a.version) $('pVersion').value = a.version;
    (d.first || []).forEach(function (f) {
      var n = 'f' + f.n;
      check(n + 'ok', f.ok); check(n + 'back', f.back); check(n + 'hint', f.hint);
      var c = main.querySelector('[data-f="' + n + '-first"]'); if (c) c.value = f.click || '';
      var sec = main.querySelector('[data-f="' + n + '-sec"]'); if (sec) sec.value = f.sec || '';
    });
    (d.tasks || []).forEach(function (t) {
      check('r' + t.n, t.result); check('t' + t.n, t.time);
      var ta = main.querySelector('[data-note="' + t.n + '"]'); if (ta) ta.value = t.note || '';
    });
  }
  restore();
  function draftChanged() {
    save();
    if ($('pWa')) { $('pWa').remove(); msg('', ''); }
  }
  main.addEventListener('change', draftChanged);
  main.addEventListener('input', draftChanged);

  function msg(cls, text) { $('pMsg').className = 'msg ' + cls; $('pMsg').textContent = text; }
  let acceptedDraft = null;
  $('pSend').addEventListener('click', function () {
    const all=collect(), b=this;
    const compact = row=>Object.fromEntries(Object.entries(row).filter(([,v])=>v!=='' && v!=null));
    const data={about:compact(all.about),first:all.first.filter(f=>f.click||f.ok||f.sec||f.back||f.hint).map(compact),
      tasks:all.tasks.filter(t=>t.result||t.time||t.note).map(compact)};
    const any=data.first.length||data.tasks.length||Object.keys(data.about).some(k=>k!=='version');
    if (!any) { msg('err', 'Ответьте хотя бы на один вопрос.'); return; }
    const signature = JSON.stringify(data);
    if (signature === acceptedDraft) return;
    $('pWa')?.remove();
    msg('', '');
    // Status Button: success only after the server accepted the answers
    ULStatus(b, { busy: 'Отправляем…', done: 'Отправлено', fail: 'Не отправлено. Повторить' }, function () {
      return fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
        .then(async function (r) {
          const j = await r.json();
          if (!r.ok || j?.status !== 'success') throw new Error('Feedback was not accepted');
          acceptedDraft = signature;
          msg('ok', 'Спасибо! Ответы отправлены.');
          if (JSON.stringify(collect()) === JSON.stringify(all)) {
            try { window.ULPrivate.local.removeItem(KEY); } catch {}
          } else save();
          return true;
        });
    }).then(null, function () {}).then(function () { if ($('pSend').getAttribute('data-state') === 'fail') fail(); });
    function fail() {
        msg('err', 'Не получилось отправить. Ответы сохранены в этом браузере. Можно отправить их в WhatsApp кнопкой ниже.');
        {
          var text = 'Отзыв о сайте Ұстаз Лаб\n' + data.tasks.filter(function (t) { return t.result || t.note; }).map(function (t) { return t.n + '. ' + t.title + ': ' + [t.result, t.time, t.note].filter(Boolean).join(' · '); }).join('\n') +
            '\n' + ['hard', 'good', 'wish'].map(function (k) { return data.about[k]; }).filter(Boolean).join('\n');
          var a = document.createElement('a');
          a.id = 'pWa'; a.className = 'open'; a.style.marginTop = '10px'; a.target = '_blank'; a.rel = 'noopener';
          a.href = 'https://wa.me/77783907486?text=' + encodeURIComponent(text.slice(0, 1800));
          a.innerHTML = '<i class="fab fa-whatsapp" aria-hidden="true"></i> Отправить в WhatsApp';
          $('pMsg').after(a);
        }
    }
  });
  $('pCsv').addEventListener('click', function () {
    var d = collect(), a = d.about, rows = [['Версия', 'Устройство', 'Язык', 'Предмет', 'Опыт', 'Часть', '№', 'Задача', 'Первый клик', 'Верно', 'Секунд', 'Возвраты', 'Подсказка', 'Результат', 'Время', 'Заметка']];
    var base = [a.version, a.device, a.lang, a.subject, a.level];
    d.first.forEach(function (f) { rows.push(base.concat(['Первый клик', f.n, f.title, f.click, f.ok, f.sec, f.back, f.hint, '', '', ''])); });
    d.tasks.forEach(function (t) { rows.push(base.concat(['Задание', t.n, t.title, '', '', '', '', '', t.result, t.time, t.note])); });
    rows.push(base.concat(['Итог', '', 'Оценка ' + (a.rating || ''), '', '', '', '', '', a.pay || '', '', [a.hard, a.good, a.wish].filter(Boolean).join(' | ')]));
    var csv = rows.map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(';'); }).join('\r\n');
    var link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
    link.download = 'proverka-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.csv';
    document.body.appendChild(link); link.click(); link.remove();
    msg('ok', 'Таблица скачана. Откройте её в Excel; строки разных участников можно сложить в один файл.');
  });
})();
