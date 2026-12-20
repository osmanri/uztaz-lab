await globalThis.window?.ULPrivate?.ready;
import { setupClasses, initialContext, saveContext } from './classes.js?v=2';
import { $, value, lang, t, read, formatDate } from './common.js';
import { planner } from './planner.js?v=18';
import { norm } from './model.js';
import { games } from './games.js';
import { board } from './board.js?v=11';
import { scanner } from './scan.js?v=5';

document.documentElement.lang = lang;
document.title = t('Мой урок', 'Менің сабағым') + ' | Ұстаз Лаб';
$('tag').textContent = t('Рабочее место учителя', 'Мұғалімнің жұмыс орны');
$('heading').textContent = t('Мой урок', 'Менің сабағым');
$('lead').textContent = t(
  'Заметка после урока, комплект к следующему, план на неделю, экран для класса, игры и проверка бланков по фото. Всё хранится на этом устройстве.',
  'Сабақтан кейінгі жазба, келесі сабаққа жинақ, апталық жоспар, сынып экраны, ойындар және бланкілерді фотомен тексеру. Барлығы осы құрылғыда сақталады.',
);
$('library').innerHTML = '<i class="fa fa-folder-open"></i> ' + t('Мои материалы', 'Материалдарым');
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
  `<div class="row"><b id="today"></b><details><summary>${t('Ранее выданный код', 'Бұрын берілген код')}</summary>
<input type="password" maxlength="60" id="pro" placeholder="${t('Если есть', 'Бар болса')}"></details></div>
<div class="fields">
<label>${t('Класс', 'Сынып')}<input id="grade" list="classes" placeholder="5А" maxlength="20"></label>
<label>${t('Предмет', 'Пән')}<input id="subject" list="subjects" maxlength="80" placeholder="Математика"></label>
<label>${t('Тема', 'Тақырып')}<input id="topic" list="topics" maxlength="200" placeholder="${t('Сложение дробей', 'Бөлшектерді қосу')}"></label>
</div><div id="myClasses"></div><datalist id="classes"></datalist><datalist id="subjects"></datalist><datalist id="topics"></datalist>`;
$('today').textContent = formatDate(new Date());
try {
  $('pro').value = window.ULPrivate.local.getItem('ai_code') || '';
} catch {}
const transfer = read('remedy', null, 'sessionStorage');
const initial = transfer || initialContext();
for (const k of ['subject', 'grade', 'topic']) $(k).value = initial[k] || '';
const updateClasses = setupClasses();
const refresh = planner(transfer, updateClasses);
if (transfer) {
  saveContext();
  window.ULPrivate.session.removeItem('ul_remedy');
}
$('context').oninput = (e) => {
  if ($('myClasses').contains(e.target) || e.target.id === 'pro') return;
  // Keep the material on screen while the teacher types; just say when it belongs to other class data.
  if (e.target.id === 'grade') $('parallel').value = '';
  const now = ['grade', 'subject', 'topic'].map((k) => norm(value(k))).join('|');
  for (const task of ['bridge', 'bundle', 'week']) {
    const out = $('result-' + task),
      note = out.querySelector('.stale');
    if (note) note.hidden = out.dataset.ctx === now;
  }
  saveContext();
  refresh();
};
games();
const stopAudio = board();
scanner();
// A first-time visitor has no lesson to look back on yet: start with a ready lesson set and its sample.
const start = transfer || read('planner', []).length ? 'memory' : 'bundle';
function select(fromTab) {
  const key = Object.keys(tabs).find((k) => k === location.hash.slice(1) && k !== 'sor') || start;
  for (const id in tabs) {
    $(id).hidden = id !== key;
    $('to-' + id).setAttribute('aria-current', id === key ? 'page' : 'false');
  }
  $('context').hidden = key === 'board';
  if (key !== 'board') stopAudio();
  if (key === 'memory') refresh();
  if (fromTab === true) $('lesson').scrollIntoView();
}
window.addEventListener('hashchange', () => select(true));
// The site-wide smooth-scroll script (assets/js/app.js) cancels every "#..." link and only scrolls,
// so the hash never changes and the tab never switches. Handle the tab links here, before it sees the click.
$('nav').addEventListener(
  'click',
  (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    e.stopPropagation();
    if (location.hash === link.getAttribute('href')) select(true);
    else location.hash = link.getAttribute('href');
  },
  true,
);
select();
