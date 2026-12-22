await globalThis.window?.ULPrivate?.ready;
// СОР/СОЧ constructor page: an editable table of tasks (goal, level, criterion, task and answer for variants A and B,
// descriptors with points), variant B made by the computer or by AI, a check of the whole work, dependent fields
// updated only after the teacher confirms, and the student and teacher versions as Word, PDF and print.
// Works are kept in this browser (ul_sor_works); nothing is sent anywhere except the AI requests the teacher starts.
import { sorExportReady } from './sor-export-ready.js?v=1';
import {
  assessmentTemplate, readTemplate, workFromTemplate, templateLimit,
  newWork, newTask, copyAssessment, example, check, variantB, findExample, format, points, total, LEVELS,
  studentHtml, teacherHtml, parseVariantLines, parseWorkLines, uid,
} from './sor-model.js?v=7';

const $ = (id) => document.getElementById(id);
const KK = document.documentElement.lang === 'kk';
const T = (ru, kk) => KK && kk ? kk : (KK && window.UL_I18N && UL_I18N.t ? UL_I18N.t(ru) : ru);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const icon = (id) => (window.ULIcon ? window.ULIcon(id) : '');
const KEY='ul_sor_workspace';
function packet(){
  const raw=window.ULPrivate.local.getItem(KEY);
  if(raw===null)return {current:null,works:[]};
  const p=JSON.parse(raw);
  if(!p || !Array.isArray(p.works) || ![null,'string'].includes(p.current===null?null:typeof p.current))throw Error('Invalid assessment workspace');
  return p;
}
function storedWorks(){return packet().works;}
function readAll(){try{return storedWorks();}catch{return [];}}
function writeAll(works,current=works[0]?.id??null){
  try{window.ULPrivate.local.setItem(KEY,JSON.stringify({current,works}));return true;}catch{return false;}
}
function normalize(w) {
  const base = newWork();
  w = { ...base, ...w };
  w.tasks = (Array.isArray(w.tasks) ? w.tasks : []).map((t) => ({ ...newTask(), ...t, descriptors: Array.isArray(t.descriptors) && t.descriptors.length ? t.descriptors : [{ text: '', points: 1 }], review: t.review || {} }));
  return w;
}

let work, view = 'A', saveTimer, cleared = false;
let previewId = null; // Merely viewing an example is not a new draft. The first edit can save it under its own id.
window.addEventListener('ul:clear-data', () => {
  cleared = true;
  clearTimeout(saveTimer);
});
window.addEventListener('pagehide', () => {
  if (saveTimer && !cleared) save(true);
});

