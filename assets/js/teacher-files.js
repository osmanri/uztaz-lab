await globalThis.window?.ULPrivate?.ready;
import {organizer,el,hasCopy,inspectCopy,sha256,rowState,copyLabel,fileFacts,formatLine,copyDetails,nextAction} from './lesson-files.js?v=11';
import {guide,receiveShare} from './lesson-guide.js?v=13';
import {command,offerBoard,closeBoard} from './lesson-board.js?v=13';
import {mountNearby} from './nearby.js?v=7';
let localReader=null;
import {pack,unpack} from './offline-folder.js?v=2';
import {enabled,reachable,startGoogle,finishGoogle} from './files-google.js?v=2';
import { createClient, unzipSync, strFromU8 } from './files-vendor.js?v=1';
import { endpoint, anon } from './files-config.js?v=1';
import { sessionKey, savedSession, personal, stored, filePath, fileName, types, extension } from './files-store.js?v=1';

const $ = id => document.getElementById('tf'+id);
const T = (ru,kk) => document.documentElement.lang==='kk' ? kk : ru;
const MB = 1048576;
const root = $('Panel'), list = $('List'), dialog = $('Dialog');
let current, url, working=false;
const message = text => { $('Status').textContent=text; };
const button = (label,action,cls='') => {
  const b = document.createElement('button');
  b.type='button'; b.className=cls; b.textContent=label; b.onclick=action;
  return b;
};
function closeViewer() {
  closeBoard();
  dialog.close();
  $('Body').replaceChildren();
  $('Name').textContent='';
  $('Download').removeAttribute('href');
  $('Download').removeAttribute('download');
  if(url) URL.revokeObjectURL(url);
  url=null;
}
$('Close').textContent=T('Закрыть','Жабу');
$('Close').onclick=closeViewer;
dialog.oncancel=closeViewer;
window.addEventListener('teacher-exit',()=>{
  current?.org?.forget();
  current=null;
  working=false;
  closeViewer();
  loginForm();
});
const newAuth = () => createClient(endpoint,anon,{auth:{
  autoRefreshToken:false, persistSession:false, detectSessionInUrl:false
}}).auth;
// Portable lesson folder. Only the encrypted file is written, never the unlocked folder.
let folderView=null;
function folderControls(ctx=null){
  const box=document.createElement('details');
  box.id='tfFolder';
  box.open=false;
  box.innerHTML=`<summary>${ctx?T('Подготовить папку для школьного ПК','Мектеп компьютеріне папка дайындау'):T('Открыть архив .ulab с флешки','Флешкадан .ulab мұрағатын ашу')}</summary>
    <p>${ctx?T('Выберите документы, задайте отдельный пароль архива и скачайте файл .ulab. Перенесите его на школьный ПК. Заранее откройте сайт в нужном браузере с интернетом и дождитесь отметки готовности.','Құжаттарды таңдап, мұрағатқа бөлек құпиясөз қойыңыз. .ulab файлын жүктеп алып, мектеп компьютеріне көшіріңіз. Сайтты қолданатын браузерде интернетпен алдын ала ашып, дайындық белгісін күтіңіз.'):T('В заранее подготовленном браузере выберите свой файл .ulab с телефона или флешки и введите отдельный пароль архива. Вход в аккаунт не нужен.','Алдын ала дайындалған браузерде телефоннан немесе флешкадан өз .ulab файлыңызды таңдап, мұрағаттың бөлек құпиясөзін енгізіңіз. Аккаунтқа кіру қажет емес.')}</p>
    <form id="tfFolderForm">
    ${ctx?'<div id="tfChoices"></div>':'<input id="tfArchive" type="file" accept=".ulab" required aria-label=".ulab">'}
    <label>${T('Пароль папки','Папка құпиясөзі')}<input type="password" autocomplete="new-password" required minlength="10" maxlength="128" id="tfKey" placeholder="${T('От 10 символов','Кемінде 10 таңба')}"></label>
    ${ctx?`<label>${T('Повторите пароль','Құпиясөзді қайталаңыз')}<input id="tfAgain" type="password" required autocomplete="new-password"></label>`:''}
    <button type="submit" class="tf-main">${ctx?T('Создать папку','Папка құру'):T('Открыть','Ашу')}</button></form>
    <p id="tfProgress" role="status"></p><div id="tfResult"></div>`;
  const extras=document.getElementById('matExtras');
  extras.replaceChildren(box);
  const form=$('FolderForm'), progress=$('Progress'), result=$('Result');
  let href;
  function clean(reset=true){
    if(href) URL.revokeObjectURL(href);
    href=null;
    result.replaceChildren();
    if(reset) form.reset();
    else form.querySelectorAll('input[type=password]').forEach(field=>field.value='');
    progress.textContent='';
    if(folderView){
      folderView=null;
      closeViewer();
    }
  }
  const lock=()=>{clean();box.open=false;};
  window.addEventListener('pagehide',lock);
  const observer=new MutationObserver(()=>{
    if(!box.isConnected){observer.disconnect();window.removeEventListener('pagehide',lock);clean();}
  });
  observer.observe(extras,{childList:true});
  box.ontoggle=()=>{if(!box.open) clean();};
  form.onsubmit=async e=>{
    e.preventDefault();
    const password=$('Key').value, submit=form.querySelector('button');
    if(ctx && password!==$('Again').value){
      progress.textContent=T('Пароли не совпадают.','Құпиясөздер сәйкес емес.');
      return;
    }
    if(ctx && (working || !valid(ctx))) return;
    const selected=ctx?[...$('Choices').querySelectorAll(':checked')].map(el=>ctx.files.find(f=>f.path===el.value)):[];
    if(ctx && !selected.length){
      progress.textContent=T('Выберите документы.','Құжаттарды таңдаңыз.');
      return;
    }
    const file=ctx?null:$('Archive').files[0];
    submit.disabled=true;
    clean(false);
    progress.textContent=T('Подождите…','Күтіңіз…');
    try {
      if(ctx){
        let n=0;
        const blob=await pack(selected,password,f=>{
          if(!box.isConnected || !box.open || !valid(ctx)) throw Error();
          progress.textContent=++n+' / '+selected.length+' · '+f.name;
          return getFile(ctx,f);
        });
        if(!box.isConnected || !box.open || !valid(ctx)) return;
        const a=document.createElement('a');
        href=URL.createObjectURL(blob);
        a.href=href;
        a.download='Ustaz-'+new Date().toISOString().slice(0,10)+'.ulab';
        a.className='tf-main';
        a.textContent=T('Скачать папку','Папканы жүктеу');
        result.append(a);
        progress.textContent=T('Сохраните файл .ulab и запомните его отдельный пароль. На школьном ПК без входа откройте «Файлы» → «Открыть архив .ulab с флешки».','.ulab файлын сақтап, оның бөлек құпиясөзін есте сақтаңыз. Мектеп компьютерінде аккаунтқа кірмей, «Файлдар» → «Флешкадан .ulab мұрағатын ашу» тармағын таңдаңыз.');
      } else {
        const rows=await unpack(file,password);
        if(!box.isConnected || !box.open) return;
        form.reset();
        const reader=folderView={local:new Map(rows.map(f=>[f.path,f]))};
        progress.textContent=T('Открыто на этом устройстве. После урока закройте папку.','Осы құрылғыда ашылды. Сабақтан кейін папканы жабыңыз.');
        result.append(button(T('Закрыть папку','Папканы жабу'),()=>{clean();box.open=false;}));
        for(const row of rows) result.append(button(row.name,()=>show(reader,row),'tf-open'));
      }
    } catch {
      progress.textContent=ctx?T('Не удалось собрать папку. Проверьте доступность файлов и свободное место.','Папка жасалмады. Файлдар мен бос орынды тексеріңіз.'):
        T('Не удалось открыть архив. Проверьте, что выбрали нужный файл .ulab и ввели пароль именно этого архива. Если он не откроется, скопируйте файл заново.','Мұрағат ашылмады. Дұрыс .ulab файлын таңдап, осы мұрағаттың құпиясөзін енгізгеніңізді тексеріңіз. Ашылмаса, файлды қайта көшіріңіз.');
    } finally { submit.disabled=false; }
  };
}
function choices(ctx){
  const box=$('Choices');
  if(!box) return;
  const chosen=new Map([...box.querySelectorAll('input')].map(el=>[el.value,el.checked]));
  box.replaceChildren();
  for(const f of ctx.files){
    const label=document.createElement('label'), input=document.createElement('input');
    label.className='tf-check';
    input.type='checkbox';input.value=f.path;
    input.defaultChecked=chosen.get(f.path)??false;
    label.append(input,f.name);
    box.append(label);
  }
  $('FolderForm').querySelector('button').disabled=working || !ctx.files.length;
}
function googleButton(){
  const b=button(T('Войти через Google','Google арқылы кіру'),async()=>{
    if(!confirm(T('Google открывает отдельный кабинет. Если вы загружали файлы по логину, войдите тем же способом. Продолжить?','Google бөлек кабинет ашады. Бұрын логинмен файл жүктесеңіз, солай кіріңіз. Жалғастыру керек пе?'))) return;
    b.disabled=true;
    try {await startGoogle($('Trust').checked);}
    catch {message(T('Google недоступен. Повторите вход.','Google қолжетімсіз. Қайталаңыз.'));b.disabled=false;}
  },'tf-google');
  b.hidden=true;
  root.append(b);
  enabled().then(on=>{ b.hidden=!on; });
}

