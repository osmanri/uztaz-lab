// СОР/СОЧ constructor: the logic without the page. Exact arithmetic with fractions, finding a computable example
// in a task, a parallel variant B, the check of the whole work, and the versions for the student and the teacher.

// ---------- exact numbers: {n, d} with d > 0, reduced ----------
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
export function frac(n, d = 1) {
  if (!d || !Number.isSafeInteger(n) || !Number.isSafeInteger(d)) return null;
  if (d < 0) { n = -n; d = -d; }
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}
const add = (a, b) => frac(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a, b) => frac(a.n * b.d - b.n * a.d, a.d * b.d);
const mul = (a, b) => frac(a.n * b.n, a.d * b.d);
const div = (a, b) => (b.n === 0 ? null : frac(a.n * b.d, a.d * b.n));
const SAFE = 1e12;
const ok = (x) => x && Math.abs(x.n) < SAFE && x.d < SAFE;

// "3,5" -> 7/2; "12" -> 12/1
function decimal(s) {
  const [i, f = ''] = s.replace(',', '.').split('.');
  return frac(Number(i + f), 10 ** f.length);
}

// ---------- expressions: + - × · * ÷ : / ^ and brackets; "x" is a variable, never multiplication ----------
const OPS = { '+': 1, '-': 1, '−': 1, '×': 2, '·': 2, '*': 2, '÷': 2, ':': 2, '/': 3, '^': 4 };
function tokens(s) {
  const out = [];
  const re = /\s*(\d+(?:[.,]\d+)?|[-−+×·*÷:/^()])/y;
  let m, i = 0;
  s = s.trim();
  while (i < s.length) {
    re.lastIndex = i;
    m = re.exec(s);
    if (!m) return null;
    out.push(m[1]);
    i = re.lastIndex;
  }
  return out;
}
// Returns a fraction or null when the text is not a pure arithmetic example
export function evaluate(text) {
  const t = tokens(String(text));
  if (!t || !t.length) return null;
  let p = 0;
  function primary() {
    const x = t[p];
    if (x === '(') { p++; const v = expr(0); if (t[p] !== ')') throw 0; p++; return v; }
    if (x === '-' || x === '−') { p++; const v = expr(OPS['^']); return v && frac(-v.n, v.d); }
    if (x && /^\d/.test(x)) { p++; return decimal(x); }
    throw 0;
  }
  function expr(min) {
    let left = primary();
    while (p < t.length && OPS[t[p]] && OPS[t[p]] >= min && OPS[t[p]] > 0) {
      const op = t[p++], prec = OPS[op];
      const right = expr(op === '^' ? prec : prec + 1);
      if (!left || !right) throw 0;
      if (op === '+') left = add(left, right);
      else if (op === '-' || op === '−') left = sub(left, right);
      else if (op === '×' || op === '·' || op === '*') left = mul(left, right);
      else if (op === '÷' || op === ':' || op === '/') left = div(left, right);
      else if (op === '^') {
        if (right.d !== 1 || right.n < 0 || right.n > 12) throw 0;
        let r = frac(1); for (let k = 0; k < right.n; k++) r = mul(r, left); left = r;
      }
      if (!ok(left)) throw 0;
    }
    return left;
  }
  try {
    const v = expr(0);
    return p === t.length && ok(v) ? v : null;
  } catch { return null; }
}
// Task numbering is metadata. Never use the proposed answer to choose a subexpression.
export function candidates(text) {
  const source = String(text).replace(/^\s*(?:(?:задание|пример|есеп|тапсырма|№)\s*\d+\s*[:.)]|\d+[.)](?=\s))\s*/iu, '');
  const out = [];
  const spans = /(?:[-−]\s*)?[\d(][\d\s.,+\-−×·*÷:/^()]*[\d)]/g;
  for (const m of source.matchAll(spans)) {
    const s = m[0].trim();
    const before = source.slice(0, m.index).trimEnd();
    const after = source.slice(m.index + m[0].length).trimStart();
    // A fragment of an equation or an expression containing variables is not a whole task.
    if (/[=+×·*÷/^]$/.test(before) || /^[+\-−×·*÷:/^]/.test(after) || /^=\s*[\p{L}\d]/u.test(after)) continue;
    if (/^[-−]/.test(s) && /[\p{L}\d)]$/u.test(before) && !/(?:вычислите|найдите|есептеңіз|табыңыз)$/iu.test(before)) continue;
    const unsigned = s.replace(/^[-−]\s*/, '');
    if (!/[+\-−×·*÷:/^]/.test(unsigned) || /^\d+\s*\/\s*\d+$/.test(unsigned)) continue;
    const value = evaluate(s);
    if (value) out.push({ text: s, value });
  }
  return out;
}
export function findExample(text, answer) {
  const c = candidates(text);
  if (c.length !== 1) return null;
  const a = answer != null ? parseAnswer(answer) : null;
  return { ...c[0], index: 0, matches: !!a && same(c[0].value, a) };
}