function bindTemplates() {
  const dialog = $('sbExchange'), body = $('sbExchangeBody'), picker = $('sbTemplateFile');
  const accept = $('sbAccept'), send = $('sbSend'), reviewed = $('sbReviewed');
  const error = $('sbExchangeError'), info = $('sbExchangeInfo');
  const label = (id, ru, kk) => { $(id).textContent = T(ru,kk); };
  label('sbImport','Открыть шаблон из файла','Файлдан үлгіні ашу');
  label('sbTemplate','Шаблон для коллеги','Әріптеске арналған үлгі');
  label('sbTransferHint','Для печати скачайте Word. Чтобы коллега мог редактировать задания, передайте файл шаблона. Его можно открыть здесь через «Открыть шаблон из файла».',
    'Басып шығару үшін Word файлын жүктеңіз. Әріптесіңіз тапсырмаларды өңдей алуы үшін үлгі файлын жіберіңіз. Оны осында «Файлдан үлгіні ашу» арқылы ашуға болады.');
  label('sbCancel','Закрыть','Жабу');
  label('sbReviewText','Я проверил текст и убрал личные данные и ответы.','Мәтінді тексердім, жеке деректер мен жауаптарды алып тастадым.');
  label('sbSend','Поделиться файлом','Файлмен бөлісу');
  $('sbDismiss').setAttribute('aria-label',T('Закрыть','Жабу'));
  $('sbCancel').onclick = $('sbDismiss').onclick = () => dialog.close();
  $('sbTemplate').insertAdjacentHTML('afterbegin',icon('share'));
  $('sbImport').insertAdjacentHTML('afterbegin',icon('folderPlus'));
  function reset(importing) {
    body.replaceChildren();
    error.textContent = info.textContent = '';
    reviewed.checked = false;
    $('sbReview').hidden = accept.hidden = send.hidden = true;
    accept.disabled = send.disabled = true;
    label('sbExchangeTitle', importing?'Шаблон коллеги':'Что получит коллега', importing?'Әріптестің үлгісі':'Әріптес не алады?');
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  function display(data, importing) {
    info.textContent = importing
      ? T('Будет создана отдельная работа в этом браузере. Укажите свой класс и время, добавьте цели, критерии, дескрипторы и ответы.',
          'Осы браузерде бөлек жұмыс жасалады. Сынып пен уақытты көрсетіп, мақсаттарды, критерийлерді, дескрипторлар мен жауаптарды қосыңыз.')
      : T('Только вариант А. Поля класса, ответов и заметок исключены. Проверьте имена и ответы внутри текста. Правки здесь изменят только шаблон.',
          'Тек А нұсқасы. Сынып, жауап пен жазба өрістері кірмейді. Мәтіндегі есімдер мен жауаптарды тексеріңіз. Мұндағы өзгерістер тек үлгіге енгізіледі.');
    const type = document.createElement('b');
    type.textContent = T(data.kind) + ' · ' + T('Вариант А','А нұсқасы');
    const sum = data.tasks.reduce((n,t) => n+t.points.reduce((a,b)=>a+b,0),0);
    type.textContent += ' · ' + T('Всего баллов','Жалпы балл') + ' ' + sum;
    body.append(type);
    function entry(obj,field,title,max) {
      const row = document.createElement('p');
      const heading = document.createElement('b');
      heading.textContent = title;
      row.append(heading);
      body.append(row);
      if (importing) row.append(document.createTextNode(obj[field]));
      else {
        const input = document.createElement(field==='text'?'textarea':'input');
        input.maxLength = max;
        if (field==='text') input.rows = 3;
        input.setAttribute('aria-label',title);
        input.value = obj[field];
        row.append(input);
        function fit() {
          if (field !== 'text') return;
          input.style.height = 'auto';
          input.style.height = input.scrollHeight + 4 + 'px';
        }
        fit();
        input.oninput = () => {
          fit();
          obj[field] = input.value;
          reviewed.checked = false;
          accept.disabled = send.disabled = true;
          error.textContent = '';
        };
      }
    }
    entry(data,'subject',T('Предмет','Пән'),80);
    entry(data,'section',data.kind==='СОР'?T('Раздел','Бөлім'):T('Четверть','Тоқсан'),120);
    data.tasks.forEach((task,i) => entry(task,'text',T('Задание ','Тапсырма ')+(i+1)+' · '+T('Баллы','Балл')+' '+task.points.join(' + '),1500));
    accept.hidden = false;
    if (importing) {
      accept.disabled = false;
      accept.textContent = T('Создать отдельную работу','Бөлек жұмыс жасау');
      accept.onclick = () => {
        const next = workFromTemplate(data);
        if (!persistBeforeLeaving()) { error.textContent = $('sbSaved').textContent; return; }
        const previous = work;
        work = next;
        if (!save(true)) {
          work = previous;
          drawWorks();
          error.textContent = $('sbSaved').textContent;
          return;
        }
        dialog.close();
        fillMeta(); draw(); preview();
        $('sbGrade').focus();
        say(T('Шаблон открыт. Укажите класс и проверьте время.','Үлгі ашылды. Сынып пен уақытты тексеріңіз.'));
      };
      return;
    }
    $('sbReview').hidden = false;
    accept.textContent = T('Скачать шаблон','Үлгіні жүктеу');
    const file = () => new File([JSON.stringify(data)],'Ustaz-Lab.ustaz.json',{type:'application/json'});
    try { send.hidden = !(navigator.share && navigator.canShare?.({files:[file()]})); } catch {}
    reviewed.onchange = () => {
      accept.disabled = send.disabled = true;
      if (!reviewed.checked) return;
      try { readTemplate(JSON.stringify(data)); }
      catch {
        reviewed.checked = false;
        error.textContent = T('Проверьте предмет, раздел и текст каждого задания.','Пәнді, бөлімді және әр тапсырманың мәтінін тексеріңіз.');
        return;
      }
      error.textContent = '';
      accept.disabled = send.disabled = false;
    };
    accept.onclick = () => {
      if (!reviewed.checked) return;
      const link = document.createElement('a'), blob = file();
      link.download = blob.name;
      link.href = URL.createObjectURL(blob);
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),60000);
      dialog.close();
    };
    send.onclick = async () => {
      if (!reviewed.checked) return;
      try { await navigator.share({files:[file()]}); dialog.close(); }
      catch (e) {
        if (e.name!=='AbortError') error.textContent=T('Скачайте шаблон и отправьте его как файл.','Үлгіні жүктеп, файл ретінде жіберіңіз.');
      }
    };
  }
  $('sbTemplate').onclick = () => {
    reset(false);
    try { display(assessmentTemplate(work),false); }
    catch { error.textContent=T('Заполните предмет, раздел или четверть, все задания А и баллы от 1 до 20 за каждый дескриптор.',
      'Пәнді, бөлімді немесе тоқсанды, А нұсқасындағы барлық тапсырмаларды және әр дескрипторға 1–20 балл енгізіңіз.'); }
  };
  $('sbImport').onclick = () => picker.click();
  picker.onchange = async () => {
    const file = picker.files[0];
    picker.value = '';
    if (!file) return;
    try {
      if (file.size > templateLimit) throw Error();
      const data = readTemplate(await file.text());
      reset(true);
      display(data,true);
    } catch {
      if (!dialog.open) reset(true);
      error.textContent=T('Выберите файл шаблона Ustaz Lab (.ustaz.json) до 1 МБ. Текущая работа не изменена.',
        '1 МБ дейінгі Ustaz Lab үлгісін (.ustaz.json) таңдаңыз. Ағымдағы жұмыс өзгерген жоқ.');
    }
  };
}

function init() {
  const all = readAll();
  let cur;
  try { cur = packet().current; } catch {}
  work = normalize(all.find((w) => w.id === cur) || all[0] || newWork());
  fillMeta();
  drawWorks();
  draw();
  bind();
  setupTabs();
  bindTemplates();
  $('sbExample').querySelector('.ui-lbl').textContent = T('Открыть пример', 'Мысалды ашу');
  preview();
  if (new URLSearchParams(location.search).get('example') && !all.length && empty(work)) loadExample();
}