// A form that can only fail wastes the teacher's time: say so and show what works
function cloudOff(){
  $('Title').textContent=T('Облако сейчас не работает','Бұлт қазір жұмыс істемейді');
  message('');
  root.replaceChildren(el('p',T('Вход и новые аккаунты временно отключены. Всё остальное на сайте работает без входа.','Кіру мен жаңа аккаунттар уақытша өшірілген. Сайттың қалған бөлігі кірусіз жұмыс істейді.')));
  const row=el('div',null,'tf-row'),send=el('a',T('Передать файл с телефона','Телефоннан файл жіберу'),'tf-main'),mine=el('a',T('Мои работы','Жұмыстарым'));
  send.href='/send';mine.href='#ai-materials';
  row.append(send,mine,button(T('Проверить ещё раз','Қайта тексеру'),()=>loginForm()));
  root.append(row);
}
function loginForm(register=false) {
  list.replaceChildren();
  document.getElementById('matExtras').replaceChildren();
  document.getElementById('matFiles').classList.remove('mat-account');
  $('Title').textContent=register?T('Создать аккаунт','Тіркелу'):T('Файлы в облаке','Бұлттағы файлдар');
  message('');
  root.innerHTML=`
    <p>${T('Вход нужен только здесь, чтобы хранить файлы в облаке. Остальной сайт работает без аккаунта.','Кіру тек осы жерде, файлдарды бұлтта сақтау үшін қажет. Сайттың қалған бөлігі аккаунтсыз жұмыс істейді.')}</p>
    <p><a href="#guide">${T('Как работать на общем компьютере','Ортақ компьютерде қалай жұмыс істеймін')}</a></p>
    <form id="tfForm">
      <label>${T('Логин','Логин')}<input id="tfLogin" autocomplete="username" required maxlength="32" autocapitalize="none" placeholder="aigul_7a"></label>
      <label>${T('Пароль','Құпиясөз')}<input id="tfPass" required type="password" autocomplete="${register?'new':'current'}-password"></label>
      ${register?`<label>${T('Повторите пароль','Құпиясөзді қайталаңыз')}<input id="tfRepeat" required type="password" autocomplete="new-password"></label>`:''}
      <button class="tf-main" type="submit">${register?T('Создать аккаунт','Тіркелу'):T('Войти','Кіру')}</button>
      <label class="tf-check"><input type="checkbox" id="tfTrust">${T('Это мой компьютер: запомнить вход','Бұл менің компьютерім: кіруді есте сақтау')}</label>
    </form>
    <p>${register?T('Логин — 4–32 символа, латиница, цифры, _ или -. Пароль от 10 символов. Запишите его в надёжном месте, восстановления по почте пока нет.','Логин 4–32 таңба, латын әріптері, сандар, _ немесе -. Құпиясөз кемінде 10 таңба. Оны сақтаңыз, пошта арқылы қалпына келтіру әзірге жоқ.'):T('На школьном ПК не ставьте галочку и выйдите после урока.','Мектеп компьютерінде белгі қоймаңыз, сабақтан кейін шығыңыз.')}</p>`;
  if(register) {
    const policy=document.createElement('a');
    policy.href='/home/privacy-policy';
    policy.textContent=T('Хранение файлов · Supabase, Германия. Политика конфиденциальности','Файлдарды сақтау · Supabase, Германия. Құпиялық саясаты');
    policy.style.display='block';
    policy.style.marginBottom='12px';
    root.append(policy);
  }
  root.append(button(register?T('Уже есть аккаунт','Аккаунтым бар'):T('Создать аккаунт','Тіркелу'),()=>loginForm(!register)));
  googleButton();
  if(!register)folderControls();
  const shown=$('Form');
  reachable().then(on=>{if(!on&&shown.isConnected) cloudOff();});
  $('Form').onsubmit=async e=>{
    e.preventDefault();
    const form=e.currentTarget;
    const login=$('Login').value.trim().toLowerCase(), password=$('Pass').value;
    if(!/^[a-z0-9][a-z0-9_-]{3,31}$/.test(login)) return message(T('Введите логин из 4–32 символов, например aigul_7a.','4–32 таңбалы логин енгізіңіз, мысалы aigul_7a.'));
    if(password.length<10 || new TextEncoder().encode(password).length>72) return message(T('Пароль от 10 символов, до 72 байт.','Құпиясөз 10 таңбадан 72 байтқа дейін.'));
    if(register && password!==$('Repeat').value) return message(T('Пароли не совпадают.','Құпиясөздер сәйкес емес.'));
    const trust=$('Trust').checked;
    const controls=root.querySelectorAll('button,input');
    controls.forEach(el=>el.disabled=true);
    message(T('Подключаемся…','Қосылып жатырмыз…'));
    try {
      if(register) {
        const res=await fetch(endpoint+'/functions/v1/teacher-register',{
          method:'POST',headers:{'Content-Type':'application/json',apikey:anon,Authorization:'Bearer '+anon},
          body:JSON.stringify({login,password}),signal:AbortSignal.timeout(25000)
        });
        if(res.status===409) return message(T('Логин занят. Выберите другой или войдите.','Логин бос емес. Басқасын таңдаңыз немесе кіріңіз.'));
        if(res.status===429) return message(T('Слишком много попыток. Попробуйте через час.','Бір сағаттан кейін қайталаңыз.'));
        if(!res.ok) throw Error();
      }
      const {data,error}=await newAuth().signInWithPassword({email:login+'@users.ustaz.invalid',password});
      if(!form.isConnected) return;
      if(error?.code==='invalid_credentials') return message(T('Проверьте логин и пароль.','Логин мен құпиясөзді тексеріңіз.'));
      if(error) throw error;
      (trust?window.ULPrivate.local:window.ULPrivate.session).setItem(sessionKey,JSON.stringify(data.session));
      if(trust) navigator.storage?.persist?.().catch(()=>{});
      enter(data.session);
    } catch { message(T('Не удалось подключиться. Проверьте интернет и повторите вход.','Қосылу мүмкін болмады. Интернетті тексеріп, қайта кіріңіз.')); }
    finally { controls.forEach(el=>el.disabled=false); }
  };
}
function valid(ctx) {
  return (ctx && (ctx===folderView || ctx===localReader)) || current===ctx && window.ULPrivate.verifiedId===ctx.uid && savedSession()?.user?.id===ctx.uid;
}
function enter(session) {
  if(!session?.user?.id || session.user.id!==window.ULPrivate.verifiedId)return;
  const uid=session.user.id;
  const ctx=current={uid, files:[], local:new Map(), trusted:personal()};
  // A cached session identifies the local folder even when token renewal is offline.
  async function access() {
    if(!valid(ctx)) throw Error();
    const s=savedSession();
    if(s.expires_at>Date.now()/1000+60) return s.access_token;
    const {data,error}=await newAuth().refreshSession(s);
    if(error || !valid(ctx)) throw Error('auth');
    (ctx.trusted?window.ULPrivate.local:window.ULPrivate.session).setItem(sessionKey,JSON.stringify(data.session));
    return data.session.access_token;
  }
  const client=createClient(endpoint,anon,{accessToken:()=>navigator.locks?
    navigator.locks.request('teacher-auth',access):access()});
  if(!ctx.trusted && !window.ULPrivate.session.getItem('teacher-last-active'))window.ULPrivate.session.setItem('teacher-last-active',String(Date.now()));
  ctx.client=client;
  ctx.bucket=client.storage.from('teacher-files');
  document.getElementById('matFiles').classList.add('mat-account');
  $('Title').textContent=T('Мои файлы','Файлдарым');
  root.innerHTML=`<div class="tf-row"><strong id="tfUser"></strong></div>
    <p>${ctx.trusted?T('Личное устройство: доступные файлы копируются в этот браузер. Выход закрывает доступ к ним. Для повторного открытия подтвердите тот же аккаунт через интернет.','Жеке құрылғы: қолжетімді файлдар осы браузерге көшіріледі. Аккаунттан шыққанда оларға кіру жабылады. Қайта ашу үшін сол аккаунтты интернет арқылы растаңыз.'):T('Общий ПК: выйдите после урока. Через 15 минут бездействия вход также закроется. Скачанные файлы останутся в «Загрузках» или выбранной папке: удалите их отдельно.','Ортақ компьютер: сабақтан кейін аккаунттан шығыңыз. Әрекет болмаса, сеанс 15 минуттан кейін де жабылады. Жүктелген файлдар «Жүктеулерде» не таңдаған қалтада қалады: оларды бөлек өшіріңіз.')}</p>
    <div class="tf-row" id="tfActions"><input type="file" multiple hidden id="tfPick" accept="${Object.keys(types).map(x=>'.'+x).join(',')}"></div>
    <details class="mat-formats"><summary>${T('Форматы и ограничения','Пішімдер мен шектеулер')}</summary><p>${T('PDF, Word, PowerPoint, Excel, TXT, JPG, PNG, WebP · до 20 МБ каждый. Не загружайте личные данные учеников.','PDF, Word, PowerPoint, Excel, TXT, JPG, PNG, WebP · әрқайсысы 20 МБ дейін. Оқушылардың жеке деректерін жүктемеңіз.')}</p></details>
    <input type="search" id="tfSearch" placeholder="${T('Найти по имени файла','Атауы бойынша іздеу')}" aria-label="${T('Поиск файлов','Файл іздеу')}">`;
  const email=typeof session.user.email==='string'?session.user.email.trim():'';
  const label=session.user.app_metadata?.provider==='google'?email:email.split('@')[0];
  $('User').textContent=label || T('Мой аккаунт','Менің аккаунтым');
  $('User').after(button(T('Выйти','Шығу'),()=>window.ULFilesExit()));
  $('Actions').append(button(T('↑ Загрузить файлы','↑ Файл жүктеу'),()=>$('Pick').click(),'tf-main'),button(T('↻ Обновить','↻ Жаңарту'),()=>sync(ctx)));
  if(!ctx.trusted) $('Actions').append(button(T('Сохранить на личном ПК','Жеке компьютерге сақтау'),()=>{
    if(!valid(ctx) || working || !confirm(T('Сохранить вход и загрузить копии на этот личный ПК? Для доступа нужен подтверждённый через интернет аккаунт. Выход закроет доступ, но не удалит скачанные оригиналы.','Кіру деректерін сақтап, көшірмелерді осы жеке компьютерге жүктейсіз бе? Файлдарды ашу үшін аккаунтты интернет арқылы растау қажет. Шыққанда кіру жабылады, бірақ жүктелген түпнұсқалар өшірілмейді.'))) return;
    try {
      const active=savedSession();
      window.ULPrivate.local.setItem(sessionKey,JSON.stringify(active));
      window.ULPrivate.session.removeItem(sessionKey);
      navigator.storage?.persist?.().catch(()=>{});
      enter(active);
    } catch { message(T('Браузер не разрешает сохранение.','Браузер сақтауға рұқсат бермейді.')); }
  }));
  folderControls(ctx);
  ctx.org=organizer(ctx,{draw,show,get:getFile,stored,valid,viewer:checkViewer,working:()=>working,refresh:()=>sync(ctx)});
  $('Pick').onchange=()=>{
    const files=Array.from($('Pick').files);
    $('Pick').value='';
    sync(ctx,files);
  };
  sync(ctx);
}