// A short key such as "4" may also occur in the operands. Require a label for short keys.
function maskLabeledKey(text, answer) {
  const key = answer.trim();
  if (!key) return text;
  let out = '', from = 0;
  const markers = /(?:^|[^\p{L}])(?:ответ|жауап(?:ы)?)(?:\s*[:=–—-]\s*|\s+)/giu;
  for (const m of text.matchAll(markers)) {
    const tail = text.slice(m.index + m[0].length);
    if (tail.startsWith(key) && !/^[\p{L}\d]/u.test(tail.slice(key.length))) {
      const start = m.index + m[0].length;
      out += text.slice(from, start) + '________';
      from = start + key.length;
    }
  }
  return out + text.slice(from);
}
function answerInTask(text, answer, ex) {
  const key = answer.trim();
  if (maskLabeledKey(text, key) !== text) return true;
  return key.length >= 3 && text.includes(key) && !(ex && ex.text.includes(key));
}
// Reads a teacher's answer: "3/4", "0,75", "1 1/2", "-2", "12 см" (the unit is ignored)
export function parseAnswer(text) {
  let s = String(text || '').trim().replace(/\s*(см|мм|м|кг|г|л|руб|тг|тенге|°|%)\.?$/i, '').trim();
  const mixed = s.match(/^(-?\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) { const w = +mixed[1], n = +mixed[2], d = +mixed[3]; return frac((Math.abs(w) * d + n) * (w < 0 ? -1 : 1), d); }
  return evaluate(s);
}
export const same = (a, b) => !!a && !!b && a.n === b.n && a.d === b.d;
// Writes a value in the style of the sample answer: fraction, mixed number, decimal or whole number
export function format(v, sample = '') {
  if (!v) return '';
  if (v.d === 1) return String(v.n);
  const s = String(sample);
  if (/\d[.,]\d/.test(s) && !/\//.test(s)) {
    let d = v.d; while (d % 2 === 0) d /= 2; while (d % 5 === 0) d /= 5;
    if (d === 1) return String(+(v.n / v.d).toFixed(10)).replace('.', s.includes(',') ? ',' : '.');
  }
  if (/^\s*-?\d+\s+\d+\/\d+/.test(s) && Math.abs(v.n) > v.d) {
    const w = Math.trunc(v.n / v.d), r = Math.abs(v.n % v.d);
    return w + ' ' + r + '/' + v.d;
  }
  return v.n + '/' + v.d;
}

// ---------- variant B: same task, other numbers ----------
// A small repeatable generator, so the same work always gives the same variant B.
function rng(seed) {
  let x = (Math.imul(seed | 0, 2654435761) >>> 0) || 1;
  return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
}
// Every number of the text gets a new value; the same number always gets the same value, so a task that repeats
// "2/7" in words and in the example stays consistent. A fraction keeps its denominator and stays proper and
// irreducible if it was; 0 and 1 stay, because they usually carry the meaning of the task.
// mode 0: denominators stay, irreducible fractions stay irreducible; mode 1: every denominator also changes, the
// same way everywhere (2/9 + 5/9 keeps one common denominator); mode 2: denominators stay, any numerator.
function mapNumbers(text, rand, mode = 0) {
  const map = new Map(), dens = new Map();
  const den = (d) => {
    if (mode !== 1 || d < 2) return d;
    if (!dens.has(d)) {
      const used = new Set(dens.values());
      const opts = [];
      for (let k = Math.max(2, d - 3); k <= d + 4; k++) if (k !== d && !used.has(k)) opts.push(k);
      dens.set(d, opts.length ? opts[Math.floor(rand() * opts.length)] : d);
    }
    return dens.get(d);
  };
  return String(text).replace(/(\d+)\s*\/\s*(\d+)|\d+(?:[.,]\d+)?/g, (m, a, b) => {
    const key = m.replace(/\s+/g, '');
    if (map.has(key)) return map.get(key);
    let out = m;
    if (a !== undefined) {
      const n = +a, d = +b, proper = n < d, simple = gcd(n, d) === 1, d2 = den(d);
      const all = [];
      for (let k = 1; k < (proper ? d2 : d2 * 3) && k < 1000; k++) if (k !== n || d2 !== d) all.push(k);
      const coprime = all.filter((k) => gcd(k, d2) === 1);
      const opts = simple && coprime.length && mode !== 2 ? coprime : all;
      if (opts.length) {
        opts.sort((x, y) => Math.abs(x - n) - Math.abs(y - n));
        const k = opts[Math.floor(rand() * Math.min(opts.length, 4))];
        out = m.replace(/^(\d+)(\s*\/\s*)(\d+)$/, (_, x, sep) => k + sep + d2);
      }
    } else if (/[.,]/.test(m)) {
      const sep = m.includes(',') ? ',' : '.', places = m.split(/[.,]/)[1].length, step = (1 + Math.floor(rand() * 3)) / 10 ** places;
      out = (Number(m.replace(',', '.')) + step).toFixed(places).replace('.', sep);
    } else {
      const n = +m;
      if (n > 1) { const step = 1 + Math.floor(rand() * 3); out = String(rand() < 0.35 && n - step > 1 ? n - step : n + step); }
    }
    map.set(key, out);
    return out;
  });
}
export const shiftNumbers = (text, seed = 1) => mapNumbers(text, rng(seed), 0);
// The answer of B must be of the same kind as A: same sign, whole if A is whole, the same whole part for fractions.
function fits(a, b) {
  if (same(a, b) || Math.sign(a.n) !== Math.sign(b.n) || (a.d === 1) !== (b.d === 1)) return false;
  if (a.d !== 1 && Math.floor(a.n / a.d) !== Math.floor(b.n / b.d)) return false;
  return Math.abs(b.n / b.d) <= Math.abs(a.n / a.d) * 4 + 10;
}
// Do the denominators of an example share a factor (1/4 + 1/6: common denominator 12, not 24)? B keeps the same kind.
function sharedDen(text) {
  const d = [...String(text).matchAll(/\d+\s*\/\s*(\d+)/g)].map((m) => +m[1]);
  return d.some((x, i) => d.some((y, j) => j > i && x !== y && gcd(x, y) > 1));
}
// Variant B for one task. Answer B is computed only when answer A is the value of an example in task A.
// rough: no numbers of the same kind were found, so the teacher should look at the task.
export function variantB(task, seed = 1) {
  const exA = findExample(task.textA, task.answerA);
  let first = null;
  for (let s = 0; s < 90; s++) {
    const textB = mapNumbers(task.textA, rng(seed * 101 + s + 1), Math.floor(s / 30));
    if (textB === task.textA) continue;
    if (!exA || !exA.matches) return { textB, answerB: '', computed: false, changed: true };
    const exB = candidates(textB)[exA.index];
    if (!exB) continue;
    const res = { textB, answerB: format(exB.value, task.answerA), computed: true, changed: true };
    if (fits(exA.value, exB.value) && sharedDen(exA.text) === sharedDen(exB.text)) return res;
    if (!first) first = { ...res, rough: true };
  }
  return first || { textB: task.textA, answerB: '', computed: false, changed: false };
}

// ---------- the work ----------
export const LEVELS = ['Знание', 'Понимание', 'Применение', 'Анализ', 'Синтез', 'Оценка', 'Навыки высокого порядка'];
let seq = 0;
export const uid = () => Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 5);
export function newTask() {
  return { id: uid(), goal: '', level: 'Применение', criterion: '', textA: '', textB: '', answerA: '', answerB: '', descriptors: [{ text: '', points: 1 }], review: {} };
}
export function newWork() {
  return { id: uid(), kind: 'СОР', subject: '', grade: '', section: '', minutes: 20, tasks: [newTask()], updated: Date.now() };
}
// Keep the library label out of section titles, student sheets and grade analysis.
export function copyAssessment({kind, subject, grade, section, minutes, tasks}, library) {
  const numbers = new Set(library.map(w => w.copyNumber));
  let copyNumber = 1;
  while (numbers.has(copyNumber)) copyNumber++;
  return { ...newWork(), kind, subject, grade, section, minutes, copyNumber,
    tasks: JSON.parse(JSON.stringify(tasks)).map(t => ({ ...t, id: uid() })) };
}
export const points = (t) => t.descriptors.reduce((s, d) => s + (Number(d.points) > 0 ? Number(d.points) : 0), 0);
export const total = (w) => w.tasks.reduce((s, t) => s + points(t), 0);