// ---------- saving ----------
function save(now) {
  if (cleared) return false;
  if (work.id === previewId) previewId = null; // An intentional edit, copy or variant, not a navigation.
  if (!now) staleCheck();
  clearTimeout(saveTimer);
  const run = () => {
    saveTimer = null;
    work.updated = Date.now();
    let stored;
    try { stored = storedWorks(); }
    catch {
      $('sbSaved').className = 'sb-saved err';
      $('sbSaved').textContent = T('Не удалось прочитать сохранённые работы. Скачайте копию в Word.', 'Сақталған жұмыстарды оқу мүмкін болмады. Көшірмесін Word пішімінде жүктеңіз.');
      return false;
    }
    const list = stored.filter((w) => w.id !== work.id);
    if (empty(work) && list.length === stored.length) { $('sbSaved').textContent = ''; drawWorks(); return true; }   // an untouched new work is not stored
    const ok = writeAll([work, ...list]);

    const s = $('sbSaved');
    s.textContent = ok ? (window.ULPrivate.mode==='device'?T('Сохранено на этом устройстве','Осы құрылғыда сақталды'):window.ULPrivate.mode==='verified'?T('Сохранено для вашего аккаунта','Аккаунтыңызға сақталды'):T('Сохранено в этой вкладке','Осы қойындыда сақталды')) : T('Не сохранилось: в браузере нет места. Скачайте Word, чтобы не потерять работу.');
    s.className = 'sb-saved ' + (ok ? 'ok' : 'err');
    drawWorks();
    return ok;
  };
  if (now) return run();
  $('sbSaved').textContent = T('Сохраняем…');
  $('sbSaved').className = 'sb-saved';
  saveTimer = setTimeout(run, 500);
}
function blankTask(t) {
  return ![t.textA, t.textB, t.answerA, t.answerB, t.goal, t.criterion].some((v) => v.trim()) &&
    t.level === 'Применение' && t.descriptors.length === 1 &&
    !t.descriptors[0].text.trim() && t.descriptors[0].points === 1;
}
function empty(w) {
  return w.kind === 'СОР' && !w.grade.trim() && !w.subject.trim() && !w.section.trim() &&
    w.minutes === 20 && w.tasks.length === 1 && blankTask(w.tasks[0]);
}
function persistBeforeLeaving() {
  if (work.id === previewId) return true;
  if (save(true)) return true;
  $('sbSaved').scrollIntoView({ block: 'center' });
  say($('sbSaved').textContent);
  return false;
}
function title(w) { return [T(w.kind), w.subject, w.grade, w.section, w.copyNumber && T('Копия №', 'Көшірме №') + w.copyNumber].filter(Boolean).join(' · ') || T('Новая работа'); }
function drawWorks() {
  const sel = $('sbWorks'), list = readAll();
  const here = list.some((w) => w.id === work.id);
  sel.closest('label').hidden = !list.length;
  const start = !here && empty(work);
  $('sbStartLabel').textContent = start ? T('С чего начать?', 'Неден бастайсыз?') : T('Действия с работой', 'Жұмыспен әрекеттер');
  $('sbNew').querySelector('.ui-lbl').textContent = start ? T('Начать с нуля', 'Басынан бастау') : T('Новая работа', 'Жаңа жұмыс');
  sel.innerHTML = (here ? '' : `<option value="" selected>${esc(empty(work) ? T('Новая работа: начните заполнять') : title(work))}</option>`) +
    list.map((w) => `<option value="${esc(w.id)}"${w.id === work.id ? ' selected' : ''}>${esc(title(w))}</option>`).join('');
  $('sbDup').hidden = empty(work);
  $('sbDelWork').hidden = !here;
}

// ---------- meta ----------
function fillMeta() {
  // Never carry a teacher key into another assessment.
  if (view !== "A") $('sbTabs').querySelector('[data-view="A"]').click();
  $('sbKind').value = work.kind; $('sbSubj').value = work.subject; $('sbGrade').value = work.grade;
  $('sbSection').value = work.section; $('sbMin').value = work.minutes || '';
  sectionLabel();
  // results of the check and of variant B belong to the previous work
  $('sbIssues').innerHTML = ''; $('sbBMsg').textContent = ''; staleCheck();
}
function sectionLabel() { $('sbSectionL').firstChild.nodeValue = (work.kind === 'СОЧ' ? T('Четверть') : T('Раздел')) + ' '; }