async function getFile(ctx,f) {
  if(ctx.local.has(f.path) && (!ctx.bucket || hasCopy(f,ctx.local))){
    const row=ctx.local.get(f.path);
    if(!f.sha256 && !row.sha256)return row.blob;
    if(await inspectCopy(f,row)==='verified')return row.blob;
    if(!navigator.onLine || !ctx.bucket)throw Error('integrity');
  }
  if(!navigator.onLine || !ctx.bucket) throw Error('offline');
  const {data,error}=await ctx.bucket.download(f.path);
  if(error || !valid(ctx) || (f.size && data.size!==f.size)) throw Error('download');
  if(f.sha256 && await inspectCopy(f,{id:f.id,blob:data})!=='verified')throw Error('integrity');
  return data;
}
async function sync(ctx, uploads=[]) {
  if(!valid(ctx) || working) return;
  working=true;
  ctx.org.clear();
  $('Actions').querySelectorAll('button').forEach(b=>b.disabled=true);
  let disk=true;
  const failed=[];
  message(T('Обновляем…','Жаңартылуда…'));
  try {
    if(ctx.trusted) {
      try {
        const rows=await stored('readonly',s=>s.getAll());
        if(!valid(ctx)) return;
        ctx.local=new Map(rows.filter(f=>f.path.startsWith(ctx.uid+'/')).map(f=>[f.path,f]));
        ctx.files=[...ctx.local.values()].sort((a,b)=>b.date-a.date);
        ctx.org.restore();
        draw(ctx);
      } catch { disk=false; }
    }
    if(!navigator.onLine) throw Error('offline');
    for(const file of uploads) {
      if(!valid(ctx)) return;
      message(T('Загружаем ','Жүктелуде ')+file.name);
      try {
        if(!Object.hasOwn(types,extension(file.name)) || !file.size || file.size>20*MB) throw Error();
        const {error}=await ctx.bucket.upload(filePath(ctx.uid,file.name),file,{contentType:'application/octet-stream',cacheControl:'0'});
        if(error) throw error;
      } catch { failed.push(file.name); }
    }
    const {data,error}=await ctx.bucket.list(ctx.uid,{limit:1000,sortBy:{column:'created_at',order:'desc'}});
    if(error) throw error;
    if(!valid(ctx)) return;
    ctx.files=data.filter(f=>f.id).map(f=>({
      id:f.id,name:fileName(f.name), path:ctx.uid+'/'+f.name, size:Number(f.metadata?.size||0),date:Date.parse(f.created_at)
    }));
    ctx.org.snapshot();
    await ctx.org.update();
    if(!valid(ctx))return;
    draw(ctx);
    for(const key of ctx.local.keys()) {
      if(!valid(ctx)) return;
      if(!ctx.files.some(f=>f.path===key)) {
        await stored('readwrite',s=>s.delete(key));
        ctx.local.delete(key);
      }
    }
    if(ctx.trusted && disk) for(const f of ctx.files) {
      if(!valid(ctx)) return;
      if(ctx.local.has(f.path)){
        const cached=ctx.local.get(f.path);
        if(hasCopy(f,ctx.local) && ((!cached.sha256 && !f.sha256) || await inspectCopy(f,cached)==='verified')){
          if(!cached.id)await stored('readwrite',s=>s.put({...cached,id:f.id}));
          continue;
        }
        ctx.local.delete(f.path);
      }
      message(T('Копируем на это устройство: ','Осы құрылғыға көшіріліп жатыр: ')+f.name);
      try {
        const blob=await getFile(ctx,f);
        if(!valid(ctx)) return;
        const row={...f,blob};
        // New copy only. Old records remain untouched; do not invent a historical integrity reference.
        try{row.sha256=await sha256(await blob.arrayBuffer());}catch{/* Readability/size only if unavailable. */}
        if(!valid(ctx))return;
        await stored('readwrite',s=>s.put(row));
        ctx.local.set(f.path,row);
        draw(ctx);
      } catch { disk=false; }
    }
    if(!valid(ctx)) return;
    const info=[];
    if(ctx.files.length>=100 || ctx.files.reduce((n,f)=>n+f.size,0)>80*MB)
      info.push(T('Лимит загрузки достигнут. Удалите ненужные файлы.','Жүктеу шегіне жеттіңіз. Қажетсіз файлдарды өшіріңіз.'));
    if(failed.length) info.push(T('Не загружено. Проверьте формат, размер и место в облаке — ','Жүктелмеді. Пішім мен көлемін тексеріңіз — ')+failed.join(', '));
    if(!disk) info.push(T('Не всё сохранено. Проверьте место на устройстве и нажмите «Обновить».','Барлығы сақталмады. Құрылғы жадын тексеріп, жаңартыңыз.'));
    if(!ctx.files.length) info.push(T('Пока пусто. Загрузите первый файл.','Әзірше бос. Алғашқы файлды жүктеңіз.'));

    if(ctx.trusted && !navigator.serviceWorker?.controller) info.push(T('Дождитесь отметки готовности сайта ниже. Для работы без сети заранее подготовьте отдельный архив .ulab.','Төмендегі сайттың дайындық белгісін күтіңіз. Интернетсіз жұмыс үшін бөлек .ulab мұрағатын алдын ала дайындаңыз.'));
    message(info.join(' '));
  } catch(e) {
    if(valid(ctx)) message((uploads.length?T('Загрузка не подтверждена. ','Жүктеу расталмады. '):'')+
      (e.message==='auth'?T('Для обновления войдите заново с интернетом.','Жаңарту үшін интернетпен қайта кіріңіз.'):
      T('Нет связи с облаком. Чтобы открыть личные файлы, подключитесь к интернету и подтвердите тот же аккаунт.','Бұлтпен байланыс жоқ. Жеке файлдарды ашу үшін интернетке қосылып, сол аккаунтты растаңыз.')));
  } finally {
    if(valid(ctx)) {
      working=false;
      if(ctx.retryOnline){
        ctx.retryOnline=false;
        if(navigator.onLine)return sync(ctx);
      }
      choices(ctx);
      $('Actions').querySelectorAll('button').forEach(b=>b.disabled=false);
      $('Actions').querySelector('button').disabled=!navigator.onLine;
      draw(ctx);
    }
  }
}
function draw(ctx) {
  if(!valid(ctx)) return;
  $('Nearby').dispatchEvent(new Event('files-ready'));
  list.replaceChildren();
  for(const f of ctx.org.render()) {
    const detail=rowState(ctx,f),row=el('div',null,'tf-item'),type=extension(f.name);
    row.dataset.copyState=detail;
    const icon=el('span',type.toUpperCase(),'tf-type '+(Object.hasOwn(types,type)?type:''));
    icon.setAttribute('aria-hidden','true');
    const open=button('',()=>show(ctx,f),'tf-open');
    open.append(el('b',f.name,'tf-filename'),el('small',fileFacts(f,ctx.fileOrdinals),'lf-file-facts'),
      el('small',copyLabel(detail),'lf-short-copy'+(detail==='verified'?' tf-ready':'')));
    const body=el('div',null,'lf-file-summary');
    body.append(open,formatLine(f));
    const actions=el('div',null,'lf-file-actions');
    if(['unchecked','legacy','verified'].includes(detail)){
      open.append(el('small',T('Открыть файл','Файлды ашу'),'lf-open-cue'));
    }else actions.append(nextAction(ctx,f,detail,show,()=>sync(ctx)));
    actions.append(copyDetails(detail,f));
    const del=button(T('Удалить','Өшіру'),async()=>{
      if(working || !valid(ctx) || !f.id || !confirm(T('Сначала снять метку класса и даты, затем удалить файл из облака? Скачанные файлы останутся на диске. ','Алдымен сынып пен күн белгісін, содан кейін файлды бұлттан өшіресіз бе? Бұрын жүктелген файлдар дискіде қалады. ')+f.name)) return;
      working=true;ctx.removing=true;del.disabled=true;
      let labelDone=false,removed=false;
      try {
        // A failed label removal must leave the object available for a normal retry.
        await ctx.org.remove(f);
        if(!valid(ctx))return;
        labelDone=true;
        const {error,data}=await ctx.bucket.remove([f.path]);
        if(error || !data?.length) throw Error();
        removed=true;
      } catch { /* Unknown outcomes are reported separately below. */ }
      finally { ctx.removing=false;if(valid(ctx)){working=false;del.disabled=false;} }
      if(!valid(ctx))return;
      if(!labelDone){
        message(T('Снятие метки не подтверждено. Файл не удаляли. Обновите список и повторите.', 'Белгінің өшірілгені расталмады. Файлды өшіру сұралған жоқ. Тізімді жаңартып, қайталаңыз.'));
        return;
      }
      await sync(ctx);
      if(valid(ctx)&&!removed){
        const detail=T('Метки для этого файла больше нет. Удаление самого файла не подтверждено. Если файл всё ещё виден после обновления, удалите его ещё раз.', 'Бұл файлдың белгісі енді жоқ. Файлдың өшірілгені расталмады. Жаңартқаннан кейін файл әлі көрінсе, оны қайта өшіріңіз.');
        message([detail,$('Status').textContent].filter(Boolean).join(' '));
      }
    },'tf-delete');
    del.disabled=working || !navigator.onLine || !f.id;
    if(!f.id){
      del.title=T('Обновите список через интернет, чтобы подтвердить файл для удаления.','Файлды өшіру үшін интернетке қосылып, тізімді жаңартыңыз.');
      actions.append(el('small',del.title,'lf-format-hint'));
    }
    row.append(icon,body,del,actions,ctx.org.controls(f));
    list.append(row);
  }
}