// A full example: mathematics, grade 5, fractions. Every answer can be checked by the computer.
export function example(lang = "ru") {
  const w = newWork();
  Object.assign(w, { kind: 'СОР', subject: 'Математика', grade: '5', section: 'Обыкновенные дроби', minutes: 20 });
  w.tasks = [
    { goal: '5.1.2.13 Складывать и вычитать дроби с одинаковыми знаменателями', level: 'Знание', criterion: 'Складывает дроби с одинаковыми знаменателями',
      textA: 'Вычислите: 2/9 + 5/9', answerA: '7/9', descriptors: [{ text: 'складывает числители, знаменатель оставляет', points: 1 }] },
    { goal: '5.1.2.14 Складывать дроби с разными знаменателями', level: 'Применение', criterion: 'Приводит дроби к общему знаменателю и складывает',
      textA: 'Вычислите: 1/4 + 1/6', answerA: '5/12', descriptors: [{ text: 'находит общий знаменатель', points: 1 }, { text: 'складывает и записывает ответ', points: 1 }] },
    { goal: '5.1.2.14 Вычитать дроби с разными знаменателями', level: 'Применение', criterion: 'Вычитает дроби с разными знаменателями',
      textA: 'Вычислите: 5/6 - 1/4', answerA: '7/12', descriptors: [{ text: 'приводит к общему знаменателю', points: 1 }, { text: 'вычитает и записывает ответ', points: 1 }] },
    { goal: '5.1.2.16 Решать задачи на сложение дробей', level: 'Навыки высокого порядка', criterion: 'Решает текстовую задачу на сложение дробей',
      textA: 'Утром Айдар прочитал 2/7 книги, а вечером ещё 3/14 книги. Какую часть книги он прочитал за день? (2/7 + 3/14)', answerA: '1/2',
      descriptors: [{ text: 'составляет выражение', points: 1 }, { text: 'приводит к общему знаменателю', points: 1 }, { text: 'получает и сокращает ответ', points: 1 }] },
  ].map((t) => ({ ...newTask(), ...t }));
  if (lang === 'kk') {
    w.section = 'Жай бөлшектер';
    const content = [
      ['5.1.2.13 Бөлімдері бірдей бөлшектерді қосу және азайту', 'Бөлімдері бірдей бөлшектерді қосады',
        'Есептеңіз: 2/9 + 5/9', ['алымдарын қосып, бөлімін өзгеріссіз қалдырады']],
      ['5.1.2.14 Бөлімдері әртүрлі бөлшектерді қосу', 'Бөлшектерді ортақ бөлімге келтіріп қосады',
        'Есептеңіз: 1/4 + 1/6', ['ортақ бөлімді табады', 'бөлшектерді қосып, жауабын жазады']],
      ['5.1.2.14 Бөлімдері әртүрлі бөлшектерді азайту', 'Бөлімдері әртүрлі бөлшектерді азайтады',
        'Есептеңіз: 5/6 - 1/4', ['ортақ бөлімге келтіреді', 'азайтып, жауабын жазады']],
      ['5.1.2.16 Бөлшектерді қосуға берілген есептерді шығару', 'Бөлшектерді қосуға берілген мәтінді есепті шығарады',
        'Айдар таңертең кітаптың 2/7 бөлігін, кешке тағы 3/14 бөлігін оқыды. Ол бір күнде кітаптың қандай бөлігін оқыды? (2/7 + 3/14)',
        ['өрнек құрастырады', 'ортақ бөлімге келтіреді', 'жауабын тауып, бөлшекті қысқартады']]
    ];
    w.tasks.forEach((task, i) => {
      const [goal, criterion, textA, descriptions] = content[i];
      Object.assign(task, {goal, criterion, textA});
      task.descriptors.forEach((d, j) => { d.text = descriptions[j]; });
    });
  }
  return w;
}

