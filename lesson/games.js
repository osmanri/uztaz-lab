import { $, value, esc, t, btn, context, read, write, go, generate, notify, print } from './common.js';
import { mix, questions, shuffle } from './model.js';
import { extract } from './files.js';

export function games() {
  $('game').innerHTML = `<article><h2>${t('Игра по материалу', 'Материал бойынша ойын')}</h2>
    <label>${t('Документ · до 10 МБ', 'Құжат · 10 МБ дейін')}<input type="file" id="file" accept=".pdf,.txt,.docx,.md,.csv"></label>
    <p>${t('TXT, DOCX или текстовый PDF. Берём первые 6000 символов, до 30 страниц PDF. Проверьте текст и удалите личные данные перед отправкой ИИ.', 'TXT, DOCX немесе мәтінді PDF. Алғашқы 6000 таңба, PDF үшін 30 бетке дейін. ЖИ-ге жіберер алдында жеке деректерді өшіріңіз.')}</p>
    <textarea id="source" maxlength="6000" rows="4" placeholder="${t('Или вставьте текст', 'Немесе мәтінді қойыңыз')}"></textarea>
    <div class="actions">${btn('useText', t('Взять строки с |', '| бар жолдарды алу'))}${btn('docAI', t('ИИ · составить вопросы', 'ЖИ · сұрақтар жасау'), 'primary')}</div><p role="alert"></p>
    <div class="row"><h3>${t('Вопросы', 'Сұрақтар')}</h3>${btn('example', t('Пример', 'Үлгі'), 'small')}</div>
    <p>${t('По одному на строку, до 30. Сначала верный ответ. В игре варианты перемешаются.', 'Әр жолға бір сұрақ, барлығы 30-ға дейін. Дұрыс жауап бірінші. Ойында жауаптар араласады.')}</p>
    <textarea id="questions" rows="6" placeholder="${t('Вопрос | Верный ответ | Другой ответ | Ещё один', 'Сұрақ | Дұрыс жауап | Басқа нұсқа | Тағы бір нұсқа')}"></textarea>
    <div class="actions">${btn('quizMode', t('Викторина', 'Викторина'), 'primary')}
    ${btn('flashMode', t('Карточки', 'Карточкалар'))}${btn('sprintMode', t('Спринт · 60 с', 'Спринт · 60 с'))}
    ${btn('pairMode', t('Найди пару', 'Жұбын тап'))}</div>
    <div class="actions">${btn('paperTest', t('Бумажный тест', 'Қағаз тест'))}
    ${btn('sendQuiz', t('В конструктор ссылок', 'Сілтеме құрастырушыға'))}</div><p id="gameMsg" role="alert"></p></article>`;
  const warn = (msg) => {
    $('gameMsg').textContent = msg;
    notify(msg);
    $('questions').focus();
    $('gameMsg').scrollIntoView({ block: 'center' });
  };
  const fromQuiz = read('quizToGame', null, 'sessionStorage');
  if (fromQuiz) {
    $('questions').value = fromQuiz;
    sessionStorage.removeItem('ul_quizToGame');
  }
  $('example').onclick = () =>
    ($('questions').value =
      '1/2 + 1/4 = ? | 3/4 | 2/6 | 1/4 | 1\n1/3 + 1/6 = ? | 1/2 | 2/9 | 2/6 | 1/3\n1/2 + 1/3 = ? | 5/6 | 2/5 | 1/2 | 3/5');
  $('file').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    $('source').value = '';
    $('useText').disabled = $('docAI').disabled = true;
    $('file').disabled = true;
    try {
      const text = (await extract(file)).trim();
      if (!text) throw Error();
      $('source').value = text.slice(0, 6000);
    } catch {
      notify(
        t(
          'Не удалось прочесть текст. Проверьте формат, размер и наличие текстового слоя.',
          'Мәтін оқылмады. Файл пішімі, көлемі мен мәтіндік қабатын тексеріңіз.',
        ),
      );
    } finally {
      $('useText').disabled = $('docAI').disabled = $('file').disabled = false;
    }
  };
  $('useText').onclick = () => {
    const text = value('source')
      .split(/\r?\n/)
      .filter((line) => line.includes('|'))
      .join('\n');
    if (!questions(text))
      return notify(
        t(
          'В документе нужны строки вида «вопрос | ответ | другой вариант».',
          '«Сұрақ | жауап | басқа нұсқа» түріндегі жолдар қажет.',
        ),
      );
    $('questions').value = text;
  };
  $('docAI').onclick = () => {
    if (value('source').length < 10) return notify(t('Добавьте текст документа.', 'Құжат мәтінін қосыңыз.'));
    generate('docAI', { task: 'docgame', source: value('source'), ...context() }, (text) => {
      $('questions').value = text;
      if (!questions(text)) notify(t('Проверьте формат вопросов.', 'Сұрақтар пішімін тексеріңіз.'));
    });
  };
  for (const mode of ['quizMode', 'flashMode', 'sprintMode', 'pairMode', 'paperTest', 'sendQuiz'])
    $(mode).onclick = () => {
      $('gameMsg').textContent = '';
      const list = questions(value('questions'));
      if (!list)
        return warn(
          t(
            'Сначала добавьте вопросы: нажмите «Пример», вставьте свои или соберите их из документа. В каждой строке нужен вопрос и от 2 до 4 разных вариантов через |.',
            'Алдымен сұрақтар қосыңыз: «Үлгі» батырмасын басыңыз, өз сұрақтарыңызды қойыңыз немесе құжаттан жасаңыз. Әр жолда сұрақ және | арқылы 2–4 әртүрлі нұсқа болуы керек.',
          ),
        );
      const qs = list.map(mix);
      if (mode === 'sendQuiz') {
        if (qs.some((q) => q.q.length > 200 || q.o.some((o) => o.length > 120)))
          return warn(
            t(
              'Для ссылки вопрос должен быть до 200 знаков, ответ до 120 знаков. Сократите длинные строки.',
              'Сілтеме үшін сұрақ 200 таңбаға дейін, жауап 120 таңбаға дейін болуы керек. Ұзын жолдарды қысқартыңыз.',
            ),
          );
        if (write('gameToQuiz', { title: value('topic'), qs }, 'sessionStorage'))
          location.assign('/constructor');
      } else if (mode === 'paperTest') {
        if (qs.length > 10)
          return warn(
            t('Выберите до 10 вопросов для одного бланка.', 'Бір параққа 10 сұраққа дейін таңдаңыз.'),
          );
        if (
          $('batch').childElementCount &&
          !confirm(
            t(
              'Новый тест очистит текущие результаты проверки. Продолжить?',
              'Жаңа тест ағымдағы тексеру нәтижелерін тазалайды. Жалғастыру керек пе?',
            ),
          )
        )
          return;
        $('key').value = qs.map((q) => 'ABCD'[q.c]).join('');
        $('key').dispatchEvent(new Event('newtest'));
        go('scan');
        print(
          '<h2>' +
            esc(value('topic')) +
            '</h2>' +
            qs
              .map(
                ({ q, o }, i) =>
                  `<div style="break-inside:avoid"><b>${i + 1}. ${esc(q)}</b><p>${o.map((a, k) => 'ABCD'[k] + ') ' + esc(a)).join(' · ')}</p></div>`,
              )
              .join('') +
            $('blank').innerHTML,
        );
      } else if (mode === 'pairMode') pairs(qs);
      else play(shuffle(qs), mode);
    };
}
function open() {
  const dialog = $('show');
  dialog.onkeydown = null;
  dialog.showModal();
  return dialog;
}
function pairs(qs) {
  const dialog = open();
  const items = qs.slice(0, 8);
  const correct = items.map((q) => q.o[q.c]);
  const deck = shuffle(
    items.flatMap((q, i) => [
      { i, text: q.q, question: true },
      { i, text: correct[i], question: false },
    ]),
  );
  $('stage').innerHTML =
    `<div class="row"><b>${t('Найди пару · до 8 вопросов', 'Жұбын тап · 8 сұраққа дейін')}</b>${btn('end', '×')}</div>
    <div class="pairs">${deck.map((c, i) => btn('pair' + i, esc(c.text), c.question ? 'q' : '')).join('')}</div><h3 id="count"></h3>`;
  $('end').onclick = () => dialog.close();
  let active = null,
    done = 0;
  deck.forEach((item, i) => {
    const b = $('pair' + i);
    b.onclick = () => {
      if (!active) {
        active = { item, b };
        b.classList.add('active');
        return;
      }
      const { item: prev, b: other } = active;
      active = null;
      other.classList.remove('active');
      if (prev.question !== item.question && correct[item.i] === correct[prev.i]) {
        b.disabled = other.disabled = true;
        done++;
        $('count').textContent = done + ' / ' + items.length + (done === items.length ? ' ✓' : '');
      } else if (b !== other) $('count').textContent = t('Попробуйте ещё раз', 'Тағы көріңіз');
    };
  });
}
function play(qs, mode) {
  const dialog = open();
  let n = 0,
    score = 0,
    timer;
  const errors = [];
  const end = Date.now() + 60000;
  const flash = mode === 'flashMode';
  function shell(html) {
    $('stage').innerHTML =
      `<div class="row"><b>${score} ✓ · ${n} / ${qs.length}</b><b id="seconds"></b>${btn('end', '×')}</div>${html}`;
    $('end').onclick = () => dialog.close();
    if (mode === 'sprintMode') $('seconds').textContent = Math.max(0, Math.ceil((end - Date.now()) / 1000)) + ' ' + t('с', 'с');
  }
  function finish() {
    clearInterval(timer);
    shell(
      `<h2>${t('Верных ответов', 'Дұрыс жауаптар')} · ${score} / ${qs.length}</h2>` +
        errors.map((q) => `<p>${esc(q.q)} → ${esc(q.o[q.c])}</p>`).join('') +
        (errors.length ? btn('repeat', t('Повторить ошибки', 'Қателерді қайталау')) : ''),
    );
    if (errors.length)
      $('repeat').onclick = () => {
        dialog.close();
        play(errors.map(mix), 'quizMode');
      };
  }
  function next() {
    if (n === qs.length) return finish();
    const item = qs[n];
    shell(`<h2>${esc(item.q)}</h2><div id="answers" class="actions"></div><p id="feedback"></p>`);
    const area = $('answers');
    function answer(right) {
      if (right) score++;
      else errors.push(item);
      n++;
      area.innerHTML = btn('continue', t('Дальше →', 'Келесі →'));
      $('feedback').textContent = (right ? '✓ ' : '✗ ') + item.o[item.c];
      $('continue').onclick = next;
    }
    if (flash) {
      area.innerHTML = btn('flip', t('Ответ', 'Жауап'));
      $('flip').onclick = () => {
        $('feedback').textContent = item.o[item.c];
        area.innerHTML = btn('yes', '✓') + btn('no', '✗');
        $('yes').onclick = () => answer(true);
        $('no').onclick = () => answer(false);
      };
    } else
      item.o.forEach((o, i) => {
        const b = document.createElement('button');
        b.textContent = o;
        b.onclick = () => answer(i === item.c);
        area.append(b);
      });
  }
  next();
  if (mode === 'sprintMode')
    timer = setInterval(() => {
      if (!dialog.open) return clearInterval(timer);
      if (Date.now() >= end) return finish();
      $('seconds').textContent = Math.ceil((end - Date.now()) / 1000) + ' ' + t('с', 'с');
    }, 200);
  dialog.onclose = () => clearInterval(timer);
}
