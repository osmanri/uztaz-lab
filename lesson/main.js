import { $, value, lang, t, context, read, write } from './common.js';
import { planner } from './planner.js';
import { games } from './games.js';
import { board } from './board.js';
import { scanner } from './scan.js';

document.documentElement.lang = lang;
document.title = t('Мой урок', 'Менің сабағым') + ' · Ұстаз Лаб';
$('heading').textContent = t('Мой урок', 'Менің сабағым');
$('library').textContent = t('Мои материалы', 'Материалдарым');
$('language').textContent = t('ҚАЗ', 'РУС');
$('language').onclick = () => {
  const url = new URL(location.href);
  const next = t('kk', 'ru');
  try {
    localStorage.setItem('ul_lang', next);
  } catch {}
  url.searchParams.set('lang', next);
  location.assign(url);
};
const tabs = {
  memory: ['book-open', t('Память класса', 'Сынып күнделігі')],
  bundle: ['layer-group', t('Комплект урока', 'Сабақ жинағы')],
  week: ['calendar-alt', t('На неделю', 'Апталық жоспар')],
  board: ['chalkboard', t('Экран урока', 'Сабақ экраны')],
  game: ['gamepad', t('Игры', 'Ойындар')],
  scan: ['camera', t('Проверка по фото', 'Фотомен тексеру')],
  sor: ['table', t('СОР и СОЧ', 'БЖБ және ТЖБ')],
};
$('nav').innerHTML = Object.entries(tabs)
  .map(
    ([id, [icon, name]]) =>
      `<a href="${id === 'sor' ? '/sor-analysis' : '#' + id}" id="to-${id}"><i class="fas fa-${icon}" aria-hidden="true"></i>${name}</a>`,
  )
  .join('');
$('panels').innerHTML = Object.keys(tabs)
  .map((id) => `<section hidden id="${id}"></section>`)
  .join('');
$('context').innerHTML =
  `<div class="row"><b id="today"></b><details><summary>${t('Код Pro', 'Pro коды')}</summary>
<input type="password" maxlength="60" id="pro" placeholder="${t('Если есть', 'Бар болса')}"></details></div>
<div class="fields">
<label>${t('Класс', 'Сынып')}<input id="grade" list="classes" placeholder="5А" maxlength="20"></label>
<label>${t('Предмет', 'Пән')}<input id="subject" list="subjects" maxlength="80" placeholder="Математика"></label>
<label>${t('Тема', 'Тақырып')}<input id="topic" list="topics" maxlength="200" placeholder="${t('Сложение дробей', 'Бөлшектерді қосу')}"></label>
</div><datalist id="classes"></datalist><datalist id="subjects"></datalist><datalist id="topics"></datalist>`;
$('today').textContent = new Date().toLocaleDateString(t('ru-KZ', 'kk-KZ'), {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
try {
  $('pro').value = localStorage.getItem('ai_code') || '';
} catch {}
const transfer = read('remedy', null, 'sessionStorage');
const initial = transfer || read('context', {});
for (const k of ['subject', 'grade', 'topic']) $(k).value = initial[k] || '';
const refresh = planner(transfer);
if (transfer) {
  write('context', context());
  sessionStorage.removeItem('ul_remedy');
}
$('context').oninput = (e) => {
  if (e.target.id === 'pro') return;
  // Do not leave old class materials on screen after switching contexts.
  for (const task of ['bridge', 'bundle', 'week']) $('result-' + task).replaceChildren();
  if (e.target.id === 'grade') $('parallel').value = '';
  write('context', context());
  refresh();
};
games();
const stopAudio = board();
scanner();
function select() {
  const key = Object.keys(tabs).find((k) => k === location.hash.slice(1) && k !== 'sor') || 'memory';
  for (const id in tabs) {
    $(id).hidden = id !== key;
    $('to-' + id).setAttribute('aria-current', id === key ? 'page' : 'false');
  }
  $('context').hidden = key === 'board';
  if (key !== 'board') stopAudio();
  if (key === 'memory') refresh();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', select);
select();