// ---------- the check: every task, its answers and its points ----------
// Returns [{level:'error'|'warn', task:index|-1, field, text}]
export function check(w, T = (ru) => ru) {
  const out = [];
  const put = (level, task, field, text) => out.push({ level, task, field, text });
  if (!w.subject.trim()) put('error', -1, 'subject', T('Укажите предмет.'));
  if (!w.grade.trim()) put('error', -1, 'grade', T('Укажите класс.'));
  if (!w.section.trim()) put('warn', -1, 'section', w.kind === 'СОЧ' ? T('Укажите четверть.') : T('Укажите раздел.'));
  if (w.minutes && (!Number.isInteger(w.minutes) || w.minutes < 5 || w.minutes > 240 || w.minutes % 5)) {
    put('error', -1, 'minutes', T('Укажите от 5 до 240 минут с шагом 5.', '5 пен 240 аралығында 5-ке еселі минут санын енгізіңіз.'));
  }
  if (!w.tasks.length) put('error', -1, 'tasks', T('Добавьте хотя бы одно задание.'));
  w.tasks.forEach((t, i) => {
    const n = T('Задание') + ' ' + (i + 1) + ': ';
    if (!t.goal.trim()) put('error', i, 'goal', n + T('нет цели обучения.'));
    if (!t.criterion.trim()) put('error', i, 'criterion', n + T('нет критерия оценивания.'));
    if (!t.textA.trim()) put('error', i, 'textA', n + T('нет текста задания для варианта А.'));
    if (!t.answerA.trim()) put('error', i, 'answerA', n + T('нет ответа для варианта А.'));
    if (!t.textB.trim()) put('error', i, 'textB', n + T('нет варианта Б. Нажмите «Создать вариант Б» или впишите задание.'));
    else if (!t.answerB.trim()) put('error', i, 'answerB', n + T('нет ответа для варианта Б.'));
    if (t.textB.trim() && t.textB.trim() === t.textA.trim()) put('warn', i, 'textB', n + T('вариант Б совпадает с вариантом А.'));
    if (!t.descriptors.length) put('error', i, 'descriptors', n + T('нет дескрипторов.'));
    t.descriptors.forEach((d, j) => {
      if (!String(d.text).trim()) put('error', i, 'd' + j, n + T('у дескриптора') + ' ' + (j + 1) + ' ' + T('нет текста.'));
      if (Number(d.points) > 20) put('error', i, 'p' + j, n + T('За один дескриптор можно поставить до 20 баллов.', 'Бір дескрипторға 20 балға дейін қоюға болады.'));
      else if (!(Number(d.points) > 0) || !Number.isInteger(Number(d.points))) put('error', i, 'p' + j, n + T('у дескриптора') + ' ' + (j + 1) + ' ' + T('балл должен быть целым числом больше нуля.'));
    });
    for (const v of ['A', 'B']) {
      const text = t['text' + v], ans = t['answer' + v];
      if (!text.trim() || !ans.trim()) continue;
      const ex = findExample(text, ans), val = parseAnswer(ans);
      if (!ex || !val) put('warn', i, 'answer' + v, n + T('Проверьте ответ вручную', 'Жауапты қолмен тексеріңіз') + ' (' + (v === 'A' ? 'А' : 'Б') + ').');
      if (ex && val && !ex.matches) put('error', i, 'answer' + v, n + T('ответ') + ' ' + (v === 'A' ? 'А' : 'Б') + ' «' + ans + '» ' + T('не совпадает с вычислением') + ' ' + ex.text + ' = ' + format(ex.value, ans) + '.');
      // the answer written inside the task itself would reach the student
      if (answerInTask(text, ans, ex)) put('error', i, 'text' + v, n + T('уберите ответ из условия задания.', 'тапсырма мәтінінен жауапты алып тастаңыз.'));
    }
    if (t.review && Object.keys(t.review).length) put('warn', i, Object.keys(t.review)[0], n + T('задание изменено, проверьте отмеченные поля.'));
  });
  if (w.tasks.length && !total(w)) put('error', -1, 'tasks', T('Общий балл равен нулю.'));
  return out;
}