// ---------- the table ----------
function field(i, f, value, opts = {}) {
  const flag = work.tasks[i].review[f] ? ' sb-review' : '';
  const label = opts.label ? `<span class="sb-mini">${esc(opts.label)}</span>` : '';
  if (opts.area) return `<label class="sb-f${flag}">${label}<textarea data-i="${i}" data-f="${f}" rows="${opts.rows || 3}" maxlength="${opts.max || 1500}" aria-label="${esc(opts.aria)}">${esc(value)}</textarea></label>`;
  return `<label class="sb-f${flag}">${label}<input data-i="${i}" data-f="${f}" value="${esc(value)}" maxlength="${opts.max || 200}" aria-label="${esc(opts.aria)}"></label>`;
}
function suggest(i, v) {
  const t = work.tasks[i];
  if (t['answer' + v].trim()) return '';
  const ex = findExample(t['text' + v]);
  return ex ? `<button type="button" class="sb-suggest" data-do="suggest" data-i="${i}" data-v="${v}">${esc(T('Вставить ответ'))} ${esc(format(ex.value))}</button>` : '';
}
function row(t, i) {
  const n = i + 1;
  const descr = t.descriptors.map((d, j) => `<div class="sb-d">
      <label class="sb-f${t.review['d' + j] ? ' sb-review' : ''}"><textarea data-i="${i}" data-f="d" data-j="${j}" rows="2" maxlength="300" aria-label="${esc(T('Дескриптор') + ' ' + (j + 1) + ', ' + T('задание') + ' ' + n)}">${esc(d.text)}</textarea></label>
      <label class="sb-f sb-pts"><input type="number" min="1" max="20" step="1" inputmode="numeric" data-i="${i}" data-f="p" data-j="${j}" value="${esc(d.points)}" aria-label="${esc(T('Балл за дескриптор') + ' ' + (j + 1) + ', ' + T('задание') + ' ' + n)}"></label>
      <button type="button" class="sb-x" data-do="deldesc" data-i="${i}" data-j="${j}" aria-label="${esc(T('Удалить дескриптор') + ' ' + (j + 1) + ', ' + T('задание') + ' ' + n)}" title="${esc(T('Удалить дескриптор'))}"${t.descriptors.length < 2 ? ' disabled' : ''}>${icon('trash')}</button>
    </div>`).join('');
  return `<tbody class="sb-task" data-i="${i}" data-noi18n>
  <tr class="sb-head"><th colspan="6" scope="rowgroup"><span class="sb-num">${esc(T('Задание'))} ${n}</span><span class="sb-sum">${points(t)} ${esc(T('балл.'))}</span>
    <span class="sb-acts">
      <button type="button" class="sb-a" data-do="up" data-i="${i}"${i ? '' : ` disabled title="${esc(T('Это задание уже первое'))}"`}>${icon('up')}<span>${esc(T('Выше'))}</span></button>
      <button type="button" class="sb-a" data-do="down" data-i="${i}"${i < work.tasks.length - 1 ? '' : ` disabled title="${esc(T('Это задание уже последнее'))}"`}>${icon('down2')}<span>${esc(T('Ниже'))}</span></button>
      <button type="button" class="sb-a" data-do="copy" data-i="${i}">${icon('copy')}<span>${esc(T('Создать копию'))}</span></button>
      <button type="button" class="sb-a sb-danger" data-do="del" data-i="${i}">${icon('trash')}<span>${esc(T('Удалить задание'))}</span></button>
    </span></th></tr>
  <tr>
    <td data-l="${esc(T('Цель обучения'))}">${field(i, 'goal', t.goal, { area: true, rows: 3, max: 400, aria: T('Цель обучения') + ', ' + T('задание') + ' ' + n })}</td>
    <td data-l="${esc(T('Уровень'))}"><label class="sb-f"><select data-i="${i}" data-f="level" aria-label="${esc(T('Уровень мыслительных навыков') + ', ' + T('задание') + ' ' + n)}">${LEVELS.map((l) => `<option value="${esc(l)}"${l === t.level ? ' selected' : ''}>${esc(T(l))}</option>`).join('')}</select></label></td>
    <td data-l="${esc(T('Критерий оценивания'))}">${field(i, 'criterion', t.criterion, { area: true, rows: 3, max: 400, aria: T('Критерий оценивания') + ', ' + T('задание') + ' ' + n })}</td>
    <td data-l="${esc(T('Задание'))}">${field(i, 'textA', t.textA, { area: true, rows: 3, label: T('Вариант А'), aria: T('Текст задания, вариант А') + ', ' + n })}${field(i, 'textB', t.textB, { area: true, rows: 3, label: T('Вариант Б'), aria: T('Текст задания, вариант Б') + ', ' + n })}</td>
    <td data-l="${esc(T('Ответ'))}">${field(i, 'answerA', t.answerA, { label: T('Вариант А'), aria: T('Ответ, вариант А') + ', ' + n })}${suggest(i, 'A')}${field(i, 'answerB', t.answerB, { label: T('Вариант Б'), aria: T('Ответ, вариант Б') + ', ' + n })}${suggest(i, 'B')}</td>
    <td data-l="${esc(T('Дескрипторы и баллы'))}" class="sb-dcell">${descr}
      <button type="button" class="sb-a" data-do="adddesc" data-i="${i}">${icon('plus')}<span>${esc(T('Добавить дескриптор'))}</span></button></td>
  </tr></tbody>`;
}
function draw(focus) {
  const table = $('sbRows');
  table.querySelectorAll('tbody').forEach((b) => b.remove());
  table.insertAdjacentHTML('beforeend', work.tasks.map(row).join(''));
  $('sbTotal').textContent = total(work);
  $('sbCount').textContent = work.tasks.length;
  if (focus) { const el = $('sbRows').querySelector(focus); if (el) el.focus(); }
}

