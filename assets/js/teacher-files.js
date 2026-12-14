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
  current=null;
  working=false;
  closeViewer();
  loginForm();
});
const newAuth = () => createClient(endpoint,anon,{auth:{
  autoRefreshToken:false, persistSession:false, detectSessionInUrl:false
}}).auth;
function loginForm(register=false) {
  list.replaceChildren();
  message('');
  root.innerHTML=`
    <p>${T('Загрузите файлы с телефона и откройте их на компьютере. Для первого входа нужен интернет.','Телефоннан файлдарды жүктеп, компьютерден ашыңыз. Алғашқы кіруге интернет қажет.')}</p>
    <form id="tfForm">
      <label>${T('Логин','Логин')}<input id="tfLogin" autocomplete="username" required maxlength="32" autocapitalize="none" placeholder="aigul_7a"></label>
      <label>${T('Пароль','Құпиясөз')}<input id="tfPass" required type="password" autocomplete="${register?'new':'current'}-password"></label>
      ${register?`<label>${T('Повторите пароль','Құпиясөзді қайталаңыз')}<input id="tfRepeat" required type="password" autocomplete="new-password"></label>`:''}
      <button class="tf-main" type="submit">${register?T('Создать аккаунт','Тіркелу'):T('Войти','Кіру')}</button>
      <label class="tf-check"><input type="checkbox" id="tfTrust">${T('Это моё устройство. Запомнить вход и сохранять файлы без интернета','Бұл менің құрылғым. Кіруді есте сақтау және файлдарды офлайн сақтау')}</label>
    </form>
    <p>${register?T('Логин — 4–32 символа, латиница, цифры, _ или -. Пароль от 10 символов. Запишите его в надёжном месте, восстановления по почте пока нет.','Логин 4–32 таңба, латын әріптері, сандар, _ немесе -. Құпиясөз кемінде 10 таңба. Оны сақтаңыз, пошта арқылы қалпына келтіру әзірге жоқ.'):T('На школьном ПК оставьте галочку пустой и выйдите после урока. Код Pro вводится отдельно.','Мектеп компьютерінде белгі қоймаңыз, сабақтан кейін шығыңыз. Pro коды бөлек енгізіледі.')}</p>`;
  if(register) {
    const policy=document.createElement('a');
    policy.href='/home/privacy-policy';
    policy.textContent=T('Хранение файлов · Supabase, Германия. Политика конфиденциальности','Файлдарды сақтау · Supabase, Германия. Құпиялық саясаты');
    policy.style.display='block';
    policy.style.marginBottom='12px';
    root.append(policy);
  }
  root.append(button(register?T('Уже есть аккаунт','Аккаунтым бар'):T('Создать аккаунт','Тіркелу'),()=>loginForm(!register)));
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
      (trust?localStorage:sessionStorage).setItem(sessionKey,JSON.stringify(data.session));
      if(trust) navigator.storage?.persist?.().catch(()=>{});
      enter(data.session);
    } catch { message(T('Не удалось подключиться. Проверьте интернет и повторите вход.','Қосылу мүмкін болмады. Интернетті тексеріп, қайта кіріңіз.')); }
    finally { controls.forEach(el=>el.disabled=false); }
  };
}
function valid(ctx) {
  return current===ctx && savedSession()?.user?.id===ctx.uid;
}
function enter(session) {
  const uid=session.user.id;
  const ctx=current={uid, files:[], local:new Map(), trusted:personal()};
  // A cached session identifies the local folder even when token renewal is offline.
  async function access() {
    if(!valid(ctx)) throw Error();
    const s=savedSession();
    if(s.expires_at>Date.now()/1000+60) return s.access_token;
    const {data,error}=await newAuth().refreshSession(s);
    if(error || !valid(ctx)) throw Error('auth');
    (ctx.trusted?localStorage:sessionStorage).setItem(sessionKey,JSON.stringify(data.session));
    return data.session.access_token;
  }
  const client=createClient(endpoint,anon,{accessToken:()=>navigator.locks?
    navigator.locks.request('teacher-auth',access):access()});
  ctx.bucket=client.storage.from('teacher-files');
  root.innerHTML=`<div class="tf-row"><strong id="tfUser"></strong></div>
    <p>${ctx.trusted?T('Личное устройство · файлы сохраняются автоматически. Выход уберёт офлайн-копии.','Жеке құрылғы · файлдар автоматты сақталады. Шыққанда офлайн көшірмелер өшеді.'):T('Временный вход · файлы доступны с интернетом. На общем ПК не сохраняйте файлы и выйдите после урока.','Уақытша кіру · интернет керек. Ортақ компьютерде файлдарды сақтамаңыз және сабақтан кейін шығыңыз.')}</p>
    <div class="tf-row" id="tfActions"><input type="file" multiple hidden id="tfPick" accept="${Object.keys(types).map(x=>'.'+x).join(',')}"></div>
    <p>${T('PDF, Word, PowerPoint, Excel, TXT, JPG, PNG, WebP · до 20 МБ каждый. Не загружайте личные данные учеников.','PDF, Word, PowerPoint, Excel, TXT, JPG, PNG, WebP · әрқайсысы 20 МБ дейін. Оқушылардың жеке деректерін жүктемеңіз.')}</p>
    <input type="search" id="tfSearch" placeholder="${T('Найти по имени файла','Атауы бойынша іздеу')}" aria-label="${T('Поиск файлов','Файл іздеу')}">`;
  $('User').textContent=session.user.email.split('@')[0];
  $('User').after(button(T('Выйти','Шығу'),()=>window.ULFilesExit()));
  $('Actions').append(button(T('↑ Загрузить файлы','↑ Файл жүктеу'),()=>$('Pick').click(),'tf-main'),button(T('↻ Обновить','↻ Жаңарту'),()=>sync(ctx)));
  if(!ctx.trusted) $('Actions').append(button(T('Сохранить без интернета','Офлайн сақтау'),()=>{
    if(!valid(ctx) || working || !confirm(T('Это личное устройство? Вход и файлы сохранятся в этом браузере до выхода.','Бұл жеке құрылғы ма? Шыққанға дейін кіру деректері мен файлдар осы браузерде қалады.'))) return;
    try {
      const active=savedSession();
      localStorage.setItem(sessionKey,JSON.stringify(active));
      sessionStorage.removeItem(sessionKey);
      navigator.storage?.persist?.().catch(()=>{});
      enter(active);
    } catch { message(T('Браузер не разрешает сохранение.','Браузер сақтауға рұқсат бермейді.')); }
  }));
  $('Search').oninput=()=>draw(ctx);
  $('Pick').onchange=()=>{
    const files=Array.from($('Pick').files);
    $('Pick').value='';
    sync(ctx,files);
  };
  sync(ctx);
}