// ---------- the versions: what the student gets and what stays with the teacher ----------
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const nl = (s) => esc(s).replace(/\n/g, '<br>');
export function heading(w, T = (ru) => ru) {
  const what = w.kind === 'СОЧ'
    ? T('Суммативное оценивание за четверть') + (w.section ? ' · ' + w.section : '')
    : T('Суммативное оценивание за раздел') + (w.section ? ' «' + w.section + '»' : '');
  return { what, line: [w.subject, w.grade ? w.grade + ' ' + T('класс') : ''].filter(Boolean).join(', ') };
}
// The student's sheet: tasks and points only. No answers, descriptors or criteria.
export function studentHtml(w, v, T = (ru) => ru) {
  const h = heading(w, T), V = v === 'B' ? 'Б' : 'А';
  return `<h1>${esc(h.what)}</h1><p><b>${esc(h.line)}</b> · ${T('Вариант')} ${V}${w.minutes ? ' · ' + T('Время') + ': ' + esc(w.minutes) + ' ' + T('мин') : ''}</p>
<p>${T('Фамилия, имя')}: ______________________________ ${T('Дата')}: ____________</p>
<table><colgroup><col data-w="8"><col data-w="78"><col data-w="14"></colgroup><thead><tr><th>№</th><th>${T('Задание')}</th><th>${T('Балл')}</th></tr></thead><tbody>
${w.tasks.map((t, i) => `<tr><td>${i + 1}</td><td>${nl(maskLabeledKey(t['text' + v], t['answer' + v]))}<br><br>${T('Ответ')}: ________________________________</td><td>${points(t)}</td></tr>`).join('\n')}
</tbody></table><p><b>${T('Всего баллов')}: ${total(w)}</b></p>`;
}
// The teacher's copy: the scheme of points with goals, levels, criteria and descriptors, and the keys of both variants.
export function teacherHtml(w, T = (ru) => ru) {
  const h = heading(w, T);
  const rows = [];
  w.tasks.forEach((t, i) => {
    t.descriptors.forEach((d, j) => {
      rows.push(`<tr><td>${j ? '' : i + 1}</td><td>${j ? '' : nl(t.goal)}</td><td>${j ? '' : esc(T(t.level))}</td><td>${j ? '' : nl(t.criterion)}</td><td>${nl(d.text)}</td><td>${esc(d.points)}</td></tr>`);
    });
  });
  return `<h1>${T('Ответы учителю')}: ${esc(h.what)}</h1><p><b>${esc(h.line)}</b>${w.minutes ? ' · ' + T('Время') + ': ' + esc(w.minutes) + ' ' + T('мин') : ''}</p>
<h2>${T('Схема выставления баллов')}</h2>
<table><colgroup><col data-w="5"><col data-w="22"><col data-w="12"><col data-w="22"><col data-w="31"><col data-w="8"></colgroup><thead><tr><th>№</th><th>${T('Цель обучения')}</th><th>${T('Уровень мыслительных навыков')}</th><th>${T('Критерий оценивания')}</th><th>${T('Дескриптор')}</th><th>${T('Балл')}</th></tr></thead><tbody>
${rows.join('\n')}
<tr><td></td><td colspan="4"><b>${T('Всего баллов')}</b></td><td><b>${total(w)}</b></td></tr></tbody></table>
<h2>${T('Ключ ответов')}</h2>
<table><colgroup><col data-w="8"><col data-w="46"><col data-w="46"></colgroup><thead><tr><th>№</th><th>${T('Вариант А')}</th><th>${T('Вариант Б')}</th></tr></thead><tbody>
${w.tasks.map((t, i) => `<tr><td>${i + 1}</td><td>${nl(t.answerA)}</td><td>${nl(t.answerB)}</td></tr>`).join('\n')}
</tbody></table>`;
}
// Parses the AI answer for variant B: lines "@@N | task | answer"
export function parseVariantLines(text, count) {
  const out = {};
  String(text).split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\s*@@\s*(\d+)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*$/);
    if (m && +m[1] >= 1 && +m[1] <= count) out[+m[1] - 1] = { textB: m[2].replace(/\\n/g, '\n'), answerB: m[3] };
  });
  return out;
}
// Parses the AI draft of a whole work: "@@task | goal | level | criterion | task A | answer A | descriptor = 1; descriptor = 2"
export function parseWorkLines(text) {
  const tasks = [];
  String(text).split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\s*@@task\s*\|(.+)$/i);
    if (!m) return;
    const p = m[1].split('|').map((s) => s.trim());
    if (p.length < 6 || !p[3] || !p[4]) return;
    const descriptors = (p[5] || '').split(';').map((d) => {
      const x = d.match(/^(.*?)\s*=\s*(\d+)\s*$/);
      return x ? { text: x[1].trim(), points: +x[2] } : null;
    }).filter((d) => d && d.text && d.points > 0 && d.points <= 10);
    tasks.push({ ...newTask(), goal: p[0], level: LEVELS.includes(p[1]) ? p[1] : 'Применение', criterion: p[2], textA: p[3].replace(/\\n/g, '\n'), answerA: p[4], descriptors: descriptors.length ? descriptors : [{ text: '', points: 1 }] });
  });
  return tasks.slice(0, 15);
}

