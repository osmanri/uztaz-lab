import {jsQR,QRCode} from './transfer-vendor.js?v=1';
import {link} from './local-link.js?v=2';
import {pack,unpack} from './offline-folder.js?v=1';
import {extension,types} from './files-store.js?v=1';

const T=(ru,kk)=>document.documentElement.lang==='kk'?kk:ru;
const node=(tag,text,cls='')=>{
  const el=document.createElement(tag);
  el.className=cls;
  if(text) el.textContent=text;
  return el;
};
function btn(text,run,cls=''){
  const b=node('button',text,cls);
  b.type='button';
  b.onclick=run;
  return b;
}

// Separate from the cloud cache. Only ciphertext persists, indexed by a digest of the local login.
export async function vault(login,action,value){
  const key=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(login));
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('ustaz-offline-lockers',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('folders');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result;
      try{
        const tx=db.transaction('folders',action==='get'?'readonly':'readwrite');
        const store=tx.objectStore('folders');
        const op=action==='add'?store.add(value,key):store[action](key);
        tx.oncomplete=()=>resolve(op.result);
        tx.onabort=()=>reject(tx.error);
      }catch(e){reject(e);}
      finally{db.close();}
    };
  });
}

export function mountNearby({host,files,preview,lock,remote}){
  const tabs=node('div',null,'near-tabs'),panel=node('div',null,'near-panel');
  host.append(tabs,panel);
  let refresh=()=>{},download,connection,video,stream,generation=0,readerTimer;
  function stopCamera(){
    if(stream) stream.getTracks().forEach(t=>t.stop());
    stream=null;
    video?.remove();
    video=null;
  }
  function reset(){
    generation++;
    refresh=()=>{};
    stopCamera();
    connection?.stop();
    connection=null;
    if(download) URL.revokeObjectURL(download);
    download=null;
    clearTimeout(readerTimer);
    lock();
    panel.replaceChildren();
    for(const b of tabs.children) b.setAttribute('aria-expanded','false');
  }
  const hint=text=>node('p',text);
  function step(n,title){
    const h=node('h3',null,'near-step'),num=node('span',String(n),'near-num');
    h.append(num,document.createTextNode(' '+title));
    return h;
  }
  function focusStep(h){
    h.tabIndex=-1;h.focus({preventScroll:true});
  }
  const status=node('p',null,'near-status');
  status.setAttribute('role','status');
  const say=text=>{status.textContent=text;};
  const routes=['#send','#receive','#offline-login'];
  function closePanel(){
    const previous=tabs.querySelector('[aria-expanded=true]');
    reset();
    previous?.focus({preventScroll:true});
    if(!remote && routes.includes(location.hash))history.replaceState(history.state,'',location.pathname+location.search+'#transfer');
  }
  function start(view,fromAddress=false){
    const selected=tabs.children[view];
    const close=selected.getAttribute('aria-expanded')==='true';
    if(close){
      if(!fromAddress)closePanel();
      return;
    }
    reset();
    if(!remote && !fromAddress && location.hash!==routes[view]){
      history.pushState(null,'',routes[view]);
    }
    selected.setAttribute('aria-expanded','true');
    say('');
    panel.append(btn(T('Закрыть ×','Жабу ×'),closePanel,'near-close'));
    if(remote){
      pair(view===0);
      panel.append(status);
      return;
    }
    if(view===0) send();
    if(view===1) pair();
    if(view===2) unlock();
    panel.append(status);
    panel.scrollIntoView({block:'nearest'});
  }
  const actions=remote?[T('Телефон · пульт','Телефон · пульт'),T('ПК · подключить пульт','Компьютер · пультті қосу')]:[T('Отправить с телефона','Телефоннан жіберу'),T('Принять на ПК','Компьютерде қабылдау'),T('Войти без интернета','Интернетсіз кіру')];
  actions.forEach((title,i)=>{
    const b=btn(title,()=>start(i));
    const icon=node('i',null,'fa fa-'+(remote?['mobile-alt','desktop']:['mobile-alt','desktop','lock'])[i]);
    icon.setAttribute('aria-hidden','true');
    b.prepend(icon);
    b.setAttribute('aria-expanded','false');
    tabs.append(b);
  });
  window.addEventListener('pagehide',reset);
  window.addEventListener('teacher-exit',reset);
  if(!remote){
    function followAddress(){
      const view=routes.indexOf(location.hash);
      if(view<0){reset();return;}
      start(view,true);
      host.scrollIntoView({block:'start',behavior:'instant'});
    }
    window.addEventListener('hashchange',followAddress);
    window.addEventListener('pageshow',e=>{if(e.persisted)followAddress();});
    if(routes.includes(location.hash))followAddress();
  }
  host.addEventListener('files-ready',()=>refresh());
  function credentials(form,create){
    const field=(name,type)=>{
      const label=node('label',name),el=node('input');
      el.type=type;
      el.required=true;
      el.autocomplete=type==='password'?'new-password':'off';
      el.maxLength=type==='password'?128:32;
      el.minLength=type==='password'?10:3;
      el.autocapitalize='none';
      label.append(el);form.append(label);
      return el;
    };
    const login=field(T('Имя папки (от 3 символов)','Қалта атауы (кемінде 3 таңба)'),'text');
    login.placeholder=T('Например, Урок 7А','Мысалы, 7А сабағы');
    const pass=field(T('Пароль от 10 символов','Құпиясөз кемінде 10 таңба'),'password');
    const repeat=create?field(T('Повторите пароль','Құпиясөзді қайталаңыз'),'password'):null;
    return ()=>{
      const id=login.value.trim().normalize('NFC').toLowerCase();
      if(id.length<3 || (repeat && pass.value!==repeat.value)){
        say(T('Проверьте имя папки и совпадение паролей.','Қалта атауын және құпиясөздердің бірдей екенін тексеріңіз.'));
        return;
      }
      const secret=JSON.stringify([id,pass.value]);
      return {id,secret};
    };
  }
  function submit(form,title,run){
    const b=node('button',title,'tf-main');
    b.type='submit';form.append(b);
    form.onsubmit=async e=>{
      e.preventDefault();
      if(b.disabled) return;
      b.disabled=true;
      try{await run();}finally{b.disabled=false;}
    };
  }
  function send(){
    const form=node('form'),pick=node('input');
    pick.type='file';pick.multiple=true;
    pick.accept=Object.keys(types).map(t=>'.'+t).join(',');
    const choose=node('label',T('Файлы на телефоне · до 20 МБ каждый','Телефондағы файлдар · әрқайсысы 20 МБ дейін'),'near-wide');
    const heading=step(1,T('Выберите файлы','Файлдарды таңдаңыз'));
    choose.append(pick);form.append(heading,choose);
    const list=node('ul',null,'near-picks near-wide'),total=node('p',null,'near-count near-wide');
    total.setAttribute('role','status');form.append(list,total);
    const selected=[];
    const copies=node('details',null,'near-wide');
    form.append(copies);
    const protection=node('div',null,'near-fields near-wide');
    const details=hint(T('Придумайте имя и пароль папки. Запомните их: на компьютере нужно ввести те же данные. Это не пароль от вашего аккаунта.','Қалтаға ат пен құпиясөз қойыңыз. Оларды есте сақтаңыз: компьютерде де осы деректер қажет. Бұл аккаунтыңыздың құпиясөзі емес.'));
    protection.append(step(2,T('Защитите файлы','Файлдарды қорғаңыз')),details);
    form.append(protection);
    function selection(){
      const rows=[...pick.files,...selected.filter(i=>i.check.checked).map(i=>i.file)];
      const invalid=rows.some(f=>!Object.hasOwn(types,extension(f.name))||f.size<1||f.size>20*1048576);
      const tooMany=rows.length>100||rows.reduce((n,f)=>n+f.size,0)>100*1048576;
      list.replaceChildren(...rows.slice(0,4).map(f=>node('li',f.name)));
      list.hidden=!rows.length;
      total.textContent=rows.length?T('Выбрано файлов: ','Таңдалған файл саны: ')+rows.length:'';
      if(invalid)total.textContent=T('Выберите непустой PDF, документ Office, TXT или изображение. Один файл — не больше 20 МБ.','Бос емес PDF, Office құжатын, TXT не суретті таңдаңыз. Бір файл 20 МБ-тан аспауы керек.');
      else if(tooMany)total.textContent=T('Выберите до 100 файлов, всего не больше 100 МБ.','Ең көбі 100 файл таңдаңыз. Жалпы көлемі 100 МБ-тан аспауы керек.');
      protection.hidden=!rows.length||invalid||tooMany;
    }
    pick.addEventListener('change',selection);
    refresh=()=>{
      const keep=selected.filter(o=>o.check.checked).map(o=>o.file.path);
      selected.length=0;
      copies.replaceChildren(node('summary',T('Выбрать из сохранённых файлов','Сақталған файлдардан таңдау')));
      for(const file of files()){
        const label=node('label',null,'tf-check near-wide'),check=node('input');
        check.type='checkbox';
        check.checked=keep.includes(file.path);check.addEventListener('change',selection);
        label.append(check,file.name);
        selected.push({check,file});copies.append(label);
      }
      copies.hidden=!selected.length;selection();
    };
    refresh();
    panel.append(form);focusStep(heading);
    const read=credentials(protection,true);
    const run=async local=>{
      const who=read();
      if(!who) return;
      const rows=Array.from(pick.files,f=>({name:f.name,size:f.size,date:f.lastModified,blob:f}));
      for(const {file,check} of selected) if(check.checked) rows.push(file);
      if(!rows.length || rows.some(f=>!Object.hasOwn(types,extension(f.name)))){
        say(T('Выберите PDF, документы Office, TXT или изображения.','PDF, Office, TXT немесе суреттерді таңдаңыз.'));
        return;
      }
      const id=generation;
      say(T('Шифруем документы…','Құжаттар шифрлануда…'));
      const controls=form.querySelectorAll('button,input');
      controls.forEach(el=>el.disabled=true);
      try {
        const blob=await pack(rows,who.secret,f=>f.blob);
        if(id!==generation) return;
        if(local){
          await vault(who.id,'add',blob);
          if(id!==generation) return;
          form.remove();
          say(T('Папка сохранена в этом браузере. Чтобы открыть её, нажмите «Войти без интернета».','Папка осы браузерде сақталды. «Интернетсіз кіру» арқылы ашыңыз.'));
        } else {
          form.remove();
          pair(blob);
          panel.scrollIntoView({block:'start',behavior:'instant'});
        }
      }catch(e){
        if(id!==generation) return;
        say(e.name==='ConstraintError'?taken():T('Проверьте формат, размер и свободное место. До 100 файлов, суммарно 100 МБ.','Файл пішімін, көлемін және бос орынды тексеріңіз. 100 файлға және 100 МБ дейін.'));
      }finally{controls.forEach(el=>el.disabled=false);}
    };
    submit(form,T('Далее: передать файлы','Келесі: файлдарды жіберу'),()=>run(false));
    const next=form.lastElementChild;
    protection.append(next);
    const saveOnly=node('details',null,'near-wide near-extra');saveOnly.append(node('summary',T('Другой вариант','Басқа тәсіл')),btn(T('Сохранить только здесь','Тек осында сақтау'),()=>{if(form.reportValidity())run(true);}));
    protection.append(saveOnly);
  }
  const taken=()=>T('Папка с таким именем уже есть на этом ПК. Старая папка сохранена. При отправке дайте новой папке другое имя.','Бұл атау бос емес. Ескі қалта сақталды. Жібергенде жаңа қалтаға басқа ат қойыңыз.');
  function unlock(blob){
    const id=generation;
    const form=node('form');
    const heading=step(blob?2:1,T('Откройте папку','Қалтаны ашыңыз'));panel.append(heading);focusStep(heading);
    const intro=hint(blob?T('Введите имя и пароль папки с телефона. На общем компьютере оставьте галочку снятой.','Телефондағы қалтаның атауы мен құпиясөзін енгізіңіз. Ортақ компьютерде құсбелгі қоймаңыз.'): T('Открывает защищённую папку, заранее сохранённую в этом браузере. Для новой папки используйте «Принять на ПК».','Осы браузерде сақталған қорғалған папканы ашады. Жаңа папка үшін «Компьютерде қабылдау» таңдаңыз.'));panel.append(intro,form);
    const read=credentials(form,false);
    const remember=node('input');remember.type='checkbox';
    if(blob){
      const label=node('label',null,'tf-check near-wide');
      label.append(remember,T('Личный ПК: оставить зашифрованную папку в этом браузере до отдельного удаления','Жеке компьютер: шифрланған қалтаны бөлек өшіргенге дейін осы браузерде қалдыру'));
      form.append(hint(T('Без отметки: временно открыть папку на этом ПК. Папка закроется после урока по кнопке или через 15 минут. Скачанные файлы остаются на диске.',
        'Белгі қоймасаңыз, қалта бұл компьютерде уақытша ашылады. Оны сабақтан кейін түймемен жабыңыз, әйтпесе 15 минуттан соң жабылады. Жүктелген файлдар дискіде қалады.')),label);
    }
    submit(form,T('Открыть документы','Құжаттарды ашу'),async()=>{
      const who=read();
      if(!who) return;
      let rows;
      say(T('Открываем…','Ашылуда…'));
      try{
        const data=blob || await vault(who.id,'get');
        if(!data) throw Error();
        rows=await unpack(data,who.secret);
      }catch{
        if(id===generation) say(T('Проверьте имя папки и пароль. Если открываете сохранённую папку, нужен тот же браузер.','Қалта атауы мен құпиясөзді тексеріңіз. Сақталған қалтаны сол браузерде ашыңыз.'));
        return;
      }
      if(id!==generation) return;
      let saved=!blob;
      say('');
      if(blob && remember.checked){
        try{await vault(who.id,'add',blob);saved=true;}
        catch(e){say(e.name==='ConstraintError'?taken():T('Папка открыта только до закрытия страницы.','Папка бет жабылғанша ашық.'));}
      }
      if(id!==generation) return;
      form.remove();heading.remove();intro.remove();
      const received=step(3,T('Файлы на компьютере','Файлдар компьютерде'));panel.append(received);focusStep(received);
      panel.append(hint(T('Нажмите имя файла, чтобы открыть его. Кнопка «Скачать» сохранит исходный файл на компьютере.','Ашу үшін файл атауын басыңыз. «Жүктеу» түймесі бастапқы файлды компьютерге сақтайды.')),status);
      const access=preview(rows);
      for(const f of rows) panel.append(btn(f.name,()=>access(f),'tf-open near-file'));
      panel.append(hint((saved?T('Сохранено под паролем. ','Құпиясөзбен сақталды. '):'')+T('Папка закроется через 15 минут. Скачанные оригиналы удалите отдельно.','Папка 15 минуттан кейін жабылады. Жүктелген түпнұсқаларды бөлек өшіріңіз.')));
      panel.append(btn(T('Закрыть папку','Папканы жабу'),closePanel,'tf-main'));
      if(saved) panel.append(btn(T('Удалить с этого ПК','Компьютерден өшіру'),async()=>{
        if(!confirm(T('Удалить эту офлайн-папку из данного браузера?','Осы браузерден папканы өшіресіз бе?'))) return;
        try{await vault(who.id,'delete');closePanel();}catch{say(T('Не удалось удалить.','Өшіру мүмкін болмады.'));}
      }));
      readerTimer=setTimeout(closePanel,900000);
    });
    panel.append(status);
  }
  function pair(blob){
    const id=generation,stage=node('div',null,'near-stage');
    const qr=remote?null:node('details',null,'near-direct');
    if(qr)qr.append(node('summary',T('Передать по QR через общий Wi-Fi','Ортақ Wi-Fi арқылы QR кодпен жіберу')),stage);
    const direct=qr||stage;
    const heading=remote?null:step(blob?3:1,blob?T('Передайте папку на компьютер','Қалтаны компьютерге жіберіңіз'):T('Примите файл с телефона','Телефоннан файл қабылдаңыз'));
    if(heading){panel.append(heading);focusStep(heading);}
    let attempt=0,active=true;
    const live=()=>active&&id===generation;
    const retire=()=>{active=false;attempt++;stopCamera();connection?.stop();direct.remove();usb.remove();heading?.remove();};
    panel.append(status);
    const usb=node('details',null,'near-usb');
    usb.open=true;
    usb.append(node('summary',blob?T('Отправить защищённый файл','Қорғалған файлды жіберу'):T('Открыть полученный файл','Келген файлды ашу')));
    if(!remote)panel.append(usb);
    panel.append(direct,status);
    if(!remote && blob){
      const a=node('a',T('Сохранить файл для передачи','Жіберуге арналған файлды сақтау'),'tf-main');
      download=URL.createObjectURL(blob);a.href=download;a.download='Ustaz-PC.ulpc';
      const output=new File([blob],a.download,{type:'application/octet-stream'});
      const shareData={files:[output]};
      const help=hint(T('На компьютере откройте «Мои материалы» → «Принять на ПК» и выберите Ustaz-PC.ulpc.','Компьютерде «Менің материалдарым» → «Компьютерде қабылдау» бөлімін ашып, Ustaz-PC.ulpc файлын таңдаңыз.'));
      usb.append(hint(T('Отправьте Ustaz-PC.ulpc на свой компьютер или перенесите его кабелем. В нём только выбранные вами файлы.','Ustaz-PC.ulpc файлын компьютеріңізге жіберіңіз немесе кабельмен көшіріңіз. Оның ішінде тек сіз таңдаған файлдар бар.')));
      let canShare=false;
      try{canShare=typeof navigator.share==='function'&&navigator.canShare?.(shareData)===true;}catch{}
      if(canShare){
        const share=btn(T('Поделиться файлом','Файлмен бөлісу'),async()=>{
          if(!live()||share.disabled)return;share.disabled=true;
          try{await navigator.share(shareData);if(live())say(T('Проверьте компьютер: появилась ли папка? Сайт не видит результат системной передачи.','Компьютерді тексеріңіз: қалта келді ме? Сайт жүйелік жіберудің нәтижесін көрмейді.'));}
          catch(e){if(live())say(e.name==='AbortError'?T('Отменено. Файл можно отправить снова.','Бас тартылды. Файлды қайта жібере аласыз.'):T('Не удалось поделиться. Сохраните файл и перенесите его на компьютер.','Бөлісу мүмкін болмады. Файлды сақтап, компьютерге көшіріңіз.'));}
          finally{share.disabled=false;}
        },'tf-main');
        a.className='near-download';
        usb.append(share,hint(T('Выберите свой компьютер или разрешённый способ передачи в меню телефона.','Телефон мәзірінен өз компьютеріңізді немесе рұқсат етілген жіберу тәсілін таңдаңыз.')));
      }
      a.addEventListener('click',()=>say(T('Сохранение началось на телефоне. Теперь перенесите этот файл на компьютер.','Файл телефонға сақталып жатыр. Енді осы файлды компьютерге көшіріңіз.')));
      usb.append(a,help);
    }else if(!remote){
      const file=node('input');
      file.type='file';file.accept='.ulpc';
      file.setAttribute('aria-label',T('Выбрать файл .ulpc','.ulpc файлын таңдау'));
      file.onchange=()=>{
        const data=file.files[0];
        if(!data || generation!==id) return;
        retire();say('');
        unlock(data);
      };
      const tip=hint(T('На телефоне: «Мои материалы» → «Отправить с телефона». Здесь выберите полученный Ustaz-PC.ulpc.','Телефонда: «Менің материалдарым» → «Телефоннан жіберу». Осында келген Ustaz-PC.ulpc файлын таңдаңыз.'));
      const launch=node('details',null,'near-launch');
      launch.append(node('summary',T('Как открыть сайт на телефоне?','Телефонда сайтты қалай ашамын?')));
      const senderUrl=new URL('/my/',location.origin);senderUrl.searchParams.set('lang',document.documentElement.lang==='kk'?'kk':'ru');senderUrl.hash='send';
      const from=node('a',senderUrl.href);from.href=senderUrl.href;
      const launchHint=hint(T('Наведите обычную камеру телефона на этот QR или введите адрес. Он только открывает страницу отправки, файлы не передаются.','Телефонның кәдімгі камерасын осы QR кодқа бағыттаңыз немесе мекенжайды теріңіз. Код тек жіберу бетін ашады, файлдар жіберілмейді.'));
      const launcher=node('canvas');launcher.setAttribute('aria-hidden','true');launcher.hidden=true;
      let drawn=false;
      launch.addEventListener('toggle',()=>{
        if(!launch.open||drawn)return;drawn=true;
        QRCode.toCanvas(launcher,senderUrl.href,{errorCorrectionLevel:'M',margin:4,width:224})
          .then(()=>{launcher.hidden=false;}).catch(()=>{drawn=false;});
      });
      launch.append(launchHint,launcher,from);usb.append(tip,file,launch);
    }
    const fallback=()=>{
      stopCamera();
      connection?.stop();
      if(!live()) return;
      stage.replaceChildren();
      usb.open=true;
      say(remote?T('Пульт отключён. Проверьте общую сеть Wi-Fi.','Пульт ажыратылды. Ортақ Wi-Fi желісін тексеріңіз.'):T('Нет прямой связи. Проверьте общую сеть и повторите. Если Wi-Fi блокирует соединение, перенесите файл .ulpc по USB.','Байланыс жоқ. Ортақ желіні тексеріп, қайталаңыз. Wi-Fi бұғаттаса, .ulpc файлын USB арқылы көшіріңіз.'));
      stage.append(btn(T('Повторить','Қайталау'),()=>{startDirect();}));
    };
    function display(code){
      if(id!==generation) return;
      const canvas=node('canvas',null,'near-qr');
      const info=hint(blob?T('2. Покажите этот QR камере ПК. После сканирования начнётся передача зашифрованной папки.','2. QR кодын компьютер камерасына көрсетіңіз. Папка автоматты жіберіледі.'):T('1. На телефоне выберите «Отправить с телефона» и считайте этот QR. Оба устройства должны быть в одной сети.','1. Телефонда «Телефоннан жіберу» таңдап, осы QR кодын сканерлеңіз. Екі құрылғы бір желіде болуы керек.'));
      const copy=btn(T('Скопировать код','Кодты көшіру'),async()=>{
        try{await navigator.clipboard.writeText(code);copy.textContent=T('Скопировано','Көшірілді');}
        catch{window.prompt(T('Код соединения','Қосылу коды'),code);}
      });
      if(remote)info.textContent=blob?T('Покажите ответный QR камере ПК.','Жауап QR кодын компьютер камерасына көрсетіңіз.'):T('В одной сети Wi-Fi выберите на телефоне «Телефон · пульт» и считайте QR.','Ортақ Wi-Fi желісінде «Телефон · пульт» таңдаңыз да QR кодын оқыңыз.');
      stage.append(info,canvas,copy);
      QRCode.toCanvas(canvas,code,{errorCorrectionLevel:'L',margin:4,scale:6}).catch(()=>{canvas.hidden=true;});
      say(T('Код действует 2 минуты. Не отправляйте его посторонним.','Код 2 минутқа жарамды. Бөгде адамға жібермеңіз.'));
      if(!blob) scan();
    }
    function scan(){
      const area=node('div'),field=node('textarea'),file=node('input'),more=node('details');
      field.placeholder=T('Вставьте код с другого устройства','Екінші құрылғының кодын қойыңыз');
      file.type='file';file.accept='image/*';
      const cam=btn(blob?T('Сканировать QR с экрана ПК','Компьютерден QR оқу'):T('2. Сканировать ответ с телефона','2. Телефоннан жауапты оқу'),camera,'tf-main');
      more.append(node('summary',T('Нет камеры? Снимок QR или код','Камера жоқ па? QR суреті немесе код')),file,field,btn(T('Подключить','Қосу'),()=>use(field.value)));
      area.append(cam,more);stage.append(area);
      let busy=false;
      async function use(value){
        if(busy || id!==generation) return;
        if(!value.trim().startsWith(blob?'UL1O':'UL1A')){
          say(T('Нужен QR с другого устройства.','Екінші құрылғының QR коды қажет.'));
          return;
        }
        busy=true;
        stopCamera();
        stage.replaceChildren();
        say(T('Подключаемся…','Қосылуда…'));
        try{if(blob) await connection.start(value);else await connection.accept(value);}
        catch{fallback();}
      }
      const canvas=node('canvas'),g=canvas.getContext('2d',{willReadFrequently:true});
      function read(source,w,h){
        const scale=Math.min(1,1500/Math.max(w,h));
        canvas.width=w*scale;canvas.height=h*scale;
        g.drawImage(source,0,0,canvas.width,canvas.height);
        const frame=g.getImageData(0,0,canvas.width,canvas.height);
        return jsQR(frame.data,frame.width,frame.height,{inversionAttempts:'dontInvert'})?.data;
      }
      file.onchange=async()=>{
        try {
          const pic=await createImageBitmap(file.files[0]);
          const code=read(pic,pic.width,pic.height);
          pic.close();
          if(!code) throw Error();
          use(code);
        } catch {say(T('QR не распознан. Выберите чёткий снимок.','QR оқылмады. Анық сурет таңдаңыз.'));}
        file.value='';
      };
      async function camera(){
        cam.disabled=true;
        try{
          const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:blob?'environment':'user'},width:{ideal:1920}},audio:false});
          if(id!==generation || !area.isConnected || busy){media.getTracks().forEach(t=>t.stop());return;}
          stream=media;
          video=node('video');
          video.muted=true;video.playsInline=true;video.srcObject=media;
          area.prepend(video);
          await video.play();
          if(stream!==media) return;
          video.scrollIntoView({block:'center'});
          const capture=()=>{
            if(!video || stream!==media) return;
            const code=video.readyState>=2 && read(video,video.videoWidth,video.videoHeight);
            if(code && code.startsWith(blob?'UL1O':'UL1A')) use(code);
            else setTimeout(capture,220);
          };
          capture();
        } catch {
          stopCamera();cam.disabled=false;more.open=true;
          say(T('Разрешите доступ к камере или загрузите снимок QR.','Камераға рұқсат беріңіз немесе QR суретін жүктеңіз.'));
        }
      }
    }
    function startDirect(){
    const thisAttempt=++attempt;
    stopCamera();connection?.stop();stage.replaceChildren();
    if(!remote)stage.append(hint(T('На обоих устройствах откройте этот сайт и подключитесь к одной сети Wi-Fi. Сканируйте кнопками на сайте: сначала телефоном экран ПК, потом камерой ПК экран телефона.','Екі құрылғыда да осы сайтты ашып, бір Wi-Fi желісіне қосылыңыз. Сайттағы түймелермен алдымен телефонға компьютер экранындағы, содан кейін компьютерге телефон экранындағы QR кодты оқытыңыз.')));
    say(T('Создаём соединение…','Байланыс орнатылуда…'));
    try{
      connection=link({blob,remote:remote&&{
        command:key=>{if(live()&&attempt===thisAttempt)remote(key);},
        connected(){
          if(!live()||attempt!==thisAttempt)return;
          stage.replaceChildren();
          if(blob){
            for(const [key,label] of [['prev',T('← Назад','← Артқа')],['next',T('Далее →','Келесі →')],['timer',T('Таймер · 1 мин','Таймер · 1 мин')],['pick',T('Номер ученика','Оқушы нөмірі')]]){
              stage.append(btn(label,()=>connection.send(key),'tf-main'));
            }
          }
          say(blob?T('Пульт подключён. Оставьте экран включённым.','Пульт қосылды. Экранды қосулы қалдырыңыз.'):T('Пульт подключён на час. Откройте файл и нажмите «На доску».','Пульт бір сағатқа қосылды. Файлды ашып, «Тақтаға» басыңыз.'));
        }
      },onCode:code=>{if(live()&&attempt===thisAttempt)display(code);},onError:()=>{if(live()&&attempt===thisAttempt)fallback();},
        onProgress:(n,size)=>{if(live()&&attempt===thisAttempt)say(T('Передача · ','Жіберілуде · ')+Math.floor(n*100/size)+'%');},
        onDone:received=>{
          if(!live()||attempt!==thisAttempt) return;
          active=false;direct.remove();usb.remove();heading?.remove();
          say('');
          if(received) unlock(received);
          else say(T('Папка передана. На компьютере введите имя и пароль папки с телефона.','Қалта жіберілді. Компьютерге телефондағы қалтаның атауы мен құпиясөзін енгізіңіз.'));
        }
      });
      if(blob){say(remote?T('На ПК выберите «ПК · подключить пульт».','Компьютерде «Компьютер · пультті қосу» таңдаңыз.'):T('На ПК нажмите «Принять на ПК».','Компьютерде «Компьютерде қабылдау» таңдаңыз.'));scan();}
      else connection.start().catch(()=>{if(live()&&attempt===thisAttempt)fallback();});
    }catch{fallback();}
    }
    if(remote)startDirect();
    else {
      say(blob?T('Папка готова на телефоне. Она ещё не отправлена.','Қалта телефонда дайын. Ол әлі жіберілген жоқ.'):'');
      qr.addEventListener('toggle',()=>{
        if(!live()) return;
        if(qr.open){startDirect();}
        else{attempt++;stopCamera();connection?.stop();stage.replaceChildren();say('');}
      });
    }
  }
}
