await globalThis.window?.ULPrivate?.ready;
import { clipboard, evaluate, settingsError, summarize } from './score-model.js?v=6';

const $ = id => document.getElementById(id);
const dc = v => String(v).replace('.', ',');
export const tr = (ru, kk) => document.documentElement.lang === 'kk' ? kk : ru;
if (document.documentElement.lang === "kk") {
  document.querySelectorAll("[data-kk]").forEach(node => node.textContent = node.dataset.kk);
}
const errors = {
  maximum: tr('Максимумы должны быть целыми от 1. Сумма не выше 200.', 'Ең жоғары балдар 1-ден басталатын бүтін сан болуы керек. Қосындысы 200-ден аспауы тиіс.'),
  scale: tr('Укажите три возрастающих целых порога от 1 до 100%.', '1–100% аралығында өсу ретімен үш бүтін шек енгізіңіз.'),
  missing: tr('Введите результат или укажите Н для отсутствующего.', 'Нәтижені енгізіңіз немесе келмеген оқушыға Ж қойыңыз.'),
  mark: tr('Нужна целая оценка от 2 до 5.', '2 мен 5 арасындағы бүтін баға қажет.'),
  format: tr('Проверьте балл. Примеры ввода — 12, 12,5 или 12/20.', 'Балды тексеріңіз. Мысалы, 12, 12,5 немесе 12/20.'),
  range: tr('Балл выше максимума.', 'Бал ең жоғары мәннен асып кетті.'),
  denominator: tr('Число после / должно совпадать с максимумом.', '/ белгісінен кейінгі сан ең жоғары балмен сәйкес болуы керек.'),
  absence: tr('Укажите отсутствие в первой ячейке вместо баллов.', 'Келмеген оқушыға балдардың орнына бірінші ұяшыққа Ж қойыңыз.'),
  group: tr('Заполните класс и предмет.', 'Сынып пен пәнді толтырыңыз.'),
  columns: tr('Проверьте количество столбцов. Вставка отменена.', 'Баған санын тексеріңіз. Деректер қойылмады.'),
  empty: tr('Добавьте хотя бы одну выполненную работу.', 'Кемінде бір орындалған жұмысты енгізіңіз.')
};