// Render text only. Never insert document HTML, relationships or macros into the page.
function officeText(bytes,type) {
  let total=0;
  const parts=unzipSync(bytes,{filter:part=>{
    const take=type==='docx'?part.name==='word/document.xml':/^ppt\/slides\/slide\d+\.xml$/.test(part.name);
    if(take && (total+=part.originalSize)>6*MB) throw Error();
    return take;
  }});
  return Object.keys(parts).sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).map(name=>{
    const xml=new DOMParser().parseFromString(strFromU8(parts[name]),'application/xml');
    if(xml.doctype || xml.querySelector('parsererror')) throw Error();
    return Array.from(xml.getElementsByTagNameNS('*','p'),p=>p.textContent.trim()).filter(Boolean).join('\n');
  }).join('\n\n────────\n\n');
}
let view=0;
async function show(ctx,f) {
  const ticket=++view;
  closeViewer();
  $('Name').textContent=f.name;
  $('Body').textContent=T('Открываем…','Ашылуда…');
  $('Download').hidden=true;
  dialog.showModal();
  const live=()=>ticket===view && dialog.open && valid(ctx);
  try {
    const blob=await getFile(ctx,f);
    if(!live()) return;
    const type=extension(f.name);
    ctx.org?.recent(f);
    const mime=Object.hasOwn(types,type)?types[type]:'application/octet-stream';
    url=URL.createObjectURL(blob.slice(0,blob.size,mime));
    const link=$('Download');
    link.download=f.name;
    link.textContent=T('Скачать оригинал','Түпнұсқаны жүктеу');
    link.href=url;
    link.hidden=false;
    const body=$('Body');
    body.replaceChildren();
    if(!['docx','txt'].includes(type))offerBoard(dialog,blob,type,url);
    if(type==='pdf' || mime.startsWith('image/')) {
      const el=document.createElement(type==='pdf'?'iframe':'img');
      el.title=f.name;
      el.src=url;
      body.append(el);
    } else {
      const tip=T('Откройте оригинал в приложении на устройстве.','Түпнұсқаны құрылғыдағы қолданбада ашыңыз.');
      body.textContent=tip;
      if(type==='txt' || type==='docx' || type==='pptx') {
        try {
          const text=type==='txt'?await blob.slice(0,MB).text():officeText(new Uint8Array(await blob.arrayBuffer()),type);
          if(!live() || !text) return;
          const pre=document.createElement('pre');
          pre.textContent=text;
          if(type!=='pptx')offerBoard(dialog,blob,type,url,text);
          body.textContent=type==='txt'?(blob.size>MB?T('Начало файла','Файл басы'):''):T('Текст без оформления. Полная версия в оригинале.','Пішімсіз мәтін. Толық нұсқа түпнұсқада.');
          body.append(pre);
        } catch { /* download remains available */ }
      }
    }
  } catch(e) { if(live()) $('Body').textContent=e?.message==='integrity'
    ?T('Целостность локальной копии не подтверждена. Подключитесь к сети и обновите файл.','Жергілікті көшірменің тұтастығы расталмады. Желіге қосылып, файлды жаңартыңыз.')
    :T('Нет копии на устройстве. Подключитесь к интернету и обновите список.','Құрылғыда көшірме жоқ. Интернетке қосылып, тізімді жаңартыңыз.'); }
}
function deviceMode(){
  document.getElementById('matFiles').classList.toggle('mat-offline',!navigator.onLine);
}
deviceMode();
window.addEventListener('online',()=>{
  deviceMode();
  if(current && working) current.retryOnline=true;
  else if(current) sync(current);
  else if($('Form')) {
    $('Form').querySelector('button').disabled=false;
    message('');
    enabled().then(on=>{const b=root.querySelector('.tf-google'); if(b) b.hidden=!on;});
  }
});
window.addEventListener('offline',()=>{
  deviceMode();
  if(current) sync(current);
  else if($('Form')) {
    $('Form').querySelector('button').disabled=true;
    const b=root.querySelector('.tf-google');
    if(b) b.hidden=true;
  }
});
window.addEventListener('storage',e=>{
  if(e.key===sessionKey && e.newValue && savedSession()?.user?.id!==current?.uid) {
    window.ULPrivate.session.removeItem(sessionKey);
    location.reload();
  }
});
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='visible' && current && !dialog.open) sync(current);
});
mountNearby({
  host:$('Nearby'),
  files:()=>current?[...current.local.values()]:[],
  preview:rows=>{
    const reader=localReader={local:new Map(rows.map(f=>[f.path,f]))};
    return f=>show(reader,f);
  },
  lock:()=>{if(localReader){localReader=null;closeViewer();}}
});
guide($('Nearby'));
receiveShare($('Nearby'));
const control=el('details',null,'lf-remote');
const target=el('div');
control.append(el('summary',T('Пульт для доски','Тақта пульті')),el('p',T('Оба устройства в одной сети Wi-Fi. На ПК подключите пульт, на телефоне считайте QR и покажите ответный код камере ПК. Управление работает в режиме «На доску».','Екі құрылғы бір Wi-Fi желісінде болуы керек. Компьютерде пультті қосып, телефонмен QR оқыңыз. Жауап кодын компьютерге көрсетіңіз. «Тақтаға» режимінде қолданыңыз.')),target);
$('Nearby').after(control);
mountNearby({host:target,remote:key=>{
  if(dialog.classList.contains('lf-show')||document.documentElement.hasAttribute('data-projector')){
    if(current&&!current.trusted)window.ULPrivate.session.setItem('teacher-last-active',String(Date.now()));
    command(key);
  }
},lock:()=>{}});
setInterval(()=>current?.org?.rollover(),30000);
control.id='remote';
function followFileLink(){
  if(location.hash==='#remote'){
    control.open=true;
    control.scrollIntoView({block:'center'});
  }
  if(location.hash==='#tfPanel')$('Title').scrollIntoView({block:'start'});
}
window.addEventListener('hashchange',followFileLink);
const initial=savedSession();
if(initial?.user?.id){enter(initial);followFileLink();}
else {
  finishGoogle().then(result=>{
    if(!result){loginForm();followFileLink();return;}
    const {session,trust}=result;
    (trust?window.ULPrivate.local:window.ULPrivate.session).setItem(sessionKey,JSON.stringify(session));
    enter(session);
    $('Panel').scrollIntoView({block:'center'});
  }).catch(()=>{
    loginForm();
    message(T('Вход Google не завершён. Попробуйте ещё раз.','Google арқылы кіру аяқталмады. Қайталаңыз.'));
  });
}

