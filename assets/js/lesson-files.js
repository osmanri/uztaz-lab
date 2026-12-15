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
// Compare by storage path. Two uploads may have the same display name.
export async function inspectCopies(rows,local){
  const results=[];
  for(const file of rows){
    let available=false;
    if(hasCopy(file,local)){
      try{
        const data=await local.get(file.path).blob.arrayBuffer();
        available=data.byteLength===file.size;
      }catch{ /* A file can disappear while this page is open. */ }
    }
    results.push({file,available});
  }
  return results;
}
export async function verify(rows,local){
  return (await inspectCopies(rows,local)).filter(item=>!item.available).map(item=>item.file.name);
}
function displayHint(name){
  switch(name.split('.').pop().toLowerCase()){
    case 'docx':return T('На доске только текст без оформления','Тақтада тек пішімсіз мәтін');
    case 'pptx':return T('Упрощённые слайды. Проверьте вёрстку','Жеңілдетілген слайдтар. Пішімін тексеріңіз');
    case 'txt':return T('На доске текст до 1 МБ','Тақтада 1 МБ дейінгі мәтін');
    case 'pdf':case 'png':case 'jpg':case 'jpeg':case 'webp':
      return T('Формат поддерживается на доске','Бұл пішімді тақтада көрсетуге болады');
    default:return T('Скачайте оригинал и откройте в приложении','Түпнұсқаны жүктеп алып, қолданбада ашыңыз');
  }
}
export function organizer(ctx,{draw,show,get,stored,valid,viewer,working,refresh}){
  const root=document.getElementById('tfPanel'),search=document.getElementById('tfSearch');
  const filters=el('div',null,'lf-row'),ops=el('div',null,'lf-row'),status=el('div',null,'lf-result');
  status.setAttribute('role','status');
  search.placeholder=T('Поиск по названию и классу · дроби 5А','Атауы мен сыныбы бойынша · бөлшек 5А');
  root.append(filters,ops,status);
  let group='',rows=[],version=0;
  const cache=ctx.trusted?localStorage:sessionStorage,key='lessons:'+ctx.uid;
  let labels={};
  try{
    labels=JSON.parse(cache.getItem(key))||{};
    if(ctx.trusted && sessionStorage.getItem(key)){
      Object.assign(labels,JSON.parse(sessionStorage.getItem(key)));
      cache.setItem(key,JSON.stringify(labels));
      sessionStorage.removeItem(key);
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
    if(!valid(ctx)||saving)return;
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
    rows=selectFiles(ctx.files,group,search.value);
    const available=ctx.files.filter(f=>hasCopy(f,ctx.local));
    if(group==='offline')rows=selectFiles(available,'',search.value);
    const groups=[['',T('Все','Барлығы')],['today',T('Сегодня','Бүгін')],['tomorrow',T('На завтра','Ертеңге')],['recent',T('Недавние','Соңғылар')]];
    if(ctx.trusted && (group==='offline' || available.length<ctx.files.length)){
      groups.splice(1,0,['offline',T('Без интернета','Офлайн')+' · '+available.length]);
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
        empty.append(el('span',T('Для работы без сети дождитесь загрузки копий.','Офлайн жұмыс үшін көшірмелер жүктелгенше күтіңіз.')),retry);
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
    const pending=scope.filter(f=>!hasCopy(f,ctx.local));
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
        if(ctx.trusted)local=new Map((await stored('readonly',s=>s.getAll())).map(f=>[f.path,f]));
        await viewer();
        const results=await inspectCopies(rows,local);
        if(!valid(ctx)||v!==version)return;
        const site=document.getElementById('tfReady').classList.contains('tf-ready');
        status.replaceChildren(el('p',site?T('✓ Сайт доступен без сети','✓ Сайт желісіз ашылады'):T('Оставьте сайт открытым с интернетом до готовности.','Дайын болғанша сайтты интернетпен ашық қалдырыңыз.')));
        if(rows.length<ctx.files.length){
          status.append(el('p',T('Проверены только файлы в списке','Тек тізімдегі файлдар тексерілді')+' · '+rows.length+' / '+ctx.files.length));
        }
        const missing=results.filter(item=>!item.available);
        const saved=results.filter(item=>item.available);
        status.append(el('strong',T('Проверено копий на устройстве','Құрылғыда тексерілген көшірмелер')+' · '+saved.length+' / '+results.length));
        const list=el('ul',null,'lf-checklist');
        for(const {file,available} of [...missing,...saved]){
          const row=el('li');
          row.append(el('b',file.name));
          let control;
          if(available){
            row.append(el('span',T('✓ Есть копия','✓ Көшірме бар')+' · '+displayHint(file.name)));
            control=action(T('Открыть','Ашу'),()=>show(ctx,file));
          }else{
            row.append(el('span',T('Нет доступной копии на устройстве','Құрылғыда қолжетімді көшірме жоқ')));
            if(!navigator.onLine){
              control=el('a',T('Принять с телефона','Телефоннан қабылдау'),'tf-main');
              control.href='#receive';
            }else if(ctx.trusted){
              control=action(T('Обновить файлы','Файлдарды жаңарту'),refresh);
            }else{
              control=action(T('Открыть из облака','Бұлттан ашу'),()=>show(ctx,file));
            }
          }
          control.setAttribute('aria-label',control.textContent+' · '+file.name);
          row.append(control);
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
    rollover(){if(day()!==renderedDate&&!document.activeElement?.closest('.lf-edit')){status.replaceChildren();draw(ctx);}},clear:()=>status.replaceChildren(),forget:()=>cache.removeItem(key),
    recent(f){(labels[f.path]??={}).opened=Date.now();store();},
    async remove(f){delete labels[f.path];store();if(f.id)await table().delete().eq('file_id',f.id);}
  };
}