// ---------- editing ----------
const before = {};
function bind() {
  for (const [id, k] of [['sbKind', 'kind'], ['sbSubj', 'subject'], ['sbGrade', 'grade'], ['sbSection', 'section'], ['sbMin', 'minutes']]) {
    $(id).addEventListener('input', () => { work[k] = k === 'minutes' ? Number($(id).value) : $(id).value; if (k === 'kind') sectionLabel(); save(); preview(); });
  }
  const rows = $('sbRows');
  rows.addEventListener('focusin', (e) => { const el = e.target; if (el.dataset.f === 'textA' || el.dataset.f === 'textB') before[el.dataset.i + el.dataset.f] = el.value; });
  rows.addEventListener('input', (e) => {
    const el = e.target, i = +el.dataset.i, t = work.tasks[i];
    if (!t) return;
    const f = el.dataset.f;
    if (f === 'd') t.descriptors[+el.dataset.j].text = el.value;
    else if (f === 'p') { t.descriptors[+el.dataset.j].points = Number(el.value); el.closest('tbody').querySelector('.sb-sum').textContent = points(t) + ' ' + T('балл.'); $('sbTotal').textContent = total(work); }
    else t[f] = el.value;
    if (t.review[f === 'd' ? 'd' + el.dataset.j : f]) { delete t.review[f === 'd' ? 'd' + el.dataset.j : f]; el.closest('.sb-f').classList.remove('sb-review'); }
    save(); preview();
  });
  rows.addEventListener('change', (e) => {
    const el = e.target, f = el.dataset.f;
    if (f === 'textA' || f === 'textB') {
      const was = before[el.dataset.i + f];
      if (was !== undefined && was !== el.value) dependents(+el.dataset.i, f === 'textA' ? 'A' : 'B');
    }
    if (f === 'answerA' || f === 'answerB') redrawSuggest(+el.dataset.i);
  });
  rows.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-do]');
    if (!b) return;
    const i = +b.dataset.i, t = work.tasks[i];
    switch (b.dataset.do) {
      case 'up': case 'down': {
        const j = b.dataset.do === 'up' ? i - 1 : i + 1;
        [work.tasks[i], work.tasks[j]] = [work.tasks[j], work.tasks[i]];
        save(); draw(`[data-do=${b.dataset.do}][data-i="${j}"]`); preview();
        say(T('Задание перемещено на место') + ' ' + (j + 1) + '.');
        break;
      }
      case 'copy':
        work.tasks.splice(i + 1, 0, { ...JSON.parse(JSON.stringify(t)), id: uid() });
        save(); draw(`[data-i="${i + 1}"][data-f=textA]`); preview();
        say(T('Создана копия задания') + ' ' + (i + 1) + '. ' + T('Исходное задание не изменилось.'));
        break;
      case 'del':
        window.ULConfirm({ title: T('Задание') + ' ' + (i + 1) + ': ' + T('удалить?'), lead: (t.textA || T('Пустое задание')).slice(0, 140), confirm: T('Удалить задание'), note: points(t) + ' ' + T('балл. будут вычтены из общего балла') }).then((yes) => {
          if (!yes) return;
          work.tasks.splice(i, 1);
          if (!work.tasks.length) work.tasks.push(newTask());
          save(); draw(); preview(); say(T('Задание удалено.'));
          $('sbAdd').focus();
        });
        break;
      case 'adddesc':
        t.descriptors.push({ text: '', points: 1 });
        save(); draw(`[data-i="${i}"][data-f=d][data-j="${t.descriptors.length - 1}"]`); preview();
        break;
      case 'deldesc': {
        const j = +b.dataset.j, d = t.descriptors[j];
        window.ULConfirm({ title: T('Удалить дескриптор?'), lead: (d.text || T('Пустой дескриптор')) + ' · ' + d.points + ' ' + T('балл.'), confirm: T('Удалить дескриптор') }).then((yes) => {
          if (!yes) return;
          t.descriptors.splice(j, 1);
          save(); draw(`[data-do=adddesc][data-i="${i}"]`); preview();
        });
        break;
      }
      case 'suggest': {
        const v = b.dataset.v, ex = findExample(t['text' + v]);
        if (ex) { t['answer' + v] = format(ex.value, t['answer' + (v === 'A' ? 'B' : 'A')]); delete t.review['answer' + v]; save(); draw(`[data-i="${i}"][data-f=answer${v}]`); preview(); }
        break;
      }
    }
  });
  $('sbAdd').addEventListener('click', () => {
    work.tasks.push(newTask());
    save(); draw(`[data-i="${work.tasks.length - 1}"][data-f=goal]`); preview();
  });
  $('sbNew').addEventListener('click', () => {
    if (empty(work) && !readAll().some(w => w.id === work.id)) {
      $('sbSubj').focus();
      say(T('Укажите предмет, чтобы начать работу.', 'Жұмысты бастау үшін пәнді көрсетіңіз.'));
      return;
    }
    if (!persistBeforeLeaving()) return;
    work = newWork(); fillMeta(); draw(); save(true); preview();
    $('sbSubj').focus();
    say(T('Начата новая работа. Предыдущая сохранена в списке «Мои работы».'));
  });
  $('sbExample').addEventListener('click', loadExample);
  $('sbDup').addEventListener('click', () => {
    if (empty(work)) return;
    if (!persistBeforeLeaving()) return;
    work = normalize(copyAssessment(work, readAll()));
    fillMeta(); draw(); preview();
    if (!persistBeforeLeaving()) return;
    $('sbGrade').focus();
    $('sbGrade').select();
    say(T('Копия готова. Для другого класса измените поле «Класс».', 'Көшірме дайын. Басқа сынып үшін «Сынып» өрісін өзгертіңіз.'));
  });
  $('sbWorks').addEventListener('change', () => {
    const w = readAll().find((x) => x.id === $('sbWorks').value);
    if (!w) return;
    if (!persistBeforeLeaving()) return;
    work = normalize(w); fillMeta(); draw(); preview(); drawWorks();
    $('sbSaved').textContent = '';
    try { writeAll(storedWorks(),work.id); } catch {}
    say(T('Открыта работа') + ': ' + title(work));
  });
  $('sbDelWork').addEventListener('click', () => {
    window.ULConfirm({ title: T('Удалить работу?'), lead: title(work), confirm: T('Удалить с этого устройства'), note: T('Вернуть её будет нельзя') }).then((yes) => {
      if (!yes) return;
      try {
        if (!writeAll(storedWorks().filter((w) => w.id !== work.id))) throw new Error('Storage unavailable');
      } catch {
        say(T('Не удалось удалить работу.', 'Жұмысты өшіру мүмкін болмады.'));
        return;
      }
      const rest = readAll();
      work = normalize(rest[0] || newWork());
      fillMeta(); draw(); save(true); preview();
      say(T('Работа удалена.'));
    });
  });
  $('sbMakeB').addEventListener('click', makeB);
  $('sbAiB').addEventListener('click', aiB);
  $('sbAiWork').addEventListener('click', aiWork);
  // errors turn the button red with their number, a clean work turns it green
  $('sbCheck').addEventListener('click', (e) => window.ULStatus(e.currentTarget, { busy: T('Проверяем…'), get done() { return lastProblems.list.length ? T('Есть замечания', 'Ескертулер бар') : T('Ошибок нет'); }, get fail() { return T('Найдено ошибок') + ': ' + lastProblems.errors; } }, () => runCheck(true).errors === 0));
  $('sbIssues').addEventListener('click', (e) => {
    const a = e.target.closest('[data-go]');
    if (!a) return;
    e.preventDefault();
    goTo(a.dataset.task, a.dataset.go);
  });
  $('sbWord').addEventListener('click', () => exportDoc('word'));
  $('sbPrint').addEventListener('click', () => exportDoc('print'));
  $('sbToCheck').addEventListener('click', toCheck);
}
// after an edit the red "errors found" on the button is no longer true: back to "Проверить работу"
function staleCheck() {
  const b = $('sbCheck');
  if ($('sbIssues').querySelector('.sb-sum-line')) {
    $('sbIssues').textContent = T('Работа изменена. Проверьте её ещё раз.', 'Жұмыс өзгерді. Оны қайта тексеріңіз.');
    document.querySelectorAll('.sb-err-field').forEach((el) => el.classList.remove('sb-err-field'));
  }
  if (!['done', 'fail'].includes(b.dataset.state)) return;
  clearTimeout(b._ulT);
  b.removeAttribute('data-state'); b.style.minWidth = '';
  const l = b.querySelector('.ui-lbl'); if (l && b.dataset.idle) l.textContent = b.dataset.idle;
}
function say(msg) { if (window.ULToast) window.ULToast(msg); }
function redrawSuggest(i) {
  const tb = $('sbRows').querySelector(`tbody[data-i="${i}"]`);
  if (!tb) return;
  tb.querySelectorAll('.sb-suggest').forEach((b) => b.remove());
  for (const v of ['A', 'B']) {
    const html = suggest(i, v);
    if (html) tb.querySelector(`[data-f=answer${v}]`).closest('.sb-f').insertAdjacentHTML('afterend', html);
  }
}
function loadExample() {
  const go = () => {
    // Flush unsaved edits, but don't rewrite an unchanged draft or change the current-work pointer.
    if ((saveTimer || $('sbSaved').classList.contains('err')) && !persistBeforeLeaving()) return;
    work = example(KK ? 'kk' : 'ru');
    previewId = work.id;
    fillMeta(); draw(); preview(); drawWorks();
    $('sbSaved').className = 'sb-saved';
    $('sbSaved').textContent = T('Это пример. Если его изменить, он сохранится как отдельная работа.',
      'Бұл мысал. Оған өзгеріс енгізсеңіз, ол бөлек жұмыс ретінде сақталады.');
    $('sbSubj').focus();
  };
  if (work.id !== previewId && (!empty(work) || readAll().some(w => w.id === work.id))) {
    window.ULSheet.open(T('Открыть пример?', 'Мысалды ашасыз ба?'), T('Ваша работа останется в списке «Мои работы». Открыть пример отдельно?', 'Жұмысыңыз «Менің жұмыстарым» тізімінде қалады. Мысалды бөлек ашасыз ба?'), [
      { icon: 'back', label: T('Отмена'), run: (s, d) => d.close() },
      { icon: 'student', label: T('Открыть пример', 'Мысалды ашу'), run: (s, d) => {
        // ULSheet restores its opener on 'close'. Move to the example after that restoration.
        d.addEventListener('close', go, { once: true });
        d.close();
      } },
    ]);
  } else go();
}