export function grid(prefix, onChange) {
  const school = prefix === 'sc';
  const el = suffix => $(prefix + suffix);
  const root = el('Sheet');
  const mode = el('Mode');
  if (!school) {
    const taskOption = document.createElement('option');
    taskOption.value = 'tasks';
    taskOption.textContent = tr('По заданиям', 'Тапсырмалар бойынша');
    mode.append(taskOption);
  }
  if (document.documentElement.lang === 'kk') el('Lang').value = 'kk';
  const nameLabel = tr('Ученик', 'Оқушы');
  const gradeLabel = tr('Оценка', 'Баға');
  const pointsLabel = tr('Балл', 'Бал');
  const rowLabel = tr('Строка', 'Жол');
  const absence = tr('Н', 'Ж');
  const limit = school ? 3000 : 200;
  const taskMax = [5, 5, 10, 5, 5, 5, 5, 5, 5, 5];
  const goals = Array(taskMax.length).fill('');
  let count = 3;
  let previousMode = mode.value;
  const drafts = {};
  let backup, state, fields, message, invalid;
  const isTasks = () => mode.value === 'tasks';
  const isMarks = () => mode.value === 'marks';
  const offset = school ? 3 : 1;
  const size = () => isTasks() ? count : 1;
  const data = () => Array.from(body.rows, row => Array.from(row.querySelectorAll('input'), i => i.value));
  const button = (id, text) => '<button type="button" class="sg-btn" data-do="' + id + '">' + text + '</button>';

  root.innerHTML = `
    <div class="sg-top"><h3 id="${prefix}GridTitle">${tr('Результаты учеников', 'Оқушылардың нәтижелері')}</h3>
      ${button('demo',tr('Заполнить пример', 'Үлгімен толтыру'))}</div>
    <p class="sg-hint"></p>
    <div class="sg-config"></div><div class="sg-goals"></div>
    <div class="sg-viewport">
      <div class="sg-scroll" role="region" aria-labelledby="${prefix}GridTitle">
        <table><thead></thead><tbody></tbody></table>
      </div>
    </div>
    <p class="sg-scroll-note" id="${prefix}GridScroll" hidden><span aria-hidden="true">↔</span>
      ${tr('Прокрутите таблицу вбок, чтобы увидеть другие столбцы.', 'Басқа бағандарды көру үшін кестені көлденең сырғытыңыз.')}</p>
    <div class="sg-actions">
      ${button('add',tr('+ Строка', '+ Жол'))}
      ${button('more',tr('+ 10 строк', '+ 10 жол'))}
      ${button('undo',tr('Отменить', 'Болдырмау'))}
      ${button('clear',tr('Очистить', 'Тазалау'))}
    </div>
    <div class="sg-notice" role="alert"></div>
    <div class="sg-live" aria-live="polite"></div>`;
  const find = sel => root.querySelector(sel);
  const body = find('tbody');
  const scroll = find('.sg-scroll');
  const viewport = find('.sg-viewport');
  const scrollNote = find('.sg-scroll-note');
  const table = find('table');
  const config = find('.sg-config');
  const undo = find('[data-do=undo]');
  const notice = find('.sg-notice');
  const live = find('.sg-live');

  function showScrollEdges() {
    const max = Math.max(0, scroll.scrollWidth - scroll.clientWidth);
    const across = max > 1;
    viewport.toggleAttribute('data-before', across && scroll.scrollLeft > 1);
    viewport.toggleAttribute('data-after', across && scroll.scrollLeft < max - 1);
    if (scrollNote.hidden === across) {
      scrollNote.hidden = !across;
      if (across) scroll.setAttribute('aria-describedby', scrollNote.id);
      else scroll.removeAttribute('aria-describedby');
    }
    const scrollable = across || scroll.scrollHeight > scroll.clientHeight + 1;
    if (scrollable && scroll.tabIndex !== 0) scroll.tabIndex = 0;
    else if (!scrollable && scroll.hasAttribute('tabindex')) scroll.removeAttribute('tabindex');
  }
  scroll.addEventListener('scroll', showScrollEdges, { passive: true });
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(showScrollEdges);
    observer.observe(scroll);
    observer.observe(table);
  } else window.addEventListener('resize', showScrollEdges, { passive: true });

  // Native Tab enters the real field; keep it clear of the sticky row number and header.
  function revealInPane(target) {
    const pane = scroll.getBoundingClientRect();
    const field = target.getBoundingClientRect();
    const detail = target.nextElementSibling?.matches('.sg-cell-error') ? target.nextElementSibling.getBoundingClientRect() : null;
    const corner = table.tHead.rows[0].cells[0].getBoundingClientRect();
    const left = pane.left + corner.width + 4, right = pane.left + scroll.clientWidth - 4;
    const top = pane.top + corner.height + 4, bottom = pane.top + scroll.clientHeight - 4;
    const dx = field.left < left ? field.left-left : field.right > right ? field.right-right : 0;
    const below = Math.max(field.bottom, detail?.bottom ?? field.bottom);
    const dy = field.top < top ? field.top-top : below > bottom ? below-bottom : 0;
    if (dx || dy) scroll.scrollBy({ left: dx, top: dy, behavior: 'instant' });
  }
  body.addEventListener('focusin', event => {
    if (event.target.matches('input, button')) revealInPane(event.target);
  });

  function configure() {
    el('MaxL').hidden = mode.value !== 'points';
    el('Scale').hidden = isMarks();
    const hint = school
      ? tr('Вставьте из Excel класс, предмет, имя (необязательно) и результат.', 'Excel-ден сыныпты, пәнді, аты-жөнін (міндетті емес) және нәтижені қойыңыз.')
      : isTasks()
        ? tr('Вставьте из Excel по столбцу на задание. Имя можно добавить слева.', 'Әр тапсырмаға Excel-ден бір баған қойыңыз. Сол жаққа аты-жөнін қосуға болады.')
        : tr('Вставьте столбец из Excel или вводите вручную. Имя необязательно. Enter переносит на следующую строку.', 'Excel бағанын қойыңыз немесе қолмен енгізіңіз. Аты-жөні міндетті емес. Enter келесі жолға өткізеді.');
    const status = isMarks() ? tr('Н — отсутствует.', 'Ж — келмеді.') : tr('Н — отсутствует. 0 учитывается. Пустая ячейка — балл не введён.', 'Ж — келмеді. 0 есепке алынады. Бос ұяшық — балл енгізілмеген.');
    find('.sg-hint').textContent = hint + ' ' + status;
    fields = school ? [tr('Класс','Сынып'), tr('Предмет','Пән'), nameLabel] : [nameLabel];
    for (let i = 1; i <= size(); i++) fields.push(isTasks() ? '№' + i : isMarks() ? gradeLabel : pointsLabel);
    const headers = ['№', ...fields, ...(isTasks() ? [tr('Сумма','Жиыны')] : []),
      ...(isMarks() ? [] : ['%', gradeLabel]), ''];
    find('thead').innerHTML = '<tr>' + headers.map(h => '<th scope="col">' + h + '</th>').join('') + '</tr>';
    config.innerHTML = isTasks() ? `
      <label>${tr('Заданий','Тапсырмалар')} <select>${taskMax.map((_, i) => '<option>' + (i+1) + '</option>').join('')}</select></label>
      <span>${tr('Максимум','Ең жоғары бал')}</span>
      ${taskMax.slice(0,count).map((_, i) => '<label>№' + (i+1) + ' <input type="number" min="1" max="200"></label>').join('')}
      <b></b>` : '';
    const goalPanel = find('.sg-goals');
    goalPanel.replaceChildren();
    if (isTasks()) {
      goals.slice(0,count).forEach((v,i)=>{
        const field = document.createElement('input');
        field.value = v;
        field.maxLength = 80;
        field.placeholder = tr('Цель задания №','Тапсырма мақсаты №') + (i+1);
        field.setAttribute('aria-label',field.placeholder);
        field.addEventListener('input',()=>goals[i]=field.value);
        goalPanel.append(field);
      });
      config.querySelector('select').value = count;
      config.querySelectorAll('input').forEach((input, i) => input.value = taskMax[i]);
    }
  }

  function addRow(values = []) {
    const row = body.insertRow();
    const number = body.rows.length;
    const rowHead = document.createElement('th');
    rowHead.scope = 'row';
    rowHead.className = 'sg-row-index';
    rowHead.textContent = number;
    row.append(rowHead);
    fields.forEach((label, index) => {
      const input = document.createElement('input');
      input.autocomplete = 'off';
      input.setAttribute('aria-label', label + ' · ' + number);
      input.value = values[index] || '';
      if (index >= offset) {
        input.className = 'sg-score';
        input.inputMode = 'decimal';
      }
      row.insertCell().append(input);
    });
    if (isTasks()) row.insertCell().className = 'sg-sum';
    if (!isMarks()) row.insertCell().className = 'sg-percent';
    const result = row.insertCell();
    result.className = 'sg-result';
    if (isMarks()) result.hidden = true;
    const del = row.insertCell();
    del.className = 'sg-controls';
    del.innerHTML = button('absence',absence) + button('remove','×');
    const label = tr('Отметить отсутствие', 'Келмегенін белгілеу');
    del.firstElementChild.title = label;
    del.firstElementChild.setAttribute('aria-label', label + ' · ' + number);
    del.lastElementChild.setAttribute('aria-label', tr('Удалить строку ','Жолды жою ') + number);
  }

  function replace(rows) {
    body.replaceChildren();
    rows.forEach(addRow);
    if (!rows.length) addRow();
    check();
  }

  const cache = new WeakMap();
  function check(changedRow) {
    const scale = [3,4,5].map(k => el('T' + k).valueAsNumber);
    const maxima = isMarks() ? [] : isTasks() ? taskMax.slice(0,count).map(Number) : [el('Max').valueAsNumber];
    const optionsError = !isMarks() && settingsError(maxima, scale);
    if (isTasks()) config.querySelector('b').textContent = 'Σ ' + maxima.reduce((a,b) => a+b,0);
    message = errors[optionsError] || '';
    invalid = null;
    const rows = [];
    let mistakes = 0;
    for (const row of body.rows) {
      // Editing one score in a large school sheet only changes that row.
      if (changedRow instanceof HTMLTableRowElement && row !== changedRow && cache.has(row)) {
        const saved = cache.get(row);
        if (saved?.error) {
          mistakes++;
          if (!message) { invalid = saved.input; message = saved.error; }
        } else if (saved) rows.push(saved);
        continue;
      }
      cache.set(row, null);
      const inputs = Array.from(row.querySelectorAll('input'));
      const cells = inputs.map(i => i.value.trim());
      const output = row.querySelector('.sg-result');
      const absent = row.querySelector('[data-do=absence]');
      absent.setAttribute('aria-pressed','false');
      const wasInvalid = row.querySelector('[aria-invalid]');
      wasInvalid?.removeAttribute('aria-invalid');
      wasInvalid?.removeAttribute('aria-describedby');
      row.querySelector('.sg-cell-error')?.remove();
      if (isTasks()) row.querySelector('.sg-sum').textContent = '';
      if (!isMarks()) row.querySelector('.sg-percent').textContent = '';
      output.textContent = '';
      output.className = 'sg-result';
      if (optionsError || !cells.some(Boolean)) continue;
      const item = evaluate(cells.slice(offset), maxima, scale, isMarks());
      if (school && (!cells[0].replace(/[\s«»"']/g,'') || !cells[1])) {
        item.error = 'group';
        item.index = cells[1] ? 0 : 1;
      }
      if (item.error) {
        mistakes++;
        const input = inputs[item.error === 'group' ? item.index : offset + item.index];
        const detail = document.createElement('small');
        detail.className = 'sg-cell-error';
        detail.id = prefix + 'GridError-' + (row.sectionRowIndex + 1);
        detail.textContent = errors[item.error];
        input.after(detail);
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', detail.id);
        const error = rowLabel + ' ' + (row.sectionRowIndex + 1) + ' · ' + detail.textContent;
        cache.set(row, { error, input });
        if (!message) { invalid = input; message = error; }
        output.textContent = '!';
        continue;
      }
      item.number = row.sectionRowIndex + 1;
      if (school) [item.cls, item.subj, item.name] = cells;
      cache.set(row, item);
      rows.push(item);
      if (item.absent) absent.setAttribute('aria-pressed','true');
      else if (!isMarks()) {
        output.classList.add('sg-grade-' + item.mark);
        const p = Math.floor(item.percent * 100) / 100;
        if (isTasks()) row.querySelector('.sg-sum').textContent = dc(item.total);
        row.querySelector('.sg-percent').textContent = dc(p) + '%';
        output.innerHTML = '<b>' + item.mark + '</b>';
      }
    }
    const totals = message ? null : summarize(rows, maxima, isTasks());
    state = totals && { ...totals, rows, t: scale, mode: isMarks() ? 'marks' : 'points', maxima };
    notice.textContent = message;
    live.innerHTML = state ? [
      [tr('Писали','Жазды'), state.n], [tr('Отсутствовали','Келмеді'), state.absent],
      [tr('Успеваемость','Үлгерім'), dc(state.usp)+'%'], [tr('Качество знаний','Білім сапасы'), dc(state.kach)+'%']
    ].map(([k,v]) => '<div><b>' + v + '</b>' + k + '</div>').join('') :
      mistakes ? tr('Строк с ошибками — ', 'Қате жолдар саны — ') + mistakes :
      rows.length ? errors.empty : tr('Итоги появятся после ввода данных.', 'Нәтижелер деректер енгізілгеннен кейін шығады.');
    undo.hidden = !backup;
    find('[data-do=demo]').hidden = !!rows.length || !!mistakes || !!optionsError;
    find('[data-do=add]').disabled = find('[data-do=more]').disabled = body.rows.length >= limit;
    showScrollEdges();
    const active = document.activeElement;
    if (body.contains(active) && active.matches('[aria-invalid]')) revealInPane(active);
    onChange();
  }

  function paste(event) {
    const cell = event.target.closest('td');
    if (!cell || !event.clipboardData) return;
    const text = event.clipboardData.getData('text/plain');
    const col = cell.cellIndex - 1;
    if (!/[\n\r\t;|]/.test(text) && (school || isTasks() ||
        (col === 0 && !/\d/.test(text)) || (col === 1 && !/\s/.test(text.trim())))) return;
    event.preventDefault();
    const start = cell.parentElement.sectionRowIndex;
    let block;
    try { block = clipboard(text, school, size(), col); }
    catch { notice.textContent = errors.columns; return; }
    if (start + block.length > limit) {
      notice.textContent = tr('Слишком много строк. Максимум ', 'Жол саны шектен асты. Ең көбі ') + limit;
      return;
    }
    const before = data();
    let changed = 0, cleared = 0;
    // Sparse clipboard columns are intentionally skipped by forEach.
    block.forEach((line,i) => line.forEach((value,k) => {
      const old = before[start+i]?.[k]?.trim();
      if (!old || old === value) return;
      if (value) changed++;
      else cleared++;
    }));
    if (changed || cleared) {
      const question = tr(
        `Вставить строки ${start+1}–${start+block.length}?\nЗаполненных ячеек будет заменено: ${changed}. Очищено: ${cleared}.\nНоль считается результатом. Пустая ячейка удалит прежнее значение.`,
        `${start+1}–${start+block.length} жолдарына қою керек пе?\nТолтырылған ұяшықтардың ${changed} мәні ауысады, ${cleared} мәні өшеді.\nНөл нәтиже болып саналады. Бос ұяшық бұрынғы мәнді өшіреді.`
      );
      if (!confirm(question)) return;
    }
    backup = before;
    undo.textContent = tr('Отменить вставку','Қоюды болдырмау');
    block.forEach((line, i) => {
      if (start + i >= body.rows.length) addRow();
      const inputs = body.rows[start+i].querySelectorAll('input');
      line.forEach((v, k) => { inputs[k].value = v; });
    });
    check();
  }

  body.addEventListener('paste', paste);
  body.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || !event.target.matches('input')) return;
    event.preventDefault();
    const td = event.target.parentElement;
    const next = td.parentElement.sectionRowIndex + 1;
    if (next === body.rows.length && next < limit) addRow();
    body.rows[next]?.cells[td.cellIndex].firstElementChild.focus();
  });
  root.addEventListener('click', event => {
    const action = event.target.dataset.do;
    if (!action) return;
    if (action === 'undo' && backup) {
      const old = backup;
      backup = null;
      replace(old);
      return;
    }
    const before = data();
    if ((action === 'demo' || action === 'clear') && before.some(row => row.some(v => v.trim()))) {
      const question = action === 'demo'
        ? tr('Заменить введённые строки примером?', 'Енгізілген жолдарды үлгімен ауыстыру керек пе?')
        : tr('Очистить все введённые строки?', 'Енгізілген барлық жолдарды тазалау керек пе?');
      if (!confirm(question)) return;
    }
    backup = before;
    undo.textContent = tr('Отменить','Болдырмау');
    if (action === 'absence') {
      const row = event.target.closest('tr');
      const scores = row.querySelectorAll('.sg-score');
      const marked = event.target.getAttribute('aria-pressed') === 'true';
      scores.forEach((field,i) => field.value = !marked && i === 0 ? absence : '');
      check();
    } else if (action === 'demo') {
      const max = el('Max').valueAsNumber;
      const sample = [0.75, 0.5, 0.4, 1, 0.2].map((ratio,i) => {
        const fields = school ? [i < 3 ? '7А' : '7Б','Математика',''] : [''];
        return fields.concat(isTasks() ? taskMax.slice(0,count).map(m => Math.round(m*ratio))
          : isMarks() ? [4,3,3,5,2][i] : Math.round(max*ratio)).map(String);
      });
      replace(sample);
    } else if (action === 'clear') replace(Array.from({length:5}, () => []));
    else if (action === 'remove') replace(backup.filter((_,i) => i !== event.target.closest('tr').sectionRowIndex));
    else {
      const first = body.rows.length;
      const end = Math.min(limit, first + (action === 'add' ? 1 : 10));
      while (body.rows.length < end) addRow();
      body.rows[first]?.querySelector('input').focus();
      check();
    }
  });
  mode.addEventListener('change', () => {
    find('.sg-import')?.remove();
    drafts[previousMode] = data();
    previousMode = mode.value;
    backup = null;
    configure();
    replace(drafts[mode.value] || Array.from({length:5}, () => []));
  });
  config.addEventListener('change', event => {
    if (!event.target.matches('select')) return;
    const rows = data();
    const next = +event.target.value;
    if (next < count && rows.some(r => r.slice(next+1).some(Boolean)) &&
        !confirm(tr('Удалить заполненные столбцы заданий?', 'Толтырылған тапсырма бағандарын жою керек пе?'))) {
      event.target.value = count;
      return;
    }
    count = next;
    backup = null;
    configure();
    replace(rows);
  });
  root.closest('.qz-main').addEventListener('input', event => {
    if (event.target.matches('select')) return;
    if (config.contains(event.target)) config.querySelectorAll('input').forEach((v,i) => taskMax[i] = v.value);
    if (body.contains(event.target)) backup = null;
    if (event.target === el('Subj') || event.target === el('Period') ||
        event.target === el('Grade') || event.target === el('Hard')) {
      onChange();
      return;
    }
    check(event.target.closest('tr'));
  });
  el('Kind').addEventListener('change', check);
  if (school) el('Lang').addEventListener('change', () => el('Text').replaceChildren());
  let imported, fromBuilder = false;
  if (!school && location.hash==='#scan') {
    try {
      const scan=JSON.parse(window.ULPrivate.session.getItem('ul_toAnalysis'));
      const n=scan?.rows?.[0]?.length;
      if (n>=1 && n<=10 && Array.isArray(scan.rows) && scan.rows.length<=limit &&
          scan.rows.every(row=>Array.isArray(row) && row.length===n && row.every(x=>x===0||x===1))) {
        imported=scan.rows.map(r=>['', ...r.map(String)]);
        if(n>1){
          count=n;
          taskMax.fill(1);
          mode.value=previousMode='tasks';
        } else el('Max').value='1';
        el('Subj').value=scan.subject||'';
        el('Grade').value=scan.grade||'';
        el('Period').value=(scan.topic||'').slice(0,80);
        window.ULPrivate.session.removeItem('ul_toAnalysis');
      }
    } catch {}
  }
  // /sor-analysis#work: the work made in the СОР/СОЧ constructor brings its tasks, points and goals
  if (!school && location.hash==='#work') {
    try {
      const w=JSON.parse(window.ULPrivate.session.getItem('ul_sorWork'));
      if (w && Array.isArray(w.maxima) && w.maxima.length>=1 && w.maxima.length<=taskMax.length &&
          w.maxima.every(n=>Number.isInteger(n) && n>0 && n<=200) && w.maxima.reduce((sum, n) => sum + n, 0) <= 200) {
        fromBuilder = true;
        count=w.maxima.length;
        w.maxima.forEach((m,i)=>{taskMax[i]=m;});
        (w.goals||[]).forEach((g,i)=>{ if(i<goals.length) goals[i]=String(g||'').slice(0,80); });
        mode.value=previousMode='tasks';
        el('Subj').value=String(w.subject||'').slice(0,80);
        el('Grade').value=String(w.grade||'').slice(0,20);
        el('Period').value=String(w.period||'').slice(0,80);
        if (w.kind==='СОР' || w.kind==='СОЧ') el('Kind').value=w.kind;
        window.ULPrivate.session.removeItem('ul_sorWork');
        const intro = document.createElement('p');
        intro.className = 'sg-import';
        intro.setAttribute('role','status');
        intro.textContent = tr('Максимумы по заданиям уже заполнены. Введите баллы учеников ниже.', 'Әр тапсырманың ең жоғары балы енгізілді. Төменге оқушылардың балдарын енгізіңіз.');
        root.prepend(intro);
      }
    } catch {}
  }
  const meta = ['Subj','Grade','Kind','Period','Max','T3','T4','T5','Hard'].filter(k => el(k));
  // The explicit snapshot handles form state, including translated select labels.
  // Disable automatic form restoration so it cannot overwrite this state on reload.
  mode.autocomplete = 'off';
  for (const k of meta) el(k).autocomplete = 'off';
  const saved = window.UL_I18N?.draft?.('grid-' + prefix, () => ({
    mode: mode.value, count, taskMax, goals, drafts, rows: data(),
    meta: meta.map(k => [k, el(k).tagName === 'SELECT' ? el(k).selectedIndex : el(k).value])
  }));
  if (!fromBuilder && !imported && saved && Array.isArray(saved.rows) && saved.rows.length <= limit) {
    for (const [k, v] of saved.meta) {
      if (!meta.includes(k)) continue;
      if (el(k).tagName === 'SELECT') el(k).selectedIndex = v;
      else el(k).value = v;
    }
    mode.value = previousMode = saved.mode;
    count = saved.count;
    saved.taskMax.forEach((v,i) => taskMax[i] = v);
    saved.goals.forEach((v,i) => goals[i] = v);
    Object.assign(drafts, saved.drafts);
    imported = saved.rows;
  }
  configure();
  replace(imported || Array.from({length:5}, () => []));
  return () => {
    if (!state) {
      notice.textContent = message || errors.empty;
      if (invalid) {
        invalid.focus({ preventScroll: true });
        scroll.scrollIntoView({ block:'center', inline:'nearest', behavior:'instant' });
        revealInPane(invalid);
      } else {
        if (message === errors.scale) el('Scale').open = true;
        notice.scrollIntoView({ block:'center', behavior:'instant' });
      }
    }
    if (state) state.goals = isTasks() ? goals.slice(0,count) : [];
    return state;
  };
}
