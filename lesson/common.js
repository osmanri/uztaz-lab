import {projectStudent} from '../assets/js/student-screen.js?v=3';
export const $ = (id) => document.getElementById(id);
export const value = (id) => $(id).value.trim();
export const { esc, render, wordDownload, copyText } = window.ULLib;
export const attr = (v) => esc(v).replaceAll('"', '&quot;');
export function read(key, fallback, store = 'localStorage') {
  try {
    return JSON.parse((store === 'sessionStorage' ? window.ULPrivate.session : window.ULPrivate.local).getItem('ul_' + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function write(key, data, store = 'localStorage') {
  try {
    const target=store==='sessionStorage'?window.ULPrivate.session:window.ULPrivate.local;
    const old=target.getItem('ul_'+key);
    if(old!==null)JSON.parse(old); // Never overwrite a malformed previous record as if it were empty.
    target.setItem('ul_'+key,JSON.stringify(data));
    return true;
  } catch {
    notify(
      t(
        'Не удалось сохранить в браузере. Скачайте копию.',
        'Браузерге сақтау мүмкін болмады. Көшірмесін жүктеңіз.',
      ),
    );
    return false;
  }
}
export const lang = (() => {
  const preferred = new URLSearchParams(location.search).get('lang');
  if (['ru', 'kk'].includes(preferred)) {
    try {
      window.ULPrivate.local.setItem('ul_lang', preferred);
    } catch {}
    return preferred;
  }
  try {
    return window.ULPrivate.local.getItem('ul_lang') === 'kk' ? 'kk' : 'ru';
  } catch {
    return 'ru';
  }
})();
export const t = (ru, kk) => (lang === 'kk' ? kk : ru);
const KK_DAYS = ['жексенбі', 'дүйсенбі', 'сейсенбі', 'сәрсенбі', 'бейсенбі', 'жұма', 'сенбі'];
const KK_MONTHS = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];
// Some browsers have no Kazakh date data, so Kazakh names come from our own tables.
// A stored lesson date (2026-12-14) as teachers read it: 14 декабря 2026 / 14 желтоқсан 2026
export function day(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return iso || '';
  const d = new Date(+m[1], m[2] - 1, +m[3]);
  if (lang === 'kk') return `${d.getDate()} ${KK_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/ г\.$/, '');
}
export function formatDate(date, shortMonth = false) {
  if (lang !== 'kk') {
    return date.toLocaleDateString('ru-KZ', { weekday: 'long', day: 'numeric', month: shortMonth ? 'short' : 'long' });
  }
  const month = KK_MONTHS[date.getMonth()];
  return `${date.getDate()} ${shortMonth ? month.slice(0, 3) + '.' : month}, ${KK_DAYS[date.getDay()]}`;
}
export const btn = (id, label, style = '') =>
  `<button type="button" id="${id}" class="${style}"${/AI$/.test(id) ? ' data-ai' : ''}>${label}</button>`;
export const context = () => ({ subject: value('subject'), grade: value('grade'), topic: value('topic') });
export const title = (c) => [c.grade, c.subject, c.topic].filter(Boolean).join(' · ');
export const go = (key) => {
  location.hash = key;
};
let timeout;
export function notify(msg) {
  $('notice').hidden = false;
  $('notice').textContent = msg;
  clearTimeout(timeout);
  timeout = setTimeout(() => ($('notice').hidden = true), 4800);
}
export function print(html) {
  $('print').innerHTML = html;
  window.print();
}
export function display(pages, caption, allowStudent=false) {
  let index = 0;
  const dialog = $('show');
  function draw() {
    $('stage').innerHTML = `<div class="row"><b>${t('Предпросмотр учителя','Мұғалімнің алдын ала қарауы')} · ${esc(caption)}</b>${btn('closeShow', '×')}</div>
      <div class="screen">${esc(pages[index])}</div><div class="row center">
      ${btn('prev', '←')} ${index + 1} / ${pages.length} ${btn('next', '→')}</div>
      ${allowStudent?btn('projectShown',t('Разрешить и показать только эту страницу','Тек осы бетті көрсетуге рұқсат беру')):''}`;
    if(allowStudent)$('projectShown').onclick=()=>{const text=String(pages[index]||'');if(text)projectStudent({text},()=>{dialog.showModal();$('projectShown').focus();});};
    $('prev').disabled = index === 0;
    $('next').disabled = index === pages.length - 1;
    $('prev').onclick = () => {
      index--;
      draw();
    };
    $('next').onclick = () => {
      index++;
      draw();
    };
    $('closeShow').onclick = () => dialog.close();
  }
  dialog.onkeydown = (e) => {
    if (e.key === 'ArrowRight') $('next').click();
    if (e.key === 'ArrowLeft') $('prev').click();
  };
  draw();
  dialog.showModal();
}

export async function generate(id, params, accept, incomplete) {
  const b = $(id);
  if (b.disabled) return;
  const status = b.parentElement.nextElementSibling;
  status.textContent = t('Обычно до минуты. Введённые данные сохраняются.', 'Әдетте бір минутқа дейін. Енгізілген деректер сақталады.');
  // AI Button: animated only while the request runs; "Отменить" stays next to it
  const job = window.ULAi.start(b, t('Готовим материал…', 'Материал дайындалуда…'));
  const timer = setTimeout(() => job.abort(), 58000);
  try {
    let resp;
    try {
      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...params, lang, code: value('pro') }),
        signal: job.signal,
      });
      resp = await response.json();
    } catch {
      if (job.cancelled) throw Error('');
      throw Error(
        t(
          'ИИ недоступен. Проверьте подключение и настройку /api/ai.',
          'ЖИ қолжетімсіз. Байланысты және /api/ai баптауын тексеріңіз.',
        ),
      );
    }
    if(incomplete&&(resp.status==='incomplete'||(resp.status==='success'&&!String(resp.text||'').trim()))){
      status.textContent='';incomplete(typeof resp.text==='string'?resp.text:'',resp.status==='incomplete');return;
    }
    if (resp.status !== 'success' || typeof resp.text!=='string' || !resp.text.trim()) throw Error(resp.message || t('Нет ответа', 'Жауап жоқ'));
    status.textContent = '';
    accept(resp.text);
  } catch (err) {
    status.textContent = err.message;
  } finally {
    clearTimeout(timer);
    job.stop();
  }
}

export function dictate(id, target) {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  const b = $(id);
  if (!Speech) {
    b.onclick = () =>
      notify(
        t(
          'Используйте микрофон клавиатуры или Chrome с поддержкой диктовки.',
          'Пернетақта микрофонын немесе дауыспен енгізуді қолдайтын Chrome браузерін қолданыңыз.',
        ),
      );
    return;
  }
  let listening = false;
  const speech = new Speech(),
    label = b.textContent;
  speech.lang = t('ru-RU', 'kk-KZ');
  speech.onresult = (e) => {
    const area = $(target);
    area.value = (area.value + ' ' + e.results[0][0].transcript).trim().slice(0, area.maxLength);
    area.dispatchEvent(new Event('input', { bubbles: true }));
  };
  speech.onerror = () =>
    notify(
      t(
        'Не удалось распознать речь. Проверьте микрофон и язык.',
        'Сөйлеуді тану мүмкін болмады. Микрофон мен тілді тексеріңіз.',
      ),
    );
  speech.onend = () => {
    b.textContent = label;
    window.ULIconRipple?.(b, false);
    listening = false;
  };
  b.onclick = () => {
    if (listening) {
      speech.stop();
      return;
    }
    speech.start();
    listening = true;
    b.textContent = t('Остановить', 'Тоқтату');
    window.ULIconRipple?.(b, true);
  };
}
