import { projectStudent } from '../assets/js/student-screen.js?v=3';
import { $, value, t, btn, esc, notify, read, write } from './common.js';
import { shuffle } from './model.js';
export function board() {
  const panel = $('board');
  panel.innerHTML = `<article class="lesson-board">
    <div class="row"><h2>${t('Экран урока', 'Сабақ экраны')}</h2>${btn('expand', t('Показать задание классу', 'Тапсырманы сыныпқа көрсету'))}</div>
    <div class="d06-board-choice"><div><label for="instruction">${t('Задание для класса','Сыныпқа арналған тапсырма')}</label><textarea rows="2" id="instruction" maxlength="500" placeholder="${t('Напишите задание для класса…', 'Сыныпқа тапсырма жазыңыз…')}"></textarea></div><aside class="d06-board-copy"><b>${t('Предпросмотр для класса','Сынып экранын алдын ала қарау')}</b><p id="d06Task"></p><output id="d06Time" aria-live="off"></output></aside></div>
    <div class="tiles"><div><div id="clock">05:00</div>
    <div class="actions center">${[1, 3, 5, 10, 15].map((n) => btn('time' + n, n + ' ' + t('мин', 'мин'), 'small')).join('')}</div>
    <div class="actions center">${btn('quickThree',t('Старт на 3 минуты','3 минутқа бастау'))}${btn('timer', t('Старт', 'Бастау'))}${btn('reset', t('Сброс', 'Қайта бастау'))}</div>
    <div class="row">${btn('noise', t('Индикатор шума', 'Шу деңгейі'), 'small')}<meter id="meter" min="0" max="1" low="0.3" high="0.7" optimum="0.1" value="0"></meter></div></div>
    <div><div class="row"><label>${t('Учеников', 'Оқушылар')}<input type="number" id="size" value="24" min="1" max="100"></label>
    <label>${t('Команд', 'Топтар')}<input type="number" min="2" max="10" value="2" id="groups"></label></div>
    <details><summary>${t('Имена вместо номеров', 'Нөмір орнына есімдер')}</summary>
    <textarea id="names" maxlength="2000" placeholder="${t('По одному на строку', 'Әр жолға бір есім')}"></textarea></details>
    <div class="actions">${btn('pick', t('Выбрать ученика', 'Оқушыны таңдау'))}${btn('split', t('Разделить на группы', 'Топқа бөлу'))}</div>
    <h2 id="picked" aria-live="polite"></h2></div></div>
    <div id="teams"></div>
    <p>${t('Уровень звука приблизительный. Аудио не сохраняется.', 'Дыбыс деңгейі шамамен көрсетіледі. Дыбыс сақталмайды.')}</p>
  </article>`;
  let minutes=5,left=300000,timer=null,deadline;
  let clockListener=null;
  function previewTask(){$('d06Task').textContent=value('instruction')||t('Здесь появится задание.','Тапсырма осында көрсетіледі.');}
  $('instruction').addEventListener('input',previewTask);
  $('expand').onclick=()=>{const opener=$('expand'),x=scrollX,top=opener.getBoundingClientRect().top;stopAudio();projectStudent({text:value('instruction')},()=>{
    opener.focus({preventScroll:true});
    window.scrollTo({left:x,top:scrollY+opener.getBoundingClientRect().top-top,behavior:'instant'});
    // In saved/offline mode the site banner can appear on return, or the nav can cover a
    // formerly visible target. Preserve the visual anchor unless a real obstruction intervenes.
    requestAnimationFrame(()=>{
      if(document.activeElement!==opener)return;
      const rect=opener.getBoundingClientRect(),hit=document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2);
      if(!opener.contains(hit))opener.scrollIntoView({block:'center',behavior:'instant'});
    });
  },{
    watch(listener){clockListener=listener;listener(timer?Math.max(0,deadline-Date.now()):left);return ()=>{clockListener=null;};},
    toggle(){if(timer||left>0)$('timer').click();} // Expired rounds restart only from the teacher's controls.
  });};
  function draw() {
    const seconds = Math.ceil(left / 1000);
    $('clock').textContent = seconds
      ? String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0')
      : t('Время!', 'Уақыт!');
    $('d06Time').textContent=$('clock').textContent;clockListener?.(left);
    $('timer').textContent = timer ? t('Пауза', 'Кідірту') : t('Старт', 'Бастау');
    $('quickThree').setAttribute('aria-disabled',String(timer!==null));
  }
  // Tab-local numeric timer only: no identity, lesson content or shared storage.
  const timerKey='ul_board_timer_v1';
  function rememberClock(){
    try{window.ULPrivate.session.setItem(timerKey,JSON.stringify({minutes,left,end:timer!==null?deadline:0}));}catch{}
  }
  function stop(){
    clearInterval(timer);timer=null;rememberClock();draw();
  }
  function tick(){
    if(timer===null)return;
    left=Math.min(minutes*60000,Math.max(0,deadline-Date.now()));
    if(left===0)stop();else draw();
  }
  function start(end){
    if(timer!==null)return;
    deadline=end;timer=setInterval(tick,150);rememberClock();tick();
  }
  $('reset').onclick=()=>{left=minutes*60000;stop();};
  for(const min of [1,3,5,10,15])$('time'+min).onclick=()=>{minutes=min;$('reset').click();};
  $('timer').onclick=()=>{
    if(timer!==null){left=Math.min(minutes*60000,Math.max(0,deadline-Date.now()));return stop();}
    if(!left)left=minutes*60000;
    start(Date.now()+left);
  };
  $('quickThree').onclick=()=>{
    if(timer!==null)return;
    minutes=3;left=180000;start(Date.now()+left);
  };
  window.addEventListener('pageshow',tick);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick();});
  window.addEventListener('teacher-exit',()=>{
    clearInterval(timer);timer=null;minutes=5;left=300000;
    try{window.ULPrivate.session.removeItem(timerKey);}catch{}draw();
  });
  const forgetInstruction=()=>{$('instruction').value='';previewTask();};
  for(const id of ['grade','subject'])$(id)?.addEventListener('input',forgetInstruction);
  window.addEventListener('teacher-exit',forgetInstruction);
  window.addEventListener('storage',e=>{if(!e.key||e.key==='teacher-session'||e.key==='teacher-signout'||e.key==='ul_context'||e.key.startsWith('ul_classes_'))forgetInstruction();});
  function students() {
    const list = value('names')
      .split('\n')
      .map((v) => v.trim())
      .filter(Boolean);
    if (list.length) return list.slice(0, 100);
    if (!$('size').reportValidity()) return [];
    return Array.from({ length: +value('size') }, (_, i) => '№' + (i + 1));
  }
  let queue = [], teams = [];
  for (const id of ['size', 'names', 'groups'])
    $(id).oninput = () => {
      teams = [];
      $('teams').replaceChildren();
      if (id === 'groups') return;
      queue = [];
      $('picked').textContent = '';
    };
  $('pick').onclick = () => {
    if (!queue.length) queue = shuffle(students());
    $('picked').textContent = queue.pop() || '';
  };
  $('split').onclick = () => {
    const count = +value('groups'),
      list = shuffle(students());
    if (!count || !$('groups').reportValidity() || count > list.length)
      return notify(t('Проверьте число групп.', 'Топ санын тексеріңіз.'));
    teams = Array.from({length: count}, (_, i) => list.filter((_, j) => j % count === i).join(', '));
    renderTeams();
  };
  function renderTeams(scores = []) {
    $('teams').innerHTML = teams.map((members, i) => `<div>
      <h3>${t('Команда', 'Топ')} ${i + 1}</h3>${esc(members)}
      <div class="actions">${btn('minus' + i, '−')}<b id="points${i}">${Number(scores[i]) || 0}</b>${btn('plus' + i, '+')}</div></div>`).join('');
    teams.forEach((_, i) => {
      const score = $('points' + i);
      $('plus' + i).onclick = () => score.textContent++;
      $('minus' + i).onclick = () => (score.textContent = Math.max(0, score.textContent - 1));
    });
  }
  const fields = ['names', 'instruction', 'size', 'groups'];
  const saved = window.UL_I18N?.draft?.('board', () => ({
    fields: fields.map(id => $(id).value), teams, queue, picked: $('picked').textContent,
    scores: teams.map((_, i) => Number($('points' + i).textContent)),
    minutes, left, deadline: timer ? deadline : null
  }));
  if (saved) {
    fields.forEach((id, i) => $(id).value = saved.fields[i]);
    teams = saved.teams;
    queue = saved.queue;
    $('picked').textContent = saved.picked;
    renderTeams(saved.scores);
  }
  // A language switch also reloads this tab. Restore one snapshot, never toggle
  // an interval that another restorer has already started.
  try{
    const state=saved?{minutes:saved.minutes,left:saved.left,end:saved.deadline??0}:JSON.parse(window.ULPrivate.session.getItem(timerKey));
    if(state&&[1,3,5,10,15].includes(state.minutes)&&Number.isFinite(state.left)&&state.left>=0&&
        state.left<=state.minutes*60000&&Number.isFinite(state.end)&&state.end>=0){
      minutes=state.minutes;left=state.end?Math.min(minutes*60000,Math.max(0,state.end-Date.now())):state.left;
      if(state.end&&left)start(Math.min(state.end,Date.now()+minutes*60000));else rememberClock();
    }
  }catch{}
  previewTask();draw();
  // The class list stays in this browser for the next lesson (and goes into the copy for another computer)
  const namesBox = $('names');
  if (!namesBox.value) namesBox.value = read('board_names', '');
  if (namesBox.value.trim()) namesBox.closest('details').open = true;
  namesBox.addEventListener('input', () => write('board_names', namesBox.value.slice(0, 2000)));
  let stream, audio, raf, micEpoch=0;
  const name = $('noise').textContent;
  function stopAudio() {
    micEpoch++;
    cancelAnimationFrame(raf);
    stream?.getTracks().forEach((track) => track.stop());
    audio?.close();
    audio = null;
    stream = null;
    $('meter').value = 0;
    $('noise').textContent = name;
    window.ULIconRipple?.($('noise'), false);
    if (panel.hidden) panel.classList.remove('wide');
  }
  $('noise').onclick = async () => {
    if (stream) return stopAudio();
    $('noise').disabled = true;
    try {
      const epoch=micEpoch, next=await navigator.mediaDevices.getUserMedia({ audio: true });
      // A permission prompt can outlive leaving the private editor and coming back.
      if(epoch!==micEpoch){next.getTracks().forEach(track=>track.stop());return;}
      stream=next;
      if (panel.hidden || document.documentElement.hasAttribute('data-projector')) return stopAudio();
      audio = new AudioContext();
      const meter = audio.createAnalyser(),
        buffer = new Float32Array(512);
      audio.createMediaStreamSource(stream).connect(meter);
      $('noise').textContent = t('Выключить микрофон', 'Микрофонды өшіру');
      window.ULIconRipple?.($('noise'), true);
      function tick() {
        meter.getFloatTimeDomainData(buffer);
        $('meter').value = Math.min(1, Math.sqrt(buffer.reduce((s, x) => s + x * x, 0) / buffer.length) * 8);
        raf = requestAnimationFrame(tick);
      }
      tick();
    } catch {
      stopAudio();
      notify(t('Нет доступа к микрофону.', 'Микрофонға рұқсат жоқ.'));
    } finally {
      $('noise').disabled = false;
    }
  };
  window.addEventListener('pagehide', stopAudio);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopAudio();
  });
  return stopAudio;
}