// A task text changed: its answer, descriptors and variant B may no longer fit. Nothing changes without the teacher.
function dependents(i, v) {
  const t = work.tasks[i];
  const ans = t['answer' + v].trim();
  const steps = [];
  if (ans) {
    const ex = findExample(t['text' + v], ans);
    if (!ex || !ex.matches) {
      const now = findExample(t['text' + v]);
      steps.push(() => new Promise((done) => {
        const rows = [];
        if (now) rows.push({ icon: 'check', label: T('Заменить ответ на') + ' «' + format(now.value, ans) + '»', note: now.text + ' = ' + format(now.value, ans), run: (s, d) => { t['answer' + v] = format(now.value, ans); delete t.review['answer' + v]; d.close(); } });
        rows.push({ icon: 'back', label: T('Оставить ответ') + ' «' + ans + '»', note: T('Если ответ подходит и к новому тексту'), run: (s, d) => { delete t.review['answer' + v]; d.close(); } });
        rows.push({ icon: 'edit', label: T('Проверю сам'), note: T('Ответ и дескрипторы будут отмечены жёлтым'), run: (s, d) => { t.review['answer' + v] = 1; t.review.d0 = 1; d.close(); } });
        window.ULSheet.open(T('Задание') + ' ' + (i + 1) + ': ' + T('текст изменился'), T(v === 'A' ? 'Ответ варианта А' : 'Ответ варианта Б') + ' «' + ans + '» ' + T('может не подходить к новому тексту.'), rows);
        const dlg = document.querySelector('dialog.ui-sheet');
        dlg.addEventListener('close', function once() { dlg.removeEventListener('close', once); done(); });
      }));
    }
  }
  if (v === 'A' && t.autoB && t.textB.trim()) {
    steps.push(() => new Promise((done) => {
      window.ULSheet.open(T('Обновить вариант Б?'), T('Вариант Б был создан из прежнего текста задания') + ' ' + (i + 1) + '.', [
        { icon: 'retry', label: T('Создать вариант Б заново'), note: T('По новому тексту варианта А'), run: (s, d) => { applyB(i, variantB(t, i + 1)); d.close(); } },
        { icon: 'back', label: T('Оставить вариант Б'), run: (s, d) => { t.autoB = false; d.close(); } },
      ]);
      const dlg = document.querySelector('dialog.ui-sheet');
      dlg.addEventListener('close', function once() { dlg.removeEventListener('close', once); done(); });
    }));
  }
  if (!steps.length) return;
  steps.reduce((p, s) => p.then(s), Promise.resolve()).then(() => { save(); draw(`[data-i="${i}"][data-f=answer${v}]`); preview(); runCheck(false); });
}