// Exchange files are a projection, never a serialized local work or its history.
export const templateLimit = 1024 * 1024;
export function readTemplate(source) {
  const invalid = () => { throw new Error('Invalid Ustaz template'); };
  const fields = (obj, keys) => {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj) ||
        Object.keys(obj).length !== keys.length || !keys.every(k => Object.hasOwn(obj, k))) invalid();
  };
  const text = (s, max) => typeof s === 'string' && s.length <= max && s.trim() &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/u.test(s);
  if (typeof source !== 'string' || new Blob([source]).size > templateLimit) invalid();
  const data = JSON.parse(source);
  fields(data, ['format','kind','subject','section','tasks']);
  if (data.format !== 'ustaz-assessment-v1' || !['СОР','СОЧ'].includes(data.kind) ||
      !text(data.subject,80) || !text(data.section,120) || /[\r\n]/.test(data.subject + data.section) ||
      !Array.isArray(data.tasks) || !data.tasks.length || data.tasks.length > 100) invalid();
  for (const task of data.tasks) {
    fields(task,['text','points']);
    if (!text(task.text,1500) || !Array.isArray(task.points) || !task.points.length ||
        task.points.length > 50 || task.points.some(n => !Number.isInteger(n) || n < 1 || n > 20)) invalid();
  }
  return data;
}

export function assessmentTemplate(work) {
  const {kind,subject,section} = work;
  const tasks = work.tasks.map(t => ({
    text: maskLabeledKey(t.textA,t.answerA),
    points: t.descriptors.map(d => Number(d.points)),
  }));
  return readTemplate(JSON.stringify({format:'ustaz-assessment-v1',kind,subject,section,tasks}));
}

export function workFromTemplate(data) {
  const {kind,subject,section,tasks} = readTemplate(JSON.stringify(data));
  return {...newWork(),kind,subject,section,tasks:tasks.map(t => ({
    ...newTask(), textA:t.text, descriptors:t.points.map(points => ({text:'',points})),
  }))};
}
