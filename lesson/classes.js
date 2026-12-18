import { $, context, t, value, read, write } from './common.js';
import { norm } from './model.js';

const key = ({ grade, subject }) =>
  JSON.stringify([norm(grade), subject.trim().toLowerCase().replace(/\s+/g, ' ')]);

function scope() {
  const shared = sessionStorage.getItem('teacher-session');
  const id = JSON.parse(shared || localStorage.getItem('teacher-session'))?.user?.id;
  return {
    name: 'ul_classes_v1_' + JSON.stringify(id || null),
    identity: JSON.stringify([id || null, !!shared]),
    store: id && !shared ? localStorage : sessionStorage,
  };
}

// Keep a selected shortcut out of the unscoped home-page draft.
export function initialContext() {
  try {
    const active = read('selectedClass', null, 'sessionStorage');
    if (active?.owner === scope().identity) return active.fields;
  } catch {}
  return read('context', {});
}

export function saveContext() {
  const fields = context();
  try {
    const { name, store, identity } = scope();
    if (store.getItem(name) !== null) {
      return write('selectedClass', { owner:identity, fields }, 'sessionStorage');
    }
    sessionStorage.removeItem('ul_selectedClass');
  } catch {
    return false;
  }
  return write('context', fields);
}

export function setupClasses() {
  const box = $('myClasses');
  box.innerHTML = `
    <div class="actions"><strong>${t('Мои классы','Менің сыныптарым')}</strong>
      <button id="addClass" aria-expanded="false" aria-controls="newClass">${t('+ Добавить класс','+ Сынып қосу')}</button>
      <button id="removeClass" hidden>${t('Убрать из списка','Тізімнен алып тастау')}</button>
    </div>
    <div id="classChoices" class="actions"></div>
    <form id="newClass" hidden>
      <label>${t('Класс','Сынып')}<input id="newGrade" required maxlength="20" placeholder="5Б"></label>
      <label>${t('Предмет','Пән')}<input id="newSubject" required maxlength="80" list="subjects"></label>
      <button class="primary">${t('Добавить и выбрать','Қосу және таңдау')}</button>
      <button type="button" id="cancelClass">${t('Отмена','Бас тарту')}</button>
    </form>
    <small id="classHint"></small>
    <div role="status"><span id="classStatus"></span> <button id="undoClass" hidden>${t('Вернуть','Қайтару')}</button></div>`;
  let owner, removed;
  const status = (msg) => { $('classStatus').textContent = msg; };
  function load() {
    const next = scope();
    if (owner && owner.identity !== next.identity) {
      if (read('selectedClass', null, 'sessionStorage')?.owner === owner.identity) {
        for (const id of ['grade','subject','topic','parallel']) $(id).value = '';
        sessionStorage.removeItem('ul_selectedClass');
      }
      removed = null;
      $('undoClass').hidden = true;
      $('newClass').reset();
      toggle(false);
      status('');

    }
    owner = next;
    const list = JSON.parse(owner.store.getItem(owner.name) ?? '[]');
    if (!Array.isArray(list) || !list.every(r => r &&
      ['grade','subject','topic'].every(k => typeof r[k] === 'string'))) throw new Error('Invalid list');
    return list;
  }
  function save(list) {
    owner.store.setItem(owner.name, JSON.stringify(list));
  }
  function run(action) {
    try { action(load()); }
    catch {
      status(t('Список или тему не удалось сохранить. Проверьте память браузера.',
        'Тізімді немесе тақырыпты сақтау мүмкін болмады. Браузер жадын тексеріңіз.'));
    }
  }
  function render(list) {
    const current = key(context());
    const choices = $('classChoices');
    choices.replaceChildren();
    for (const item of list) {
      const button = document.createElement('button');
      button.textContent = item.grade + ' · ' + item.subject;
      button.dataset.pair = key(item);
      button.onclick = () => run(fresh => {
        const target = fresh.find(r => key(r) === key(item));
        if (target) select(target, fresh);
        else render(fresh);
      });
      choices.append(button);
    }
    $('classHint').textContent = owner.store === localStorage
      ? t('Классы и их темы сохраняются в этом браузере для вашего аккаунта.',
          'Сыныптар мен тақырыптар осы браузерде аккаунтыңыз үшін сақталады.')
      : t('Классы и их темы доступны до закрытия вкладки.',
          'Сыныптар мен тақырыптар қойынды жабылғанша қолжетімді.');
    mark(current);
  }
  function mark(current) {
    let found = false;
    for (const button of $('classChoices').children) {
      const active = button.dataset.pair === current;
      button.setAttribute('aria-pressed', String(active));
      found ||= active;
    }
    $('removeClass').hidden = !found;
    $('classHint').hidden = $('newClass').hidden && !$('classChoices').childElementCount;
  }
  function toggle(open) {
    $('newClass').hidden = !open;
    $('addClass').setAttribute('aria-expanded', String(open));
    mark(key(context()));
    if (open) {
      $('newGrade').value = value('grade');
      $('newSubject').value = value('subject');
      $('newGrade').select();
    } else $('addClass').focus();
  }
  function select(item, list, create = false) {
    const current = context();
    const same = key(current) === key(item) && current.topic === item.topic;
    const unsaved = current.topic && !list.some(r => key(r) === key(current) && r.topic === current.topic);
    if (!same && (unsaved || value('note')) && !confirm(t(
      'Сменить класс или предмет? Несохранённая тема будет заменена. Заметка останется в поле, проверьте её перед созданием урока.',
      'Сыныпты немесе пәнді ауыстырасыз ба? Сақталмаған тақырып ауысады. Жазба өрісте қалады, сабақ жасамас бұрын оны тексеріңіз.'))) return;
    if (create) {
      list.push(item);
      save(list);
    }
    if (same && create) saveContext();
    if (!same) {
      for (const k of ['grade','subject','topic']) $(k).value = item[k];
      $('grade').dispatchEvent(new Event('input', { bubbles:true }));
    }
    toggle(false);
    render(list);
    $('topic').focus();
  }
  $('addClass').onclick = () => toggle($('newClass').hidden);
  $('cancelClass').onclick = () => toggle(false);
  $('newClass').onsubmit = e => {
    e.preventDefault();
    run(list => {
      const item = { grade:value('newGrade'), subject:value('newSubject'), topic:'' };
      if (!norm(item.grade) || !item.subject) {
        status(t('Укажите класс и предмет.', 'Сынып пен пәнді енгізіңіз.'));
        return;
      }
      const existing = list.find(r => key(r) === key(item));
      if (key(context()) === key(item)) item.topic = value('topic');
      select(existing || item, list, !existing);
    });
  };
  $('removeClass').onclick = () => run(list => {
    const i = list.findIndex(r => key(r) === key(context()));
    if (i < 0) return render(list);
    const [item] = list.splice(i,1);
    save(list);
    removed = item;
    render(list);
    status(t('Убрано из списка. Уроки сохранены.', 'Тізімнен алынды. Сабақтар сақталды.'));
    $('undoClass').hidden = false;
  });
  $('undoClass').onclick = () => run(list => {
    if (!list.some(r => key(r) === key(removed))) {
      list.push(removed);
      save(list);
    }
    if (key(removed) === key(context())) saveContext();
    removed = null;
    $('undoClass').hidden = true;
    status('');
    render(list);
  });
  $('topic').addEventListener('input', () => run(list => {
    const item = list.find(r => key(r) === key(context()));
    if (item) {
      item.topic = value('topic');
      save(list);
    }
  }));
  const reload = () => run(render);
  window.addEventListener('pageshow', reload);
  // A temporary login need not change localStorage's account key. The local
  // exit event can fire before logout finishes clearing the temporary account.
  window.addEventListener('teacher-exit',()=>queueMicrotask(reload));
  window.addEventListener('storage', e => {
    if (!e.key || e.key === owner?.name || e.key === 'teacher-session') reload();
  });
  reload();
  return () => mark(key(context()));
}