// Check the actual viewer resources, independent of unrelated tools and optional fonts.
const ready=document.createElement('p');
ready.id='tfReady';
ready.setAttribute('role','status');
document.getElementById('matState').append(ready);
async function checkViewer(){
  try{
    if(!navigator.serviceWorker?.controller) throw Error();
    const page=await (await caches.open('ul-pages')).match('/my');
    const neutral=await (await caches.open('ul-pages')).match('/student-screen.html');
    if(!neutral?.ok||!page || !(await page.text()).includes(new URL(import.meta.url).pathname+new URL(import.meta.url).search)) throw Error();
    const assets=await caches.open('ul-files');
    const urls=[import.meta.url,'./student-screen.js?v=3','../../lesson/projector.js?v=1','./lesson-guide.js?v=13','./lesson-board.js?v=13','./lesson-files.js?v=11','./lesson-zip.js?v=1','../pdfjs/pdf.min.mjs?v=1','../pdfjs/pdf.worker.min.mjs?v=1','./nearby.js?v=7','./local-link.js?v=2','./transfer-vendor.js?v=1','./files-config.js?v=1','./files-store.js?v=1','./files-vendor.js?v=1',
      './files-google.js?v=2','./offline-folder.js?v=2','./shell.js?v=31','../css/teacher-files.css?v=9'];
    const found=await Promise.all(urls.map(u=>assets.match(new URL(u,import.meta.url),{ignoreVary:true})));
    if(found.some(r=>!r?.ok)) throw Error();
    ready.className='tf-ready';
    ready.textContent=T('✓ Сайт готов к работе без сети. Это не подтверждает доступ к личным файлам: для них нужна проверка аккаунта через интернет.','✓ Сайт желісіз жұмысқа дайын. Бұл жеке файлдарға кіру ашық деген сөз емес: олар үшін аккаунтты интернет арқылы растау қажет.');
  } catch {
    ready.className='';
    ready.textContent=T('Для работы без сети оставьте страницу открытой с интернетом до отметки готовности. Если отметка не появилась, обновите страницу.','Офлайн дайындық белгісі шыққанша бетті интернетпен ашық қалдырыңыз. Белгі шықпаса, бетті жаңартыңыз.');
  }
}
navigator.serviceWorker?.addEventListener('message',e=>{
  if(e.data?.type==='ul-offline' && !e.data.status?.busy) checkViewer();
});
navigator.serviceWorker?.addEventListener('controllerchange',checkViewer);
checkViewer();
