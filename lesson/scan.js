import { $, value, t, btn, notify, print, write, context } from './common.js';
import { form, gray, locate, detect, grade } from './omr.js';

export function scanner() {
  $('scan').innerHTML = `<article><h2>${t('Проверка бланков', 'Бланкілерді тексеру')}</h2>
    <p>${t('Распечатайте бланк. Ученик полностью закрашивает один круг в строке тёмной ручкой. Снимите бланк вертикально, стрелкой вверх. Все четыре квадрата должны попасть в кадр. Фото остаётся на устройстве.', 'Бланкіні басып шығарыңыз. Оқушы әр жолдағы бір шеңберді қара қаламмен толық бояйды. Бланкіні тік, көрсеткісін жоғары қаратып түсіріңіз. Төрт шаршы кадрда болуы тиіс. Фото құрылғыда қалады.')}</p>
    <details><summary>${t('Посмотреть бланк', 'Бланкіні көру')}</summary><div id="blank">${form()}</div></details>
    <div class="actions">${btn('printBlank', t('Печать бланка', 'Бланкіні басып шығару'))}</div>
    <label>${t('Ключ · от 1 до 10 ответов A–D', 'Кілт · 1–10 жауап A–D')}<input id="key" maxlength="20" placeholder="ABCDAB"></label>
    <label>${t('Сфотографировать или загрузить бланк', 'Фото түсіру немесе бланк жүктеу')}<input id="photo" type="file" accept="image/*"></label>
    <div id="photoPanel" hidden>
      <p id="guide" role="status"></p><canvas id="canvas"></canvas>
      <div class="actions">${btn('correct', t('Указать метки вручную', 'Белгілерді қолмен таңдау'))}${btn('forget', t('Убрать фото', 'Фотоны өшіру'))}</div>
    </div>
    <div id="marks"></div>
    <div id="review" hidden><p>${t('Сверьте с бланком. «?» требует проверки, «-» означает пропуск.', 'Бланкімен салыстырыңыз. «?» тексеруді қажет етеді, «-» жауап жоқ.')}</p>
    <div class="actions"><b id="score"></b>${btn('confirmScan', t('Подтвердить результат', 'Нәтижені растау'), 'primary')}</div></div>
    <div id="batch"></div></article>`;
  const cv = $('canvas'),
    ctx = cv.getContext('2d');
  let bitmap,
    pixels,
    pts = [],
    rows = [],
    answers = [],
    key = '';
  $('printBlank').onclick = () => print($('blank').innerHTML);
  function controls() {
    $('marks').innerHTML = answers
      .map(
        (answer, i) =>
          `<label>№${i + 1}<select aria-label="№${i + 1}">${[...'?ABCD-'].map((a) => `<option ${a === answer ? 'selected' : ''}>${a}</option>`).join('')}</select></label>`,
      )
      .join('');
    $('marks')
      .querySelectorAll('select')
      .forEach(
        (el, i) =>
          (el.onchange = () => {
            answers[i] = el.value;
            score();
          }),
      );
    $('review').hidden = !answers.length;
    score();
  }
  function score() {
    const result = grade(key, answers);
    $('confirmScan').disabled = !result;
    $('score').textContent = result
      ? result.reduce((a, b) => a + b, 0) + ' / ' + key.length
      : t('Проверьте ответы', 'Жауаптарды тексеріңіз');
    $('marks')
      .querySelectorAll('select')
      .forEach(
        (el, i) =>
          (el.className = answers[i] === '?' ? 'unknown' : answers[i] === key[i] ? 'right' : 'wrong'),
      );
  }
  function draw() {
    ctx.drawImage(bitmap, 0, 0, cv.width, cv.height);
    ctx.strokeStyle = '#009c65';
    ctx.lineWidth = 4;
    pts.forEach(({ x, y }) => ctx.strokeRect(x - 10, y - 10, 20, 20));
    answers = [];
    if (pts.length === 4) {
      try {
        answers = detect(pixels, pts, key.length);
      } catch {
        pts = [];
      }
    }
    const order = t(
      ['верхний левый', 'верхний правый', 'нижний левый', 'нижний правый'],
      ['жоғарғы сол', 'жоғарғы оң', 'төменгі сол', 'төменгі оң'],
    );
    $('guide').textContent =
      pts.length === 4
        ? t('Сверьте четыре метки и ответы.', 'Төрт белгі мен жауаптарды тексеріңіз.')
        : t('Нажмите на центр квадрата — ', 'Шаршының ортасын басыңыз — ') + order[pts.length];
    controls();
  }
  function forget() {
    bitmap?.close();
    bitmap = null;
    pixels = null;
    pts = [];
    answers = [];
    cv.width = 1;
    $('photoPanel').hidden = true;
    $('photo').value = '';
    controls();
  }
  $('forget').onclick = forget;
  $('correct').onclick = () => {
    pts = [];
    draw();
  };
  cv.onclick = (e) => {
    if (pts.length >= 4) return;
    const rect = cv.getBoundingClientRect();
    pts.push({
      x: ((e.clientX - rect.left) * cv.width) / rect.width,
      y: ((e.clientY - rect.top) * cv.height) / rect.height,
    });
    draw();
  };
  $('photo').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    forget();
    if (!key) return notify(t('Сначала введите ключ A–D.', 'Алдымен A–D кілтін енгізіңіз.'));
    $('photo').disabled = true;
    try {
      bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
      cv.width = bitmap.width * scale;
      cv.height = bitmap.height * scale;
      ctx.drawImage(bitmap, 0, 0, cv.width, cv.height);
      pixels = gray(ctx.getImageData(0, 0, cv.width, cv.height));
      pts = locate(pixels);
      $('photoPanel').hidden = false;
      draw();
    } catch {
      forget();
      notify(
        t('Не удалось открыть фото. Используйте JPEG или PNG.', 'Фото ашылмады. JPEG не PNG қолданыңыз.'),
      );
    } finally {
      $('photo').disabled = false;
    }
  };
  function batch() {
    const el = $('batch');
    if (!rows.length) {
      el.replaceChildren();
      return;
    }
    const totals = [...key].map((_, i) => rows.filter((r) => !r[i]).length);
    el.innerHTML = `<h3>${t('Ошибки по заданиям', 'Тапсырма бойынша қателер')}</h3>
      <p>${totals.map((n, i) => '№' + (i + 1) + ' — ' + n + '/' + rows.length).join(' · ')}</p>
      ${rows.map((r, i) => `<div>№${i + 1} · ${r.join(' ')} · <b>${r.reduce((a, b) => a + b, 0)}/${key.length}</b></div>`).join('')}
      <div class="actions">${btn('analyze', t('В таблицу СОР и СОЧ', 'БЖБ және ТЖБ кестесіне'), 'primary')}${btn('undoScan', t('Отменить последний', 'Соңғысын болдырмау'))}</div>`;
    $('undoScan').onclick = () => {
      rows.pop();
      batch();
    };
    $('analyze').onclick = () => {
      if (write('toAnalysis', { ...context(), rows }, 'sessionStorage'))
        location.assign('/sor-analysis#scan');
    };
  }
  $('confirmScan').onclick = () => {
    const result = grade(key, answers);
    if (!result || rows.length >= 200)
      return notify(t('Проверьте ответы. Лимит 200 работ.', 'Жауаптарды тексеріңіз. Шегі 200 жұмыс.'));
    rows.push(result);
    forget();
    batch();
  };
  $('key').addEventListener('newtest', () => {
    rows = [];
    $('key').oninput();
  });
  $('key').oninput = () => {
    if (
      rows.length &&
      !confirm(
        t(
          'Смена ключа очистит проверенные работы. Продолжить?',
          'Кілтті өзгерту нәтижелерді тазалайды. Жалғастыру керек пе?',
        ),
      )
    ) {
      $('key').value = key;
      return;
    }
    rows = [];
    batch();
    forget();
    const input = value('key')
      .toUpperCase()
      .replace(/\s/g, '')
      .replace(/[АВСД]/g, (x) => ({ А: 'A', В: 'B', С: 'C', Д: 'D' })[x]);
    key = /^[A-D]{1,10}$/.test(input) ? input : '';
    $('key').setAttribute('aria-invalid', String(!key && !!input));
  };
  // Only the confirmed scores cross the language switch. Photos stay in memory.
  const saved = window.UL_I18N?.draft?.('scan', () => ({ key: $('key').value, rows }));
  if (saved) {
    $('key').value = saved.key;
    $('key').oninput();
    if (key && Array.isArray(saved.rows) && saved.rows.length <= 200 &&
        saved.rows.every(row => Array.isArray(row) && row.length === key.length && row.every(n => n === 0 || n === 1))) {
      rows = saved.rows;
      batch();
    }
  }
}
