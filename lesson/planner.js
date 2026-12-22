import { projectStudent } from '../assets/js/student-screen.js?v=3';
import { saveContext } from './classes.js?v=2';
import {
  $,
  value,
  attr,
  esc,
  t,
  btn,
  context,
  read,
  write,
  go,
  generate,
  notify,
  dictate,
  display,
  wordDownload,
  title,
  render,
  print,
  formatDate,
  day,
} from './common.js';
import { groups, localDate, matching, norm, parseBlocks, questions } from './model.js';
import { attachFragment } from '../assets/js/fragment-editor.js?v=1';
import { checkScript, reviewDraft } from '../assets/js/material-review.js?v=1';
import { sample } from './sample.js';
import { immediate } from './cards.js?v=3';

const names = {
  bridge: t('Память класса', 'Сынып күнделігі'),
  bundle: t('Комплект урока', 'Сабақ жинағы'),
  week: t('На неделю', 'Апталық жоспар'),
  resume: t('Где остановились', 'Тоқтаған жеріміз'),
  retry: t('На следующем уроке · 5 минут', 'Келесі сабақта · 5 минут'),
  before: t('До объяснения', 'Түсіндіру алдында'),
  explain: t('Как объяснить', 'Қалай түсіндіру керек'),
  home: t('Домашнее задание', 'Үй тапсырмасы'),
  key: t('Для учителя · ответы', 'Мұғалімге · жауаптар'),
  hook: t('Начало урока', 'Сабақтың басы'),
  goals: t('Цели и критерии', 'Мақсаттар мен критерийлер'),
  plan: 'ҚМЖ',
  slides: t('Слайды', 'Слайдтар'),
  sheet: t('Рабочий лист', 'Жұмыс парағы'),
  levels: t('Уровни A, B, C', 'A, B, C деңгейлері'),
  quiz: t('Вопросы для игры', 'Ойын сұрақтары'),
  tests: t('Тесты A и B', 'A және B тесттері'),
};
const hint = t(
  'Проверьте задания и ответы перед уроком.',
  'Сабақ алдында тапсырмалар мен жауаптарды тексеріңіз.',
);
const sendHint = t(
  'Кнопки со звёздочкой отправляют поля формы и выбранную заметку ИИ. Не указывайте личные данные.',
  'Жұлдызшасы бар батырмалар форма мен таңдалған жазбаны ЖИ-ге жібереді. Жеке дерек енгізбеңіз.',
);
const result = (k) => `<p role="alert"></p><div id="result-${k}"></div>`;
const start = localDate(new Date(), (8 - new Date().getDay()) % 7 || 7);
const panels = { bridge: 'memory', bundle: 'bundle', week: 'week' };
const load = () => read('planner', []);
const recordId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function personalAccount() {
  // A guest stays the same person when they choose to keep work on this device mid-request.
  const p=window.ULPrivate;
  return p.mode==='verified' ? p.verifiedId : p.mode==='device' || p.canKeep ? 'guest' : null;
}
function update(r, creator = null) {
  const history = load().filter((item) => item.id !== r.id);
  // Keep account identifiers out of the teaching material and its exports.
  const account = personalAccount();
  const key = 'ul_recent_lessons';
  let recent = [];
  try { recent = JSON.parse(window.ULPrivate.local.getItem(key)) || []; } catch {}
  if (!Array.isArray(recent)) recent = [];
  const own = account && (creator === account || recent.some(item => item?.id === r.id));
  if (creator) r.personalShortcut = true;
  if (!write('planner', [r, ...history])) return false;
  if (own) {
    const ids = new Set(history.map(item => item.id));
    const entries = recent.filter(item => ids.has(item?.id));
    entries.unshift({ id: r.id, updated: Date.now() });
    try { window.ULPrivate.local.setItem(key, JSON.stringify(entries)); } catch {}
  }
  return true;
}
function label(r, k) {
  if (k.startsWith('day')) {
    const date = localDate(r.start + 'T12:00:00', Number(k.slice(3)) - 1);
    return formatDate(new Date(date + 'T12:00:00'), true);
  }
  return [k === 'retry' ? r.grade : k === 'before' ? r.parallel : '', names[k]].filter(Boolean).join(' · ');
}
function printablePart(r, k) {
  if (!r.parts.quiz || (k !== 'quiz' && k !== 'key')) return r.parts[k];
  const sheet = ULLib.gameSheet(r.parts.quiz, document.documentElement.lang === 'kk');
  if (!sheet) return r.parts[k];
  return k === 'quiz' ? sheet.student : r.parts.key + '\n\n' + sheet.teacher;
}
function asText(r) {
  return ['## ' + title(r), ...groups[r.task].map((k) => '## ' + label(r, k) + '\n' + printablePart(r, k))].join(
    '\n\n',
  );
}
function validate(c) {
  for (const k of ['grade', 'subject', 'topic'])
    if (!c[k]) {
      $(k).focus();
      notify(t('Укажите класс, предмет и тему.', 'Сыныпты, пәнді және тақырыпты енгізіңіз.'));
      return false;
    }
  return true;
}
export function planner(transfer, updateClasses) {
  let reviewEpoch=0;
  function discardProjectionDrafts(){
    reviewEpoch++;
    document.querySelectorAll('.f07-lesson-review').forEach(node=>node.remove());
    document.querySelectorAll('.p07-publish').forEach(box=>{
      box.querySelector('.p07-task').value='';box.querySelector('.p07-project').disabled=true;
    });
  }
  for(const id of ['grade','subject'])$(id)?.addEventListener('input',discardProjectionDrafts);
  const clearFragments=()=>document.querySelectorAll('.f08-fragment').forEach(h=>h.remove());
  window.addEventListener('teacher-exit',()=>{discardProjectionDrafts();clearFragments();});
  window.addEventListener('storage',e=>{
    if(!e.key||e.key==='teacher-session'||e.key==='teacher-signout')clearFragments();
    if(!e.key||e.key==='teacher-session'||e.key==='teacher-signout'||e.key==='ul_context'||e.key.startsWith('ul_classes_'))discardProjectionDrafts();
  });
  $('memory').innerHTML = `<article>
    <div class="row"><h2>${t('Как прошёл урок?', 'Сабақ қалай өтті?')}</h2>
      ${btn('demo', t('Заполнить пример', 'Үлгімен толтыру'), 'small')}</div>
    <div id="recall"></div><div id="warmup"></div>
    <label>${t('Заметка после урока', 'Сабақтан кейінгі жазба')}
    <textarea id="note" rows="4" maxlength="1200" placeholder="${t('Дошли до стр. 56. Часть класса при сложении дробей складывает и числители, и знаменатели. Не успели дать домашнее задание.', '56-бетке жеттік. Оқушылардың бір бөлігі бөлшектерді қосқанда алымдарын да, бөлімдерін де қосады. Үй тапсырмасын беріп үлгермедік.')}"></textarea></label>
    <div class="row"><label>${t('Параллельный класс · по желанию', 'Қатарлас сынып · міндетті емес')}
      <input id="parallel" maxlength="20" placeholder="5Б" list="classes"></label>
      ${btn('voice', '<i class="fas fa-microphone"></i> ' + t('Диктовать', 'Дауыспен енгізу'))}</div>
    <p>${t('Записи остаются в этом браузере. Диктовку может обрабатывать сервис браузера.', 'Жазбалар осы браузерде қалады. Дыбысты браузер қызметі өңдеуі мүмкін.')} ${sendHint}</p>
    <div class="actions">${btn('quick', t('Сохранить и получить карточки', 'Сақтап, карточкаларды алу'), 'primary')}
      ${btn('bridgeAI', t('Разобрать ошибку', 'Қатені талдау'))}</div>${result('bridge')}</article>
    <article><div class="row"><h2>${t('История уроков', 'Сабақтар тарихы')}</h2><input type="search" id="search" placeholder="${t('Класс, тема или дата', 'Сынып, тақырып не күн')}"></div><div id="history"></div></article>`;
  $('bundle').innerHTML = `<article><h2>${names.bundle}</h2>
    <p>${t('По одной теме получите ҚМЖ, слайды, рабочий лист, задания трёх уровней, игру, тесты и ключи.', 'Бір тақырыптан ҚМЖ, слайдтар, жұмыс парағы, үш деңгейлі тапсырмалар, ойын, тесттер мен жауаптар алыңыз.')}</p>
    <label>${names.goals}<textarea id="goals" maxlength="400" rows="2" placeholder="${t('Укажите коды из программы, если они известны', 'Бағдарлама кодтары белгілі болса, енгізіңіз')}"></textarea></label>
    <label>${t('Особенности урока', 'Сабақ ерекшеліктері')}<textarea id="wishes" maxlength="600" rows="2"></textarea></label>
    <label>${t('Учесть прошлый урок', 'Өткен сабақты ескеру')}<select id="previous"></select></label>
    <p>${sendHint}</p><div class="actions">${btn('bundleAI', t('Создать комплект урока', 'Сабақ жинағын жасау'), 'primary')}${btn('sample-bundle', t('Посмотреть пример · дроби', 'Үлгіні көру · бөлшектер'))}</div>${result('bundle')}</article>`;
  $('week').innerHTML = `<article><h2>${t('Пять учебных дней', 'Бес оқу күні')}</h2>
    <label>${t('Первый день', 'Бірінші күн')}<input type="date" id="start" value="${start}"></label>
    <label>${t('Подтемы по порядку · необязательно', 'Ретімен бес тақырыпша · міндетті емес')}<textarea id="schedule" rows="5" maxlength="1200"></textarea></label>
    <p>${sendHint}</p><div class="actions">${btn('weekAI', t('Подготовить неделю', 'Аптаны дайындау'), 'primary')}${btn('sample-week', t('Посмотреть пример недели', 'Апта үлгісін көру'))}</div>${result('week')}</article>`;
  // A draft belongs to this lesson context. Existing unqualified drafts are left untouched.
  const noteKey=()=>JSON.stringify(['grade','subject','topic'].map(k=>value(k).normalize('NFC').trim().toLocaleLowerCase().replace(/\s+/g,' ')));
  const pendingNotes=new Map();let shown=noteKey();
  const current=()=>pendingNotes.get(shown)??read('notes_v2',{})?.[shown]??{text:'',previous:''};
  function saveNote(text,previous=current().previous){
    const all=read('notes_v2',{});
    if(!all || typeof all!=='object' || Array.isArray(all))return false;
    const entry={text,previous};const ok=write('notes_v2',{...all,[shown]:entry});
    if(ok)pendingNotes.delete(shown);else pendingNotes.set(shown,entry);
    return ok;
  }
  const recover=document.createElement('button');recover.type='button';
  recover.textContent=t('Восстановить прошлый черновик','Алдыңғы жобаны қалпына келтіру');
  $('note').parentElement.after(recover);
  function restoreNote(){
    shown=noteKey();const entry=current();
    $('note').value=String(entry.text??'');recover.hidden=!entry.previous;
  }
  restoreNote();
  $('note').oninput=()=>{shown=noteKey();return saveNote($('note').value);};
  if(transfer?.note){
    const previous=current().text;
    $('note').value=transfer.note;
    saveNote(transfer.note,previous!==transfer.note?previous:current().previous);recover.hidden=!current().previous;
  }
  recover.onclick=()=>{
    const old=current();if(!old.previous)return;
    if(saveNote(old.previous,$('note').value))restoreNote();
  };
  dictate('voice', 'note');
  $('demo').onclick = () => {
    if (value('note') && !confirm(t('Заменить черновик примером?', 'Жобаны үлгімен ауыстыру керек пе?')))
      return;
    const fields = {
      grade: '5А',
      subject: 'Математика',
      topic: t('Сложение дробей', 'Бөлшектерді қосу'),
      parallel: '5Б',
      note: $('note').placeholder,
    };
    for (const [k, v] of Object.entries(fields)) $(k).value = v;
    saveContext();
    $('note').oninput();
    refresh();
  };
  function refresh() {
    if(shown!==noteKey())restoreNote();
    updateClasses();
    const history = load(),
      c = context();
    for (const [id, k] of [
      ['classes', 'grade'],
      ['subjects', 'subject'],
      ['topics', 'topic'],
    ]) {
      $(id).innerHTML = [...new Set(history.map((r) => r[k]))]
        .map((v) => `<option value="${attr(v)}"></option>`)
        .join('');
    }
    const matches = matching(
      history.filter((r) => r.task === 'bridge'),
      c,
    );
    const prev = $('previous').value;
    $('previous').innerHTML =
      `<option value="">${t('Без заметок', 'Жазбасыз')}</option>` +
      matches
        .map(
          (r) =>
            `<option value="${attr(r.id)}">${esc(day(r.date) + ' · ' + r.grade + ' · ' + r.topic + ' — ' + r.note.slice(0, 70))}</option>`,
        )
        .join('');
    if (matches.some((r) => r.id === prev)) $('previous').value = prev;
    const recap = matches.filter((r) => norm(r.grade) === norm(c.grade)).slice(0, 4);
    $('warmup').innerHTML = recap.length
      ? btn(
          'practice',
          t('Повторить по прошлым урокам', 'Өткен сабақтарды қайталау') + ' · ' + recap.length,
          'small',
        )
      : '';
    if (recap.length)
      $('practice').onclick = () =>
        display(
          recap.map((r) => r.parts.retry),
          c.grade + ' · ' + c.subject,
        );
    // A note shared from a parallel class on today's topic takes priority over older, unrelated lessons.
    const r = matches.find((item) => norm(item.topic) === norm(c.topic)) || matches[0];
    $('recall').innerHTML = r
      ? `<div class="tip"><b>${esc(r.grade + ' · ' + r.topic + ' · ' + day(r.date))}</b>
      <div>${esc(norm(c.grade) === norm(r.grade) ? r.parts.resume : r.parts.before)}</div>
      ${btn('recallOpen', t('Открыть карточки', 'Карточкаларды ашу'), 'small')}</div>`
      : '';
    if (r) $('recallOpen').onclick = () => show(r);
    drawHistory();
  }
  function reopen(r) {
    for (const k of ['grade', 'subject', 'topic']) $(k).value = r[k] || '';
    saveContext();
    refresh();
    go(panels[r.task]);
    show(r);
  }
  function drawHistory() {
    const history = load().filter((r) =>
      norm(title(r) + ' ' + r.date + ' ' + day(r.date) + ' ' + (r.parallel || '')).includes(norm(value('search'))),
    );
    $('history').innerHTML =
      history
        .map(
          (
            r,
            i,
          ) => `<div class="row entry"><button data-open="${i}">${esc(title(r))}<small>${esc(day(r.date))} · ${names[r.task]}</small></button>
      <button data-delete="${i}" class="entry-del" aria-label="${esc(t('Удалить из истории', 'Тарихтан жою') + ': ' + title(r))}" title="${t('Удалить из истории', 'Тарихтан жою')}">${window.ULIcon ? window.ULIcon('trash') : '×'}</button></div>`,
        )
        .join('') ||
      `<p>${t('Здесь появятся сохранённые карточки, комплекты и планы.', 'Сақталған карточкалар, жинақтар мен жоспарлар осы жерде болады.')}</p>`;
    $('history').onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.open) {
        reopen(history[b.dataset.open]);
      } else if (b.dataset.delete) {
        const r = history[b.dataset.delete];
        window
          .ULConfirm({
            title: t('Удалить запись?', 'Жазбаны жою керек пе?'),
            lead: title(r) + ' · ' + names[r.task],
            confirm: t('Удалить из истории', 'Тарихтан жою'),
            note: t('Вернуть запись будет нельзя', 'Жазбаны қайтару мүмкін емес'),
          })
          .then((yes) => {
            if (yes) drop(r);
          });
      }
    };
    function drop(r) {
      {
        if (
          write(
            'planner',
            load().filter((v) => v.id !== r.id),
          )
        ) {
          const out = $('result-' + r.task);
          if (out.dataset.id === r.id) out.replaceChildren();
          refresh();
        }
      }
    };
  }
  $('search').oninput = drawHistory;
  function show(r) {
    const out = $('result-' + r.task);
    const hasKey = groups[r.task].includes('key');
    const isBridge = r.task === 'bridge';
    const teacherLabel = isBridge ? t('Заметка и ответы · учителю', 'Жазба мен жауаптар · мұғалімге') : t('Ответы учителю', 'Мұғалімге жауаптар');
    const pupilParts = ['retry', 'before', 'home'];
    // Class notes and teaching instructions belong on the teacher side of the worksheet.
    let view = hasKey ? 'student' : 'all';
    const icon = (id) => (window.ULIcon ? window.ULIcon(id) : '');
    const partsFor = () => groups[r.task].filter((k) => {
      if (view === 'all') return true;
      const pupil = isBridge ? pupilParts.includes(k) : k !== 'key';
      return view === 'student' ? pupil : !pupil;
    });
    const textFor = () => ['## ' + title(r) + (view === 'key' ? ' · ' + teacherLabel : ''), ...partsFor().map((k) => '## ' + label(r, k) + '\n' + printablePart(r, k))].join('\n\n');
    out.dataset.id = r.id;
    out.dataset.ctx = [r.grade, r.subject, r.topic].map((v) => norm(v || '')).join('|');
    out.innerHTML = `<p class="stale" role="status" hidden>${t(
      'Этот материал подготовлен для данных из заголовка ниже. Поля сверху изменились: чтобы получить материал для новых данных, нажмите кнопку со звёздочкой ещё раз. Этот материал сохранён в истории.',
      'Бұл материал төмендегі тақырыптағы деректерге дайындалған. Жоғарыдағы өрістер өзгерді: жаңа деректерге материал алу үшін жұлдызшасы бар батырманы қайта басыңыз. Бұл материал тарихта сақталған.',
    )}</p><div class="result"><small>${esc(day(r.date))} · ${names[r.task]}</small><h2>${esc(title(r))}</h2>
    ${isBridge ? `<details data-bridge-note hidden><summary>${t('Исходная заметка · только учителю', 'Бастапқы жазба · тек мұғалімге')}</summary>${esc(r.note)}</details>` : ''}
    <p>${hint}</p><div class="actions">${btn('word-' + r.task, 'Word')}${btn('save-' + r.task, t('В мои материалы', 'Материалдарыма қосу'))}
    ${r.task === 'bridge' ? btn('use-in-plan', t('К комплекту урока', 'Сабақ жинағына өту'), 'ui-next') : ''}
    ${r.task === 'bridge' ? btn('reuse', t('Взять заметку за основу', 'Жазбаны негізге алу')) : ''}
    ${r.task === 'week' ? btn('shift', t('Сдвинуть на день', 'Бір күнге жылжыту')) : ''}</div>
    ${hasKey ? `<div role="tablist" class="view-tabs" aria-label="${t('Чья версия', 'Кімге арналған нұсқа')}">
      <button type="button" role="tab" aria-selected="true" data-view="student">${icon('student')}<span>${t('Лист ученика', 'Оқушы парағы')}</span></button>
      <button type="button" role="tab" aria-selected="false" data-view="key" data-key>${icon('key')}<span>${teacherLabel}</span></button></div>
      <p class="view-note" role="status"></p>` : ''}
    <details class="p07-publish" data-noi18n><summary>${t('Задание на экран ученика','Оқушы экранына тапсырма')}</summary>
      <label>${t('Напишите только то, что должен увидеть класс. Ключ, список оценок и заметки не переносятся.','Сыныпқа көрсетілетін тапсырманы ғана жазыңыз. Жауап кілті, бағалар мен жеке жазбалар көшірілмейді.')}
      <textarea class="p07-task" maxlength="1500" rows="3"></textarea></label>
      <button type="button" class="p07-project" disabled>${t('Показать задание классу','Тапсырманы сыныпқа көрсету')}</button></details>
    ${groups[r.task]
      .map(
        (k) => `<div class="part" data-part="${k}"${isBridge && !partsFor().includes(k) ? ' hidden' : ''}>
      <div class="row"><h3>${esc(label(r, k))}</h3><div class="actions">
      ${k === 'quiz' ? btn('runquiz', t('Открыть в играх', 'Ойындарда ашу'), 'ui-next') : k === 'key' || k.startsWith('day') ? '' : btn('show-' + k, (['slides','sheet','levels'].includes(k)?t('Предпросмотр и показ','Алдын ала қарау және көрсету'):t('Предпросмотр учителя','Мұғалімнің алдын ала қарауы')), 'small')}
      ${k.startsWith('day') ? btn('make-' + k, t('Собрать урок', 'Сабақ жасау'), 'ui-next') : ''}
      ${btn('edit-' + k, t('Изменить', 'Өзгерту'), 'small')}
      ${btn('print-' + k, t('Печать', 'Басып шығару'), 'small')}</div></div>
      <div class="content">${render(printablePart(r, k))}</div></div>`,
      )
      .join('')}</div>`;
    const publicInput=out.querySelector('.p07-task'),launch=out.querySelector('.p07-project');
    publicInput.oninput=()=>{launch.disabled=!publicInput.value.trim();};
    launch.onclick=()=>{if(publicInput.value.trim())projectStudent({text:publicInput.value.trim()},()=>launch.focus());};
    const find = (id) => out.querySelector('#' + id);
    find('word-' + r.task).onclick = () =>
      wordDownload(title(r) + (view === 'key' ? ' · ' + (isBridge ? t('только учителю', 'тек мұғалімге') : t('ответы', 'жауаптар')) : ''), render(textFor()));
    if (hasKey) {
      const res = out.querySelector('.result'),
        note = out.querySelector('.view-note');
      const notes = {
        student: isBridge
          ? t('Только задания. Перед выдачей проверьте текст.', 'Тек тапсырмалар. Таратпас бұрын мәтінді тексеріңіз.')
          : t('Без ответов. Так получат дети: на экране, в печати и в файле Word.', 'Жауапсыз. Балалар осылай алады: экранда, баспада және Word файлында.'),
        key: isBridge
          ? t('Только для учителя. Не раздавайте эту версию классу.', 'Тек мұғалімге. Бұл нұсқаны сыныпқа таратпаңыз.')
          : t('Только для вас. Ответы не выводятся на экран класса.', 'Тек сізге. Жауаптар сынып экранына шықпайды.'),
      };
      res.classList.add('lesson-view-student');
      note.textContent = notes.student;
      window.ULTabs(out.querySelector('.view-tabs'), (tab) => {
        view = tab.dataset.view;
        res.classList.toggle('lesson-view-student', view === 'student');
        res.classList.toggle('lesson-view-key', !isBridge && view === 'key');
        if (isBridge) {
          out.querySelector('[data-bridge-note]').hidden = view !== 'key';
          const shown = partsFor();
          out.querySelectorAll('[data-part]').forEach(part => { part.hidden = !shown.includes(part.dataset.part); });
          $('print').replaceChildren();
        }
        note.textContent = notes[view];
      });
    }
    find('save-' + r.task).onclick = (e) =>
      window.ULStatus(
        e.currentTarget,
        {
          busy: t('Сохраняем…', 'Сақталуда…'),
          done: t('Сохранено', 'Сақталды'),
          fail: t('Нет места. Повторить', 'Орын жоқ. Қайталау'),
          onFail: () => notify(t('Не удалось сохранить: в браузере нет места. Удалите старые материалы и повторите.', 'Сақталмады: браузерде орын жоқ. Ескі материалдарды өшіріп, қайталаңыз.')),
        },
        () => !!ULLib.get(ULLib.save({ ...r, task: 'other', topic: names[r.task] + ' · ' + r.topic, text: asText(r) })),
      );
    if (r.task === 'bridge')
      find('use-in-plan').onclick = () => {
        const parallel = r.parallel && norm(value('grade')) === norm(r.parallel);
        $('grade').value = parallel ? r.parallel : r.grade;
        $('subject').value = r.subject;
        $('topic').value = r.topic;
        saveContext();
        refresh();
        $('previous').value = r.id;
        go('bundle');
      };
    if (r.task === 'bridge')
      find('reuse').onclick = () => {
        if (value('note') && !confirm(t('Заменить черновик?', 'Жобаны ауыстыру керек пе?'))) return;
        for (const k of ['subject', 'grade', 'topic', 'parallel', 'note']) $(k).value = r[k];
        saveContext();
        $('note').oninput();
        refresh();
        $('note').focus();
      };
    if (r.task === 'week')
      find('shift').onclick = () => {
        const next = { ...r, start: localDate(r.start + 'T12:00:00', 1) };
        if (update(next)) show(next);
      };
    for (const k of groups[r.task]) {
      const part = find('edit-' + k).closest('.part'),
        content = part.querySelector('.content');
      if(r.task==='bundle'&&k==='sheet'){
        const host=document.createElement('section'),owner=personalAccount();part.append(host);
        attachFragment(host,{getText:()=>r.parts.sheet,lang:()=>document.documentElement.lang==='kk'?'kk':'ru',
          context:()=>[personalAccount(),r.id,value('grade'),value('subject'),value('topic')].join('|'),
          scopeOK:()=>!content.querySelector('textarea')&&owner===personalAccount()&&['grade','subject','topic'].every(k=>norm(value(k))===norm(r[k]||'')),
          apply:next=>{
            const live=load().find(item=>item.id===r.id);
            if(!live||live.parts?.sheet!==r.parts.sheet)return false;
            const result={...live,parts:{...live.parts,sheet:next}};
            if(!update(result,owner))return false;
            r.parts.sheet=next;content.innerHTML=render(printablePart(r,k));return true;
          }});
      }
      // Edit -> "Сохранить изменения" (check in a circle) -> "Сохранено" only after the write succeeded.
      // Only the label node and the icon change, never the whole button.
      find('edit-' + k).onclick = (e) => {
        const b = e.currentTarget,
          lb = b.querySelector('.ui-txt') || b,
          ico = () => b.querySelector('.ui-ico');
        const area = content.querySelector('textarea');
        if (!area) {
          content.innerHTML = '<textarea rows="8" maxlength="12000"></textarea>';
          content.firstChild.value = r.parts[k];
          content.firstChild.setAttribute('aria-label', label(r, k));
          content.firstChild.focus();
          lb.textContent = t('Сохранить изменения', 'Өзгерістерді сақтау');
          if (ico()) ico().outerHTML = icon('check');
        } else if (area.value.trim()) {
          const before = r.parts[k];
          r.parts[k] = area.value.trim();
          if (!update(r)) {
            r.parts[k] = before;
            notify(t('Не удалось сохранить. Текст остался в поле, попробуйте ещё раз.', 'Сақталмады. Мәтін өрісте қалды, қайталап көріңіз.'));
            return;
          }
          content.innerHTML = render(printablePart(r, k));
          if (k === 'quiz') {
            const key = out.querySelector('[data-part="key"] .content');
            if (key) key.innerHTML = render(printablePart(r, 'key'));
          }
          refresh();
          lb.textContent = t('Сохранено', 'Сақталды');
          setTimeout(() => {
            lb.textContent = t('Изменить', 'Өзгерту');
            if (ico()) ico().outerHTML = icon('edit');
          }, 1600);
        }
      };
      find('print-' + k).onclick = () => {
        if (isBridge) {
          if (!partsFor().includes(k)) return;
          if (view === 'key') window.addEventListener('afterprint', () => $('print').replaceChildren(), { once: true });
        }
        print(`<h2>${esc(title(r))}</h2><h3>${esc(label(r, k))}</h3>` + render(printablePart(r, k)));
      };
      if (find('show-' + k))
        find('show-' + k).onclick = () =>
          display(k === 'slides' ? r.parts[k].split(/\n+/) : [r.parts[k]], r.topic, ['slides','sheet','levels'].includes(k));
      if (k.startsWith('day'))
        find('make-' + k).onclick = () => {
          $('subject').value = r.subject;
          $('grade').value = r.grade;
          $('topic').value = r.parts[k].split('\n')[0].slice(0, 200);
          $('wishes').value = r.parts[k].slice(0, 600);
          saveContext();
          refresh();
          go('bundle');
        };
    }
    if (find('runquiz'))
      find('runquiz').onclick = () => {
        for (const k of ['subject', 'grade', 'topic']) $(k).value = r[k];
        saveContext();
        refresh();
        $('questions').value = r.parts.quiz;
        go('game');
      };
    requestAnimationFrame(() => out.scrollIntoView({ block: 'start' }));
  }
  function create(task, quick = false) {
    const c = context();
    if (!validate(c)) return;
    const note = value('note'),
      parallel = value('parallel');
    if (task === 'bridge' && (!note || norm(parallel) === norm(c.grade))) {
      notify(
        t(
          'Добавьте заметку. Параллельный класс должен отличаться от исходного.',
          'Жазба қосыңыз. Қатарлас сынып басқа болуы керек.',
        ),
      );
      return;
    }
    if (task === 'week' && !value('start')) {
      $('start').focus();
      return;
    }
    const creator = personalAccount();
    const r = { ...c, id: recordId(), date: localDate(), task };
    const params = { ...c, task };
    if (task === 'bridge') {
      Object.assign(r, { parallel, note });
      params.notes = note + (parallel ? '\n' + t('Параллельный класс ', 'Қатарлас сынып ') + parallel : '');
    } else if (task === 'bundle') {
      const prior = load().find((p) => p.id === value('previous'));
      params.goals = value('goals');
      params.notes = value('wishes');
      if (prior)
        params.source =
          prior.grade +
          ' · ' +
          prior.topic +
          '\n' +
          prior.note +
          '\n' +
          (norm(prior.grade) === norm(c.grade) ? prior.parts.retry : prior.parts.before);
    } else {
      r.start = value('start');
      params.notes = value('schedule');
    }
    function finish(parts) {
      r.parts = parts;
      if (update(r, creator)) {
        if (task === 'bridge' && value('note') === note) {
          $('note').value = '';
          saveNote('');
        }
        refresh();
      }
      show(r);
    }
    if (quick) return finish(immediate(r));
    const out=$('result-'+task),epoch=reviewEpoch;
    const clearReview=()=>out.parentElement.querySelector('.f07-lesson-review')?.remove();
    if(out.parentElement.querySelector('.f07-lesson-review textarea[data-edited]')&&!confirm(t('Заменить непроверенный черновик новым запросом?','Тексерілмеген нобайдың орнына жаңа сұрау жіберу керек пе?')))return;
    clearReview();
    function check(text){
      if(!text.trim())return ['empty'];
      const parts=parseBlocks(task,text);
      if(!parts)return ['blocks'];
      const issues=[];
      if(task==='bundle'){const quiz=questions(parts.quiz);if(quiz?.length!==4||quiz.some(q=>q.o.length!==4))issues.push('quiz');}
      if(Object.values(parts).some(part=>checkScript(part,document.documentElement.lang)))issues.push('language');
      return issues;
    }
    function review(text,partial=false){
      if(epoch!==reviewEpoch||personalAccount()!==creator)return;
      const issues=check(text);if(partial)issues.unshift('incomplete');
      if(!issues.length)return finish(parseBlocks(task,text));
      clearReview();
      const box=document.createElement('section');box.className='f07-lesson-review';out.before(box);
      reviewDraft(box,{text,issues,check,kk:document.documentElement.lang==='kk',
        accept:value=>{box.remove();if(personalAccount()===creator)finish(parseBlocks(task,value));}});
    }
    generate(task+'AI',params,review,review);
  }
  for (const task of ['bundle', 'week'])
    $('sample-' + task).onclick = () => {
      const r = { ...sample(task), date: localDate(), start: value('start') || start, id: recordId() };
      // The sample belongs to its own class and topic: show them in the fields too.
      for (const k of ['grade', 'subject', 'topic']) $(k).value = r[k];
      saveContext();
      update(r, personalAccount());
      refresh();
      show(r);
    };
  // /lesson?sample=bundle#bundle: the finished example opens at once (link from the home page)
  // The identifier stays in the fragment. Never recreate the example when resuming.
  if (!transfer && location.hash.startsWith('#resume=')) {
    const record = load().find(r => encodeURIComponent(r.id) === location.hash.slice(8));
    if (record?.parts && Object.hasOwn(panels,record.task)) {
      history.replaceState(history.state,'',location.pathname + '#' + panels[record.task]);
      reopen(record);
    } else {
      history.replaceState(history.state,'',location.pathname + '#memory');
      notify(t('Урок не найден в этом браузере. Откройте историю.', 'Сабақ осы браузерде табылмады. Тарихты ашыңыз.'));
    }
  }
  const wanted = new URLSearchParams(location.search).get('sample');
  if (wanted === 'bundle' || wanted === 'week') setTimeout(() => $('sample-' + wanted).click(), 0);
  $('quick').onclick = () => create('bridge', true);
  for (const k in panels) $(k + 'AI').onclick = () => create(k);
  refresh();
  return refresh;
}
