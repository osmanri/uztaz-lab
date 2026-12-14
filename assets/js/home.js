/* "Сегодня": date, the lesson in progress, pinned and recent tools. Reads only this browser's storage. */
(function () {
  'use strict';
  var KK = document.documentElement.lang === 'kk';
  function T(ru, kk) { return KK ? kk : ru; }
  function read(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function $(id) { return document.getElementById(id); }
  // 2026-12-14 → 14 декабря 2026 / 14 желтоқсан 2026
  function niceDay(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return iso || '';
    var kk = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];
    var d = new Date(+m[1], m[2] - 1, +m[3]);
    return KK ? d.getDate() + ' ' + kk[d.getMonth()] + ' ' + d.getFullYear() : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/ г\.$/, '');
  }

  // Kazakh dates by hand: not every browser knows the kk-KZ locale
  var now = new Date();
  var KK_DAYS = ['жексенбі', 'дүйсенбі', 'сейсенбі', 'сәрсенбі', 'бейсенбі', 'жұма', 'сенбі'];
  var KK_MONTHS = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];
  $('tdDate').setAttribute('data-noi18n', '');
  try {
    $('tdDate').textContent = KK ? now.getDate() + ' ' + KK_MONTHS[now.getMonth()] + ', ' + KK_DAYS[now.getDay()]
      : now.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  } catch (e) {}

  // Lesson in progress: the last plan, otherwise the class and topic typed on /lesson
  var plans = read('ul_planner', []), ctx = read('ul_context', {});
  var last = Array.isArray(plans) && plans[0] ? plans[0] : null;
  var topic = (last && last.topic) || (ctx && ctx.topic) || '';
  if (topic) {
    var src = last || ctx;
    $('tdContinueTopic').textContent = topic;
    $('tdContinueMeta').textContent = [src.subject, src.grade ? src.grade + ' ' + T('класс', 'сынып') : '', last && last.date ? niceDay(last.date) : ''].filter(Boolean).join(' · ');
    $('tdContinue').hidden = false;
  } else $('tdSample').hidden = false;

  // Tools: pinned (stars from the catalog, first 3) and recently opened
  var POPULAR = [
    { href: '/app/countdown.html', title: T('Таймер', 'Таймер') },
    { href: '/app/randomizer.html', title: T('Выбрать ученика или разделить на группы', 'Оқушыны таңдау немесе топқа бөлу') },
    { href: '/constructor', title: T('Викторина по ссылке', 'Сілтеме арқылы викторина') }
  ];
  function card(t) {
    var a = document.createElement('a');
    a.className = 'td-tool';
    a.href = t.href || '/for-teachers/app';
    var i = document.createElement('i');
    i.className = 'fa fa-' + (/countdown/.test(a.href) ? 'stopwatch' : /randomizer|spinner/.test(a.href) ? 'random' : /constructor|quiz/.test(a.href) ? 'question' : 'shapes');
    i.setAttribute('aria-hidden', 'true');
    var s = document.createElement('span');
    s.textContent = t.title || t.id || '';
    a.appendChild(i); a.appendChild(s);
    return a;
  }
  var fav = read('ul_fav', []), rec = read('ul_recent', []);
  if (!Array.isArray(fav)) fav = [];
  if (!Array.isArray(rec)) rec = [];
  var pinned = fav.slice(0, 3);
  (pinned.length ? pinned : POPULAR).forEach(function (t) { $('tdPinned').appendChild(card(t)); });
  if (!pinned.length) $('tdPinnedBox').querySelector('h2').textContent = T('Чаще всего открывают', 'Жиі ашылатындар');
  else $('tdPinnedHint').hidden = true;
  var ids = pinned.map(function (t) { return t.id; });
  var recent = rec.filter(function (t) { return ids.indexOf(t.id) < 0; }).slice(0, 4);
  if (recent.length) recent.forEach(function (t) { $('tdRecent').appendChild(card(t)); });
  else $('tdRecentBox').hidden = true;
})();