// ---------- variant B ----------
function applyB(i, b) {
  const t = work.tasks[i];
  t.textB = b.textB; t.answerB = b.answerB; t.autoB = true;
  delete t.review.textB; delete t.review.answerB;
  if (!b.changed || b.rough) t.review.textB = 1;
  if (!b.computed) t.review.answerB = 1;
}
function makeB() {
  const filled = work.tasks.filter((t) => t.textA.trim());
  if (!filled.length) { say(T('Сначала впишите задания варианта А.')); $('sbRows').querySelector('[data-f=textA]')?.focus(); return; }
  const run = (all) => {
    let made = 0, computed = 0, manual = 0;
    work.tasks.forEach((t, i) => {
      if (!t.textA.trim() || (!all && t.textB.trim())) return;
      const b = variantB(t, i + 1);
      applyB(i, b); made++;
      if (b.computed) computed++; else manual++;
    });
    save(true); draw(); preview(); runCheck(false);
    const msg = T('Вариант Б создан для заданий') + ': ' + made + '. ' + T('Ответ вычислен') + ': ' + computed + '.' + (manual ? ' ' + T('Проверьте и впишите сами в отмеченных полях') + ': ' + manual + '.' : '');
    $('sbBMsg').textContent = msg;
    const first = $('sbRows').querySelector('.sb-review textarea, .sb-review input');
    if (first) first.focus();
  };
  if (work.tasks.some((t) => t.textB.trim())) {
    window.ULSheet.open(T('Создать вариант Б'), T('У части заданий вариант Б уже есть.'), [
      { icon: 'plus', label: T('Только для пустых'), note: T('Готовые варианты Б не изменятся'), run: (s, d) => { d.close(); run(false); } },
      { icon: 'retry', label: T('Заново для всех заданий'), note: T('Текущий вариант Б будет заменён'), run: (s, d) => { d.close(); run(true); } },
      { icon: 'back', label: T('Отмена'), run: (s, d) => d.close() },
    ]);
  } else run(true);
}
async function ai(btn, busy, body) {
  const job = window.ULAi.start(btn, busy);
  const timer = setTimeout(() => job.abort(), 58000);
  try {
    let code = ''; try { code = window.ULPrivate.local.getItem('ai_code') || ''; } catch {}
    const r = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: job.signal, body: JSON.stringify({ ...body, lang: KK ? 'kk' : 'ru', code }) });
    let res; try { res = await r.json(); } catch { throw new Error(T('Сервер ИИ не ответил. Попробуйте позже.')); }
    if (res.status !== 'success' || !res.text) throw new Error(res.message || T('ИИ не ответил.'));
    return res.text;
  } catch (e) {
    if (job.cancelled) return null;
    throw new Error(e && e.name === 'AbortError' ? T('ИИ не ответил за минуту. Попробуйте ещё раз.') : (e.message || T('Нет связи с сервером.')));
  } finally { clearTimeout(timer); job.stop(); }
}
async function aiB(e) {
  const list = work.tasks.map((t, i) => t.textA.trim() ? (i + 1) + ') ' + t.textA.trim().replace(/\n/g, ' ') + ' || ' + T('ответ') + ': ' + t.answerA.trim() : '').filter(Boolean);
  if (!list.length) { say(T('Сначала впишите задания варианта А.')); return; }
  if (!work.subject.trim()) { $('sbSubj').focus(); say(T('Укажите предмет.')); return; }
  $('sbBMsg').textContent = '';
  try {
    const text = await ai(e.currentTarget, T('Готовим вариант Б…'), { task: 'sorvariant', subject: work.subject, grade: work.grade, topic: work.section || work.subject, source: list.join('\n') });
    if (text === null) return;
    const got = parseVariantLines(text, work.tasks.length);
    const n = Object.keys(got).length;
    if (!n) { $('sbBMsg').textContent = T('ИИ ответил в неожиданном формате. Попробуйте ещё раз или нажмите «Создать вариант Б».'); return; }
    for (const [i, b] of Object.entries(got)) {
      const t = work.tasks[i];
      t.textB = b.textB; t.answerB = b.answerB; t.autoB = false;
      t.review.answerB = 1;                       // answers from AI are checked by the teacher
    }
    save(true); draw(); preview(); runCheck(false);
    $('sbBMsg').textContent = T('ИИ составил вариант Б для заданий') + ': ' + n + '. ' + T('Ответы ИИ отмечены жёлтым: проверьте их.');
  } catch (err) { $('sbBMsg').textContent = err.message; }
}
async function aiWork(e) {
  if (!work.subject.trim() || !work.section.trim()) { (work.subject.trim() ? $('sbSection') : $('sbSubj')).focus(); say(T('Укажите предмет и раздел: по ним ИИ составит задания.')); return; }
  $('sbBMsg').textContent = '';
  const go = async (mode) => {
    try {
      const text = await ai(e.target.closest('button'), T('Готовим задания…'), { task: 'sorwork', subject: work.subject, grade: work.grade, topic: work.section, notes: work.kind + ', ' + (work.minutes || 20) + ' ' + T('мин') + ', ' + T('заданий') + ': ' + ($('sbAiN').value || 4) });
      if (text === null) return;
      const tasks = parseWorkLines(text);
      if (!tasks.length) { $('sbBMsg').textContent = T('ИИ ответил в неожиданном формате. Попробуйте ещё раз.'); return; }
      tasks.forEach((t) => { t.review = { answerA: 1 }; });
      work.tasks = mode === 'add' ? work.tasks.filter((t) => !blankTask(t)).concat(tasks) : tasks;
      save(true); draw(); preview(); runCheck(false);
      $('sbBMsg').textContent = T('ИИ составил заданий') + ': ' + tasks.length + '. ' + T('Это черновик: проверьте цели, ответы и баллы. Ответы ИИ отмечены жёлтым.');
    } catch (err) { $('sbBMsg').textContent = err.message; }
  };
  if (work.tasks.some((t) => !blankTask(t))) {
    window.ULSheet.open(T('Заполнить задания с ИИ'), T('В работе уже есть задания.'), [
      { icon: 'plus', label: T('Добавить к моим заданиям'), run: (s, d) => { d.close(); go('add'); } },
      { icon: 'retry', label: T('Заменить все задания'), note: T('Текущие задания будут заменены'), run: (s, d) => { d.close(); go('replace'); } },
      { icon: 'back', label: T('Отмена'), run: (s, d) => d.close() },
    ]);
  } else go('replace');
}