async function getFile(ctx,f) {
  if(ctx.local.has(f.path)) return ctx.local.get(f.path).blob;
  const {data,error}=await ctx.bucket.download(f.path);
  if(error || !valid(ctx) || (f.size && data.size!==f.size)) throw Error('download');
  return data;
}
async function sync(ctx, uploads=[]) {
  if(!valid(ctx) || working) return;
  working=true;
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
      name:fileName(f.name), path:ctx.uid+'/'+f.name, size:Number(f.metadata?.size||0),date:Date.parse(f.created_at)
    }));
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
      if(ctx.local.has(f.path)) continue;
      message(T('Сохраняем без интернета · ','Офлайн сақталуда · ')+f.name);
      try {
        const blob=await getFile(ctx,f);
        if(!valid(ctx)) return;
        const row={...f,blob};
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
    else if(ctx.trusted) info.push(T('На устройстве · ','Құрылғыда · ')+ctx.local.size+' / '+ctx.files.length);
    if(ctx.trusted && !navigator.serviceWorker?.controller) info.push(T('Перед отключением сети дождитесь готовности сайта ниже.','Желіні ажыратпас бұрын төмендегі дайындықты күтіңіз.'));
    message(info.join(' '));
  } catch(e) {
    if(valid(ctx)) message((uploads.length?T('Загрузка не подтверждена. ','Жүктеу расталмады. '):'')+
      (e.message==='auth'?T('Для обновления войдите заново с интернетом.','Жаңарту үшін интернетпен қайта кіріңіз.'):
      T('Нет связи с облаком. Доступны только сохранённые файлы.','Бұлтпен байланыс жоқ. Тек сақталған файлдар қолжетімді.')));
  } finally {
    if(valid(ctx)) {
      working=false;
      $('Actions').querySelectorAll('button').forEach(b=>b.disabled=false);
      $('Actions').querySelector('button').disabled=!navigator.onLine;
      draw(ctx);
    }
  }
}
function draw(ctx) {
  if(!valid(ctx)) return;
  list.replaceChildren();
  const q=$('Search').value.toLowerCase().trim();
  for(const f of ctx.files.filter(f=>f.name.toLowerCase().includes(q))) {
    const local=ctx.local.has(f.path);
    const row=document.createElement('div');
    row.className='tf-item';
    const type=extension(f.name);
    const icon=document.createElement('span');
    icon.className='tf-type '+(Object.hasOwn(types,type)?type:'');
    icon.textContent=type.toUpperCase();
    const open=button(f.name,()=>show(ctx,f),'tf-open');
    const meta=document.createElement('small');
    meta.textContent=(local?T('✓ Без интернета','✓ Офлайн'):T('В облаке','Бұлтта'))+' · '+Math.ceil(f.size/1024)+' КБ · '+new Date(f.date).toLocaleDateString('ru');
    if(local) meta.className='tf-ready';
    open.append(meta);
    const del=button(T('Удалить','Өшіру'),async()=>{
      if(working || !confirm(T('Удалить из облака и с устройств при обновлении? ','Бұлттан және жаңарту кезінде құрылғылардан өшірілсін бе? ')+f.name)) return;
      del.disabled=true;
      try {
        const {error,data}=await ctx.bucket.remove([f.path]);
        if(error || !data?.length) throw Error();
        await sync(ctx);
      } catch { if(valid(ctx)) message(T('Удаление не подтверждено. Обновите список.','Өшіру расталмады. Тізімді жаңартыңыз.')); }
      finally { del.disabled=false; }
    },'tf-delete');
    del.disabled=working || !navigator.onLine;
    row.append(icon,open,del);
    list.append(row);
  }
  if(q && !list.children.length) list.textContent=T('Ничего не найдено','Ештеңе табылмады');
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
    const mime=Object.hasOwn(types,type)?types[type]:'application/octet-stream';
    url=URL.createObjectURL(blob.slice(0,blob.size,mime));
    const link=$('Download');
    link.download=f.name;
    link.textContent=T('Скачать оригинал','Түпнұсқаны жүктеу');
    link.href=url;
    link.hidden=false;
    const body=$('Body');
    body.replaceChildren();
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
          body.textContent=type==='txt'?(blob.size>MB?T('Начало файла','Файл басы'):''):T('Текст без оформления. Полная версия в оригинале.','Пішімсіз мәтін. Толық нұсқа түпнұсқада.');
          body.append(pre);
        } catch { /* download remains available */ }
      }
    }
  } catch { if(live()) $('Body').textContent=T('Нет копии на устройстве. Подключитесь к интернету и обновите список.','Құрылғыда көшірме жоқ. Интернетке қосылып, тізімді жаңартыңыз.'); }
}
window.addEventListener('online',()=>{ if(current) sync(current); });
window.addEventListener('offline',()=>{ if(current) sync(current); });
window.addEventListener('storage',e=>{
  if(e.key===sessionKey && e.newValue && savedSession()?.user?.id!==current?.uid) {
    sessionStorage.removeItem(sessionKey);
    location.reload();
  }
});
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='visible' && current && !dialog.open) sync(current);
});
const initial=savedSession();
if(initial?.user?.id) enter(initial);
else loginForm();
