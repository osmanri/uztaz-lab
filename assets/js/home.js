window.ULPrivate.ready.then(() => {
/* "Сегодня": date, the lesson in progress, pinned and recent tools. Reads only this browser's storage. */
(function () {
  'use strict';
  var KK = document.documentElement.lang === 'kk';
  function T(ru, kk) { return KK ? kk : ru; }
  function read(k, d) { try { var v = JSON.parse(window.ULPrivate.local.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function $(id) { return document.getElementById(id); }
  if ($('tdBoardHint')) $('tdBoardHint').textContent = T('Экран для класса: старт на 3 минуты, выбор ученика, группы', 'Сынып экраны: 3 минутты бастау, оқушыны таңдау, топтарға бөлу');
  // 2026-12-14 → 14 декабря 2026 / 14 желтоқсан 2026
  function niceDay(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return iso || '';
    var kk = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];
    var d = new Date(+m[1], m[2] - 1, +m[3]);
    return KK ? d.getDate() + ' ' + kk[d.getMonth()] + ' ' + d.getFullYear() : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/ г\.$/, '');
  }

  // Kazakh dates by hand: not every browser knows the kk-KZ locale
  var now = new Date();
  var KK_DAYS = ['жексенбі', 'дүйсенбі', 'сейсенбі', 'сәрсенбі', 'бейсенбі', 'жұма', 'сенбі'];
  var KK_MONTHS = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];
  $('tdDate').setAttribute('data-noi18n', '');
  try {
    $('tdDate').textContent = KK ? now.getDate() + ' ' + KK_MONTHS[now.getMonth()] + ', ' + KK_DAYS[now.getDay()]
      : now.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  } catch (e) {}

  // Never expose the class, subject or notes on a shared home screen.
  function continuation(){
    const link=$('tdContinue');
    const panel=$('tdRecent');
    panel.hidden=true;
    $('tdOthers').open=false;
    $('tdLinks').textContent='';
    $('tdHide').onclick=null;
    $('tdContinueTopic').textContent='';
    $('tdContinueMeta').textContent='';
    link.removeAttribute('href');
    link.hidden=true;
    $('tdSample').hidden=false;
    // A temporary profile can coexist with old device records. Hide the entry
    // point before reading those records; never reassign, erase or migrate them.
    try {if(!['verified','device'].includes(window.ULPrivate.mode))return;} catch {return;}
    const plans=read('ul_planner',[]);
    const records=Array.isArray(plans)?plans.filter(p=>p&&p.id&&p.parts&&['bundle','week','bridge'].includes(p.task)):[];
    const account=window.ULPrivate.mode==='device' || window.ULPrivate.verifiedId;
    const key='ul_recent_lessons';
    const recent=account?read(key,[]):[];
    const byId=new Map(records.map(r=>[r.id,r]));
    const owned=(Array.isArray(recent)?recent:[]).filter(item=>item&&!item.hidden&&byId.get(item.id)?.personalShortcut);
    const last=owned.length?byId.get(owned[0].id):records.find(r=>!r.personalShortcut);
    const draft=!records.length&&read('ul_context',{})?.topic;
    link.href='/lesson#bundle';
    link.hidden=!last&&!draft;
    $('tdSample').hidden=!link.hidden;
    if(link.hidden)return;
    const types={
      bundle:T('Последний комплект урока','Соңғы сабақ жинағы'),
      week:T('Последний план на неделю','Соңғы апталық жоспар'),
      bridge:T('Последняя заметка об уроке','Сабақ туралы соңғы жазба')
    };
    $('tdContinueTopic').textContent=last?types[last.task]:T('Продолжить подготовку','Дайындықты жалғастыру');
    $('tdContinueMeta').textContent=[T('На этом устройстве','Осы құрылғыда'),last&&last.date?niceDay(last.date):''].filter(Boolean).join(' · ');
    link.href=last?'/lesson#resume='+encodeURIComponent(last.id):'/lesson#bundle';
    if(!owned.length)return;
    const label=r=>[r.grade,r.topic].filter(Boolean).join(' · ')||types[r.task];
    const time=item=>new Date(item.updated).toLocaleString(KK?'kk-KZ':'ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
    $('tdContinueTopic').textContent=label(last);
    $('tdContinueMeta').textContent=T('На этом устройстве','Осы құрылғыда')+' · '+time(owned[0]);
    panel.hidden=false;
    $('tdOthers').hidden=owned.length<2;
    $('tdOthersLabel').textContent=T('Другие недавние уроки','Басқа соңғы сабақтар');
    for(const item of owned.slice(1,6)){
      const a=document.createElement('a');
      a.href='/lesson#resume='+encodeURIComponent(item.id);
      a.textContent=label(byId.get(item.id))+' · '+time(item);
      $('tdLinks').appendChild(a);
    }
    const hide=$('tdHide');
    hide.textContent=T('Скрыть ярлык','Жарлықты жасыру');
    hide.title=T('Урок останется в истории','Сабақ тарихта қалады');
    hide.onclick=()=>{
      const list=read(key,[]);
      if(!Array.isArray(list))return;
      const item=list.find(entry=>entry?.id===last.id&&entry.updated===owned[0].updated);
      if(item){
        item.hidden=true;
        try{window.ULPrivate.local.setItem(key,JSON.stringify(list));}
        catch{hide.textContent=T('Не удалось скрыть','Жасыру мүмкін болмады');return;}
      }
      continuation();
      (link.hidden?$('tdSample'):link).focus();
    };
  }
  continuation();
  const choose=$('tdChoose');
  document.querySelector('.td-check').addEventListener('click',()=>choose.showModal());
  choose.addEventListener('click',e=>{
    if(e.target.closest('a'))choose.close();
    if(e.target===choose){
      const r=choose.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)choose.close();
    }
  });
  window.addEventListener('pageshow',continuation);
  window.addEventListener('ul:kept',continuation);
  window.addEventListener('ul:private-change',e=>{if(['ul_planner','ul_context','ul_recent_lessons'].includes(e.detail))continuation();});
  window.addEventListener('storage',e=>{if(!e.key||['ul_planner','ul_context','teacher-session','teacher-signout'].includes(e.key)||e.key.startsWith('ul_recent_lessons_'))continuation();});

  // Tools: pinned (stars from the catalog, first 3) and recently opened
  var POPULAR = [
    { href: '/app/countdown.html', title: T('Расширенный таймер', 'Кеңейтілген таймер') },
    { href: '/app/randomizer.html', title: T('Выбрать ученика или разделить на группы', 'Оқушыны таңдау немесе топқа бөлу') },
    { href: '/constructor', title: T('Викторина по ссылке', 'Сілтеме арқылы викторина') }
  ];
  function card(t) {
    var a = document.createElement('a');
    a.className = 'td-tool';
    a.href = t.href || '/for-teachers/app';
    var i = document.createElement('i');
    i.className = 'fa fa-' + (/countdown/.test(a.href) ? 'stopwatch' : /randomizer|spinner/.test(a.href) ? 'random' : /constructor|quiz/.test(a.href) ? 'question' : 'shapes');
    i.setAttribute('aria-hidden', 'true');
    var s = document.createElement('span');
    s.textContent = t.title || t.id || '';
    a.appendChild(i); a.appendChild(s);
    return a;
  }
  var fav = read('ul_fav', []), rec = read('ul_recent', []);
  if (!Array.isArray(fav)) fav = [];
  if (!Array.isArray(rec)) rec = [];
  var pinned = fav.slice(0, 3);
  (pinned.length ? pinned : POPULAR).forEach(function (t) { $('tdPinned').appendChild(card(t)); });
  if (!pinned.length) $('tdPinnedBox').querySelector('h2').textContent = T('Чаще всего открывают', 'Жиі ашылатындар');
  else $('tdPinnedHint').hidden = true;
  var ids = pinned.map(function (t) { return t.id; });
  var recent = rec.filter(function (t) { return ids.indexOf(t.id) < 0; }).slice(0, 4);
  if (recent.length) recent.forEach(function (t) { $('tdRecentTools').appendChild(card(t)); });
  else $('tdRecentBox').hidden = true;
})();

});
