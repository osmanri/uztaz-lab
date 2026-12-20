import {zipSync} from './lesson-zip.js?v=1';
export const T=(ru,kk)=>document.documentElement.lang==='kk'?kk:ru;
export function el(tag,text,cls=''){
  const e=document.createElement(tag);
  e.className=cls;
  if(text)e.textContent=text;
  return e;
}
export function action(text,run,cls=''){
  const b=el('button',text,cls);
  b.type='button';b.onclick=run;return b;
}
export function day(offset=0){
  const d=new Date();
  d.setDate(d.getDate()+offset);
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
const normalize=s=>s.toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\d]/gu,'');
export function matches(f,q){
  const text=normalize(f.name)+' '+normalize(f.classroom||'');
  return q.toLowerCase().split(/[^\p{L}\d]+/u).every(word=>{
    if(['класс','сынып'].includes(word))return true;
    if(/^\d+$/.test(word))return (text.match(/\d+/g)||[]).includes(word);
    return text.includes(normalize(word));
  });
}
export function selectFiles(rows,group,query,today=day(),tomorrow=day(1)){
  const filtered=rows.filter(f=>matches(f,query));
  if(group==='recent')return filtered.filter(f=>f.opened).sort((a,b)=>b.opened-a.opened).slice(0,12);
  if(group==='today'||group==='tomorrow')return filtered.filter(f=>f.planned===(group==='today'?today:tomorrow));
  return group.startsWith('class:')?filtered.filter(f=>f.classroom===group.slice(6)):filtered;
}
export async function makeArchive(rows,get){
  const entries=Object.create(null), used=new Set();
  let total=0;
  for(const f of rows){
    const blob=await get(f);
    if(!blob.size || (total+=blob.size)>105*1048576)throw Error();
    const base=f.name.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').replace(/^\.+/,'_');
    let name=base,i=1;
    while(used.has(name.toLowerCase()))name='('+ ++i +') '+base;
    used.add(name.toLowerCase());
    entries[name]=new Uint8Array(await blob.arrayBuffer());
  }
  return new Blob([zipSync(entries,{level:0})],{type:'application/zip'});
}
export function hasCopy(file,local){
  const row=local.get(file.path);
  return !!file.size && row?.blob?.size===file.size && (!row.id || !file.id || row.id===file.id);
}
// A local fingerprint is a reference for later reads, not proof of authorship or a verified cloud signature.
export async function sha256(data){
  const sum=await crypto.subtle.digest('SHA-256',data);
  return Array.from(new Uint8Array(sum),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function inspectCopy(file,row){
  if(!row?.blob)return 'missing';
  if(!file.size || row.blob.size!==file.size || (row.id && file.id && row.id!==file.id))return 'different';
  let data;
  try{data=await row.blob.arrayBuffer();}catch{return 'unreadable';}
  if(data.byteLength!==file.size)return 'different';
  const expected=[file.sha256,row.sha256].filter(x=>x!=null && x!=='');
  if(!expected.length)return 'legacy';
  if(expected.some(v=>typeof v!=='string' || !/^[a-f0-9]{64}$/i.test(v)))return 'unverified';
  try{
    const actual=await sha256(data);
    return expected.every(v=>v.toLowerCase()===actual)?'verified':'corrupt';
  }catch{return 'unverified';}
}
// Compare by storage path. Two uploads may have the same display name. Never write or upgrade legacy rows here.
export async function inspectCopies(rows,local){
  const results=[];
  for(const file of rows){
    const detail=await inspectCopy(file,local.get(file.path));
    results.push({file,detail,available:detail==='verified'||detail==='legacy'});
  }
  return results;
}
function copyHint(detail){
  switch(detail){
    case 'unchecked':return T('Размер и версия совпадают. Содержимое ещё не проверялось.','Көлемі мен нұсқасы сәйкес. Мазмұны әлі тексерілмеді.');
    case 'verified':return T('Копия: размер и SHA-256 совпадают.','Көшірме: көлемі мен SHA-256 сәйкес.');
    case 'legacy':return T('Копия читается, размер совпадает. SHA-256 не сохранена: содержимое не сверено.','Көшірме оқылады, көлемі сәйкес. SHA-256 сақталмаған: мазмұны салыстырылмады.');
    case 'corrupt':return T('Копия повреждена: SHA-256 не совпадает.','Көшірме бүлінген: SHA-256 сәйкес емес.');
    case 'different':return T('Копия отличается по версии или размеру.','Көшірменің нұсқасы не көлемі сәйкес емес.');
    case 'unreadable':return T('Копия не читается.','Көшірме оқылмайды.');
    case 'unverified':return T('Не удалось сверить контрольную сумму.','Бақылау сомасын тексеру мүмкін болмады.');
    default:return T('Нет локальной копии на устройстве.','Осы құрылғыда жергілікті көшірме жоқ.');
  }
}
export async function verify(rows,local){
  return (await inspectCopies(rows,local)).filter(item=>!item.available).map(item=>item.file.name);
}
function displayHint(name){
  switch(name.split('.').pop().toLowerCase()){
    case 'docx':return T('На доске только текст без оформления. Для полной версии скачайте оригинал.','Тақтада тек пішімсіз мәтін көрсетіледі. Толық нұсқа үшін түпнұсқаны жүктеңіз.');
    case 'pptx':return T('Упрощённые слайды. Для точного оформления откройте оригинал в приложении.','Слайдтар жеңілдетіліп көрсетіледі. Бастапқы пішімін көру үшін түпнұсқаны қолданбада ашыңыз.');
    case 'txt':return T('На доске текст до 1 МБ','Тақтада 1 МБ дейінгі мәтін');
    case 'pdf':case 'png':case 'jpg':case 'jpeg':case 'webp':
      return T('Формат поддерживается на доске','Бұл пішімді тақтада көрсетуге болады');
    default:return T('Скачайте оригинал и откройте в приложении','Түпнұсқаны жүктеп алып, қолданбада ашыңыз');
  }
}
// Display-only: never recalculate or persist a fingerprint while drawing a row.
export function rowState(ctx,file){
  return ctx.copyChecks?.get(file.path)?.detail ??
    (!ctx.local.has(file.path)?'missing':hasCopy(file,ctx.local)?'unchecked':'different');
}
const isUsable=s=>['unchecked','legacy','verified'].includes(s);
const priority=s=>s==='missing'?0:isUsable(s)?2:1;
function byReadiness(a,b,aState,bState,today,tomorrow){
  const delta=priority(aState)-priority(bState);
  if(delta||aState!=='missing'||bState!=='missing')return delta;
  const when=f=>f.planned===today?0:f.planned===tomorrow?1:2;
  return when(a)-when(b);
}
export function copyLabel(s){
  const text={missing:['Нет локальной копии','Жергілікті көшірме жоқ'],unchecked:['Есть копия · ещё не проверена','Көшірме бар · әлі тексерілмеген'],
    verified:['Копия проверена','Көшірме тексерілді'],legacy:['Копия читается · без проверки содержимого','Көшірме оқылады · мазмұны тексерілмеген'],
    corrupt:['Копия повреждена','Көшірме бүлінген'],different:['Копия отличается','Көшірме сәйкес емес'],
    unreadable:['Копия не читается','Көшірме оқылмайды'],unverified:['Копия не подтверждена','Көшірме расталмады']};
  return T(...text[s]);
}
function nameOrdinals(files){
  const groups=new Map(),ordinals=new Map();
  for(const f of files){
    const key=f.name.normalize('NFC').toLowerCase();
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(f.path);
  }
  for(const paths of groups.values())if(paths.length>1){
    paths.sort().forEach((path,i)=>ordinals.set(path,(i+1)+'/'+paths.length));
  }
  return ordinals;
}
export function fileFacts(file,ordinals){
  const type=file.name.includes('.')?file.name.split('.').pop().toUpperCase():'';
  const bytes=file.size,fmt=new Intl.NumberFormat(document.documentElement.lang==='kk'?'kk-KZ':'ru-KZ',{maximumFractionDigits:1});
  const size=!Number.isFinite(bytes)?T('Размер неизвестен','Көлемі белгісіз'):bytes<1024?fmt.format(bytes)+' Б':
    bytes<1048576?fmt.format(bytes/1024)+' КБ':fmt.format(bytes/1048576)+' МБ';
  const ordinal=ordinals.get(file.path);
  return [type||T('Файл','Файл'),size,...(ordinal?[T('Одноимённый файл ','Аттас файл ')+ordinal]:[])].join(' · ');
}
export function formatLine(file){return el('span',T('Показ по формату: ','Пішім бойынша көрсету: ')+displayHint(file.name),'lf-format-hint');}
export function copyDetails(detail,file){
  const box=el('details',null,'lf-copy-details');
  box.append(el('summary',T('Как проверена копия','Көшірме қалай тексерілді')),el('span',copyHint(detail),'lf-copy-state'));
  if(Number.isSafeInteger(file.size))box.append(el('span',T('Точный размер: ','Нақты көлемі: ')+file.size+T(' байт',' байт')));
  return box;
}
export function nextAction(ctx,file,detail,show,refresh){
  if(isUsable(detail))return action(T('Открыть файл','Файлды ашу'),()=>show(ctx,file),'lf-next');
  if(!navigator.onLine){const link=el('a',T('Принять с телефона','Телефоннан қабылдау'),'tf-main lf-next');link.href='#receive';return link;}
  return ctx.trusted?action(T('Обновить файлы','Файлдарды жаңарту'),refresh,'lf-next'):
    action(T('Открыть из облака','Бұлттан ашу'),()=>show(ctx,file),'lf-next');
}
export function organizer(ctx,{draw,show,get,stored,valid,viewer,working,refresh}){
  const root=document.getElementById('tfPanel'),search=document.getElementById('tfSearch');
  const filters=el('div',null,'lf-row'),ops=el('div',null,'lf-row'),status=el('div',null,'lf-result');
  status.setAttribute('role','status');
  search.placeholder=T('Поиск по названию и классу · дроби 5А','Атауы мен сыныбы бойынша · бөлшек 5А');
  root.append(filters,ops,status);
  let group='',rows=[],version=0;
  ctx.copyChecks=new Map(); // transient results only; reset when the list is synchronized
  const availableHere=f=>ctx.copyChecks.get(f.path)?.available ?? hasCopy(f,ctx.local);
  const cache=ctx.trusted?window.ULPrivate.local:window.ULPrivate.session,key='lessons:'+ctx.uid;
  let labels={};
  try{
    labels=JSON.parse(cache.getItem(key))||{};
    if(ctx.trusted && window.ULPrivate.session.getItem(key)){
      Object.assign(labels,JSON.parse(window.ULPrivate.session.getItem(key)));
      cache.setItem(key,JSON.stringify(labels));
      window.ULPrivate.session.removeItem(key);
    }
  }catch{}
  const store=()=>{try{cache.setItem(key,JSON.stringify(labels));}catch{status.textContent=T('Метки не сохранены на устройстве','Белгілер құрылғыға сақталмады');}};
  function snapshot(){
    if(!ctx.trusted)return;
    labels.index=ctx.files.map(({path,name,id,date,size})=>({path,name,id,date,size}));
    for(const path of Object.keys(labels)){
      if(path!=='index'&&!ctx.files.some(f=>f.path===path))delete labels[path];
    }
    store();
  }
  function restore(){
    if(!ctx.trusted||!Array.isArray(labels.index))return;
    for(const f of labels.index){
      if(!f.path.startsWith(ctx.uid+'/'))continue;
      // Prefer the last cloud index to a partial or superseded local copy.
      const index=ctx.files.findIndex(file=>file.path===f.path);
      if(index<0)ctx.files.push({...f});
      else if(!hasCopy(f,ctx.local))ctx.files[index]={...f};
      else if(f.sha256)ctx.files[index]={...ctx.files[index],sha256:f.sha256};
    }
  }
  const table=()=>ctx.client.from('lesson_labels');
  function apply(){
    for(const f of ctx.files){
      const l=labels[f.path]||{};
      f.classroom=l.classroom||'';f.opened=l.opened;f.planned=l.planned;
    }
  }
  async function update(){
    if(!valid(ctx))return;
    const {data,error}=await table().select('file_id,planned,classroom').eq('user_id',ctx.uid);
    if(!valid(ctx))return;
    if(error){status.textContent=T('Не удалось обновить папки. Повторите обновление.','Қалталар жаңартылмады. Қайталап көріңіз.');return;}
    const remote=new Map(data.map(l=>[l.file_id,l]));
    for(const f of ctx.files){
      const l=labels[f.path]||{},r=remote.get(f.id);
      if(!l.pending)labels[f.path]={opened:l.opened,planned:r?.planned,classroom:r?.classroom};
    }
    store();apply();await flush();
  }
  let saving=false;
  async function flush(){
    if(!valid(ctx)||saving||ctx.removing)return;
    saving=true;
    try{
      for(const f of ctx.files){
        const l=labels[f.path];
        if(!l?.pending||!valid(ctx))continue;
        if(!navigator.onLine||!f.id)throw Error();
        const {error}=await table().upsert({user_id:ctx.uid,file_id:f.id,planned:l.planned||null,classroom:l.classroom||''});
        if(error)throw error;
        if(!valid(ctx))return;
        if(l===labels[f.path]){delete l.pending;store();}
      }
      if(ctx.files.some(f=>labels[f.path]?.pending))queueMicrotask(flush);
    }catch{status.textContent=T('Отметки пока только здесь. С интернетом нажмите «Обновить».','Белгілер осы жерде ғана. Интернетке қосылып, «Жаңарту» түймесін басыңыз.');}
    finally{saving=false;}
  }
  function change(f,patch){
    if(!valid(ctx)||ctx.removing)return;
    labels[f.path]={...labels[f.path],...patch,pending:true};
    store();status.replaceChildren();draw(ctx);flush();
  }
  function controls(f){
    const bar=el('div',null,'lf-edit');
    const marked=f.planned===day(1);
    const plan=action(marked?T('✓ На завтра','✓ Ертеңге'):T('+ На завтра','+ Ертеңге'),()=>change(f,{planned:marked?null:day(1)}));
    plan.setAttribute('aria-pressed',marked);
    const grade=action(f.classroom||T('+ Класс','+ Сынып'),()=>{
      const input=el('input');input.maxLength=24;input.placeholder='5А';input.value=f.classroom;
      input.setAttribute('aria-label',T('Класс','Сынып'));
      const save=()=>change(f,{classroom:input.value.trim().toUpperCase().slice(0,24)});
      input.onkeydown=e=>{if(e.key==='Enter')save();if(e.key==='Escape')draw(ctx);};
      bar.replaceChildren(input,action(T('Сохранить','Сақтау'),save),action('×',()=>draw(ctx)));
      input.focus();
    });
    grade.title=T('Изменить класс. Очистите поле, чтобы убрать отметку.','Сыныпты өзгерту. Белгіні өшіру үшін өрісті тазалаңыз.');
    bar.append(grade,plan);
    if(f.planned===day())bar.append(action(T('Сегодня ×','Бүгін ×'),()=>change(f,{planned:null})));
    return bar;
  }
  let renderedDate=day();
  function render(){
    renderedDate=day();
    if(status.querySelector(".lf-checklist"))status.replaceChildren();
    version++;apply();filters.replaceChildren();ops.replaceChildren();
    ctx.fileOrdinals=nameOrdinals(ctx.files);
    rows=selectFiles(ctx.files,group,search.value);
    const available=ctx.files.filter(availableHere);
    if(group==='offline')rows=selectFiles(available,'',search.value);
    const today=renderedDate,tomorrow=day(1);
    if(group!=='recent')rows.sort((a,b)=>byReadiness(a,b,rowState(ctx,a),rowState(ctx,b),today,tomorrow));
    const groups=[['',T('Все','Барлығы')],['today',T('Сегодня','Бүгін')],['tomorrow',T('На завтра','Ертеңге')],['recent',T('Недавние','Соңғылар')]];
    if(ctx.trusted && (group==='offline' || available.length<ctx.files.length)){
      groups.splice(1,0,['offline',T('Копии на устройстве','Құрылғыдағы көшірмелер')+' · '+available.length]);
    }
    for(const c of new Set(ctx.files.map(f=>f.classroom).filter(Boolean)))groups.push(['class:'+c,c]);
    for(const [value,name] of groups){
      const b=action(name,()=>{group=value;search.value='';status.replaceChildren();draw(ctx);});
      const icon=({'':'folder',offline:'download',recent:'history',tomorrow:'calendar-plus',today:'sun'})[value]||'users';
      b.prepend(el('i',null,'fa fa-'+icon));
      b.setAttribute('aria-pressed',group===value);filters.append(b);
    }
    if(!ctx.files.length){filters.replaceChildren();return rows;}
    if(!rows.length && group==='offline' && !available.length){
      const empty=el('div',null,'mat-copies');
      empty.append(el('strong',T('На этом устройстве','Осы құрылғыда')+' · 0 / '+ctx.files.length));
      if(navigator.onLine){
        const retry=action(T('Обновить файлы','Файлдарды жаңарту'),refresh,'tf-main');
        retry.disabled=working();
        empty.append(el('span',T('Нажмите «Обновить» и дождитесь копирования. Для урока без сети подготовьте отдельный архив .ulab.','«Жаңарту» түймесін басып, көшірілгенін күтіңіз. Интернетсіз сабақ үшін бөлек .ulab мұрағатын дайындаңыз.')),retry);
      }else{
        const link=el('a',T('Принять с телефона','Телефоннан қабылдау'),'tf-main');
        link.href='#receive';
        empty.append(el('span',T('Облако недоступно. Передайте файл с телефона или обновите файлы после подключения.','Бұлтқа байланыс жоқ. Файлды телефоннан жіберіңіз немесе интернетке қосылғанда жаңартыңыз.')),link);
      }
      const names=el('details');
      names.append(el('summary',T('Каких файлов нет на устройстве','Құрылғыда жоқ файлдар')));
      const files=el('ul');
      for(const file of ctx.files)files.append(el('li',file.name));
      names.append(files);
      empty.append(names);
      ops.append(empty);
      return rows;
    }
    if(!rows.length){ops.textContent=T('Здесь пока нет файлов. Выберите «Все» или измените поиск.','Файлдар жоқ. «Барлығы» бөлімін таңдаңыз немесе іздеуді өзгертіңіз.');return rows;}

    // The offline filter hides missing documents, but they still matter for preparation.
    const offlineView=group==='offline';
    const scope=offlineView?ctx.files:rows;
    const pending=scope.filter(f=>!availableHere(f));
    const coverage=(scope.length-pending.length)+' / '+scope.length;
    const copies=el('div',null,'mat-copies');
    copies.append(el('i',null,'fa fa-'+(pending.length?'cloud':'download')),
      el('strong',T('На этом устройстве','Осы құрылғыда')+' · '+coverage));
    if(pending.length){
      const details=el('details');
      details.append(el('summary',T('Без копии на устройстве','Құрылғыда көшірмесі жоқ')+' · '+pending.length));
      const names=el('ul');
      for(const file of pending)names.append(el('li',file.name));
      details.append(names,el('p',ctx.trusted
        ? T('При подключении к интернету нажмите «Обновить».','Интернетке қосылғанда «Жаңарту» түймесін басыңыз.')
        : T('На общем ПК скачайте нужные файлы с интернетом.','Ортақ компьютерде қажетті файлдарды интернет арқылы жүктеңіз.')));
      copies.append(details);
    }
    if(pending.length && !navigator.onLine){
      const receive=el('a',T('Принять с телефона','Телефоннан қабылдау'));
      receive.href='#receive';
      copies.append(el('span',T('Если файл есть на телефоне, передайте его на этот ПК.','Файл телефонда болса, оны осы компьютерге жіберіңіз.')),receive);
    }
    ops.append(copies);
    const check=action(T('Проверить готовность','Дайындықты тексеру'),async()=>{
      const v=version;
      if(working()){status.textContent=T('Дождитесь обновления файлов.','Файлдардың жаңаруын күтіңіз.');return;}
      status.textContent=T('Проверяем копии…','Көшірмелер тексерілуде…');
      let local=new Map();
      try{
        if(ctx.trusted){
          const prefix=ctx.uid+'/';
          local=new Map((await stored('readonly',s=>s.getAll(IDBKeyRange.bound(prefix,prefix+'\uffff')))).map(f=>[f.path,f]));
        }
        await viewer();
        const results=await inspectCopies(rows,local);
        if(!valid(ctx)||v!==version)return;
        for(const result of results)ctx.copyChecks.set(result.file.path,result);
        draw(ctx); // regular list and filter must not continue to mark a damaged copy as ready
        const site=document.getElementById('tfReady').classList.contains('tf-ready');
        status.replaceChildren(el('p',site?T('✓ Сайт доступен без сети. Личные файлы требуют проверки аккаунта через интернет.','✓ Сайт желісіз ашылады. Жеке файлдар үшін аккаунтты интернет арқылы растау қажет.'):T('Оставьте сайт открытым с интернетом до готовности.','Дайын болғанша сайтты интернетпен ашық қалдырыңыз.')));
        if(results.length<ctx.files.length){
          status.append(el('p',T('Проверены только файлы в списке','Тек тізімдегі файлдар тексерілді')+' · '+results.length+' / '+ctx.files.length));
        }
        const missing=results.filter(item=>!item.available);
        const saved=results.filter(item=>item.available);
        status.append(el('strong',T('Копии в этом браузере','Осы браузердегі көшірмелер')+' · '+saved.length+' / '+results.length));
        const list=el('ul',null,'lf-checklist');
        for(const {file,detail} of [...results].sort((a,b)=>byReadiness(a.file,b.file,a.detail,b.detail,today,tomorrow))){
          const row=el('li');row.dataset.copyState=detail;
          const summary=el('div',null,'lf-file-summary');
          summary.append(el('b',file.name),el('span',fileFacts(file,ctx.fileOrdinals),'lf-file-facts'),el('span',copyLabel(detail),'lf-short-copy'),formatLine(file));
          row.append(summary,nextAction(ctx,file,detail,show,refresh),copyDetails(detail,file));
          list.append(row);
        }
        status.append(list);
        if(!missing.length && site){
          status.append(action(T('Начать урок','Сабақты бастау'),()=>show(ctx,results[0].file),'tf-main'));
        }
      }catch{if(!valid(ctx)||v!==version)return;status.textContent=T('Проверка не завершена. Проверьте доступ к хранилищу.','Тексеру аяқталмады. Сақтау орнын тексеріңіз.');}
    },'tf-main');
    const zip=action(T('Скачать ZIP','ZIP жүктеу')+' · '+rows.length,async()=>{
      zip.disabled=true;
      try{
        const blob=await makeArchive(rows,f=>get(ctx,f));
        if(!valid(ctx))return;
        const a=el('a');a.href=URL.createObjectURL(blob);a.download='Ustaz-Lab-'+day()+'.zip';a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),60000);
        status.textContent=T('ZIP без пароля. На общем ПК удалите скачанные файлы после урока.','ZIP құпиясөзсіз. Ортақ компьютерден жүктелген файлдарды өшіріңіз.');
      }catch{status.textContent=T('Архив не создан. Проверьте связь и доступность файлов.','Мұрағат жасалмады. Байланысты тексеріңіз.');}
      finally{zip.disabled=false;}
    });
    check.prepend(el('i',null,'fa fa-check-circle'));
    zip.prepend(el('i',null,'fa fa-file-archive'));
    zip.classList.add('lf-zip');
    ops.append(check);
    if(offlineView || !pending.length || navigator.onLine)ops.append(zip);
    return rows;
  }
  search.oninput=()=>{status.replaceChildren();draw(ctx);};
  return {render,controls,update,restore,snapshot,
    rollover(){if(day()!==renderedDate&&!document.activeElement?.closest('.lf-edit')){status.replaceChildren();draw(ctx);}},clear:()=>{ctx.copyChecks.clear();status.replaceChildren();},forget:()=>cache.removeItem(key),
    recent(f){(labels[f.path]??={}).opened=Date.now();store();},
    async remove(f){
      if(!valid(ctx)||!f.id||saving)throw Error('label-not-ready');
      const {error}=await table().delete().eq('user_id',ctx.uid).eq('file_id',f.id);
      if(error||!valid(ctx))throw Error('label-not-confirmed');
      delete labels[f.path];store();apply();
    }
  };
}
