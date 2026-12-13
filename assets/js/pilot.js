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

  var main = document.querySelector('.pilot');
  function collect() {
    var pick = function (name) { var el = main.querySelector('input[name="' + name + '"]:checked'); return el ? el.value : ''; };
    return {
      about: {
        device: pick('device'), lang: pick('lang'), subject: $('pSubject').value.trim(), level: pick('level'), rating: pick('rating'), pay: pick('pay'),
        hard: $('pHard').value.trim(), good: $('pGood').value.trim(), wish: $('pWish').value.trim(), version: 'redesign'
      },
      tasks: TASKS.map(function (t, i) {
        var n = i + 1;
        return { n: n, title: t[0], result: pick('r' + n), time: pick('t' + n), note: main.querySelector('[data-note="' + n + '"]').value.trim() };
      })
    };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(collect())); } catch (e) {} }
  function restore() {
    var d; try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    if (!d) return;
    var check = function (name, v) { if (!v) return; var el = main.querySelector('input[name="' + name + '"][value="' + v.replace(/"/g, '\\"') + '"]'); if (el) el.checked = true; };
    var a = d.about || {};
    ['device', 'lang', 'level', 'rating', 'pay'].forEach(function (k) { check(k, a[k]); });
    $('pSubject').value = a.subject || ''; $('pHard').value = a.hard || ''; $('pGood').value = a.good || ''; $('pWish').value = a.wish || '';
    (d.tasks || []).forEach(function (t) {
      check('r' + t.n, t.result); check('t' + t.n, t.time);
      var ta = main.querySelector('[data-note="' + t.n + '"]'); if (ta) ta.value = t.note || '';
    });
  }
  restore();
  main.addEventListener('change', save);
  main.addEventListener('input', save);

  function msg(cls, text) { $('pMsg').className = 'msg ' + cls; $('pMsg').textContent = text; }
  $('pSend').addEventListener('click', function () {
    var data = collect(), b = this;
    var any = data.tasks.some(function (t) { return t.result || t.note; }) || Object.keys(data.about).some(function (k) { return k !== 'version' && data.about[k]; });
    if (!any) { msg('err', 'Ответьте хотя бы на один вопрос.'); return; }
    b.disabled = true; msg('', 'Отправляем…');
    fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j.status === 'success') { msg('ok', 'Спасибо! Ответы отправлены.'); try { localStorage.removeItem(KEY); } catch (e) {} return; }
        throw new Error(j.message || '');
      })
      .catch(function () {
        msg('err', 'Не получилось отправить. Ответы сохранены в этом браузере. Можно отправить их в WhatsApp кнопкой ниже.');
        if (!$('pWa')) {
          var text = 'Отзыв о сайте Ұстаз Лаб\n' + data.tasks.filter(function (t) { return t.result || t.note; }).map(function (t) { return t.n + '. ' + t.title + ': ' + [t.result, t.time, t.note].filter(Boolean).join(' · '); }).join('\n') +
            '\n' + ['hard', 'good', 'wish'].map(function (k) { return data.about[k]; }).filter(Boolean).join('\n');
          var a = document.createElement('a');
          a.id = 'pWa'; a.className = 'open'; a.style.marginTop = '10px'; a.target = '_blank'; a.rel = 'noopener';
          a.href = 'https://wa.me/77783907486?text=' + encodeURIComponent(text.slice(0, 1800));
          a.innerHTML = '<i class="fab fa-whatsapp" aria-hidden="true"></i> Отправить в WhatsApp';
          $('pMsg').after(a);
        }
      })
      .then(function () { b.disabled = false; });
  });
})();