// ---------- check ----------
let lastProblems = { errors: 0, list: [] };
function runCheck(scroll) {
  const list = check(work, T);
  lastProblems = { errors: list.filter((p) => p.level === 'error').length, list };
  const box = $('sbIssues');
  box.innerHTML = list.length
    ? `<p class="sb-sum-line ${lastProblems.errors ? 'err' : 'warn'}">${esc(lastProblems.errors ? T('Найдено ошибок') + ': ' + lastProblems.errors : T('Ошибок нет. Есть замечания'))}${list.length - lastProblems.errors ? ' · ' + esc(T('замечаний')) + ': ' + (list.length - lastProblems.errors) : ''}</p><ul>` +
      list.map((p) => `<li class="${p.level}"><a href="#" data-go="${esc(p.field)}" data-task="${p.task}">${esc(p.level === 'error' ? T('Ошибка') : T('Замечание'))}: ${esc(p.text)}</a></li>`).join('') + '</ul>'
    : `<p class="sb-sum-line ok">${esc(T('Всё сходится: у каждого задания есть цель, критерий, оба варианта, ответы и дескрипторы; ответы совпадают с вычислениями; общий балл'))} ${total(work)}.</p>`;
  document.querySelectorAll('.sb-err-field').forEach((el) => el.classList.remove('sb-err-field'));
  list.forEach((p) => { if (p.task >= 0) { const el = fieldEl(p.task, p.field); if (el) el.closest('.sb-f')?.classList.add('sb-err-field'); } });
  if (scroll) box.scrollIntoView({ block: 'nearest' });
  return lastProblems;
}
function fieldEl(task, f) {
  const tb = $('sbRows').querySelector(`tbody[data-i="${task}"]`);
  if (!tb) return null;
  const m = f.match(/^([dp])(\d+)$/);
  if (m) return tb.querySelector(`[data-f="${m[1]}"][data-j="${m[2]}"]`);
  if (f === 'descriptors') return tb.querySelector('[data-do=adddesc]');
  return tb.querySelector(`[data-f="${f}"]`);
}
function goTo(task, f) {
  if (+task < 0) { const map = { subject: 'sbSubj', grade: 'sbGrade', section: 'sbSection', minutes: 'sbMin', tasks: 'sbAdd' }; $(map[f] || 'sbSubj').focus(); return; }
  const el = fieldEl(+task, f);
  if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); }
}

// ---------- versions and export ----------
function setupTabs() {
  window.ULTabs($('sbTabs'), (tab) => { view = tab.dataset.view; preview(); });
}
const notes = {
  A: () => T('Лист ученика, вариант А: только задания и баллы. Ответов, критериев и дескрипторов нет.'),
  B: () => T('Лист ученика, вариант Б: только задания и баллы. Ответов, критериев и дескрипторов нет.'),
  key: () => T('Только для учителя: схема выставления баллов и ответы обоих вариантов. Не раздавайте и не выводите на экран класса.'),
};
function html() { return view === 'key' ? teacherHtml(work, T) : studentHtml(work, view, T); }
function fileTitle() {
  const who = view === 'key' ? T('ответы_учителю') : T('ученик') + '_' + (view === 'B' ? 'Б' : 'А');
  return [T(work.kind), work.subject, work.grade, who].filter(Boolean).join('_');
}
function preview() {
  if (!$('sbPreview')) return;
  $('sbPreview').innerHTML = html();
  $('sbPreview').classList.toggle('is-key', view === 'key');
  $('sbViewNote').classList.toggle('sb-key-warning', view === 'key');
  $('sbViewNote').textContent = notes[view]();
  $('sbPreviewWrap').setAttribute('aria-label', view === 'key' ? T('Ответы учителю') : T('Лист ученика'));
}
function exportDoc(kind) {
  // the "Скачать PDF" row next to Word asks this button for the same content
  if (kind === 'word' && window.ULDocx?.toPdf) { kind = 'pdf'; window.ULDocx.toPdf = false; }
  if (kind !== 'print' && !sorExportReady(kind)) return;
  const problems = runCheck(false);
  const go = () => {
    if (kind !== 'print' && !sorExportReady(kind)) return; // confirmation can arrive later
    const h = html(), name = fileTitle();
    if (kind === 'print') return printHtml(h);
    const file = kind === 'pdf' ? window.ULPdf.download(name, h, '') : window.ULDocx.download(name, h, '');
    say(T('Начато скачивание') + ': ' + file);
  };
  if (problems.errors) {
    window.ULSheet.open(T('В работе есть ошибки'), T('Найдено ошибок') + ': ' + problems.errors + '. ' + T('Лист можно скачать и сейчас, но лучше сначала исправить.'), [
      { icon: 'edit', label: T('Показать ошибки'), run: (s, d) => { d.close(); $('sbIssues').scrollIntoView({ block: 'start' }); $('sbIssues').querySelector('a')?.focus(); } },
      { icon: kind === 'print' ? 'print' : 'down', label: kind === 'print' ? T('Всё равно распечатать') : kind === 'pdf' ? T('Всё равно скачать PDF') : T('Всё равно скачать Word'), run: (s, d) => { d.close(); go(); } },
    ]);
  } else go();
}
function printHtml(h) {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  const d = f.contentDocument;
  d.open();
  d.write('<!doctype html><meta charset="utf-8"><title>' + esc(fileTitle()) + '</title><style>body{font:12pt/1.4 Calibri,Arial,sans-serif;margin:16mm}h1{font-size:15pt;color:#000}h2{font-size:13pt;color:#000}table{border-collapse:collapse;width:100%}td,th{border:1px solid #666;padding:4px 6px;vertical-align:top;text-align:left}th{background:#eeeeee}thead{display:table-header-group}tr{break-inside:avoid}</style>' + h);
  d.close();
  setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 60000); }, 200);
}
function toCheck() {
  if (!persistBeforeLeaving()) return;
  // The default blank row is not an actual one-point assessment.
  if (empty(work)) {
    location.assign('/sor-analysis');
    return;
  }
  if (work.tasks.some((t) => t.descriptors.some((d) => !Number.isInteger(+d.points) || d.points < 1 || d.points > 20))) {
    runCheck(true);
    return;
  }
  const maxima = work.tasks.map(points);
  if (!work.tasks.length || maxima.some((m) => !m)) { say(T('У каждого задания должен быть балл больше нуля.')); runCheck(true); return; }
  if (total(work) > 200) {
    say(T('Для анализа допустимо до 200 баллов за работу.', 'Талдау үшін жұмысқа 200 балға дейін рұқсат етіледі.'));
    return;
  }
  if (maxima.length > 10) { say(T('В проверке по заданиям до 10 заданий. Объедините задания или проверяйте по общему баллу.')); return; }
  try {
    window.ULPrivate.session.setItem('ul_sorWork', JSON.stringify({ maxima, goals: work.tasks.map((t) => t.goal.slice(0, 80)), subject: work.subject, grade: work.grade, kind: work.kind, period: work.section }));
    location.assign('/sor-analysis#work');
  } catch { say(T('Разрешите хранение данных в браузере.')); }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
