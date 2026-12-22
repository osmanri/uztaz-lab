import {jsQR,QRCode} from './transfer-vendor.js?v=1';
import {link} from './local-link.js?v=2';
import {pack,unpack,standard} from './offline-folder.js?v=2';
import {extension,types} from './files-store.js?v=1';
import {device} from './device.js?v=1';

// Direct Wi-Fi transfer is already encrypted by the two QR codes, so a password is optional.
// Without one the package is wrapped with this fixed key and opens on the computer at once.
const OPEN='ustaz-open-package',quick={...standard,rounds:1};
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
  const status=node('p',null,'near-status');
  status.setAttribute('role','status');
  const say=text=>{status.textContent=text;};
  const routes=['#send','#receive','#offline-login'];
  function closePanel(){
    reset();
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
    const more=host.closest('details');
    if(more) more.open=true;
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
  const me=device();
  const actions=remote?[T('Телефон · пульт','Телефон · пульт'),T('ПК · подключить пульт','Компьютер · пультті қосу')]:[T('Отправить с телефона','Телефоннан жіберу'),T('Принять на ПК','Компьютерде қабылдау'),T('Войти без интернета','Интернетсіз кіру')];
  actions.forEach((title,i)=>{
    const b=btn(title,()=>start(i));
    const icon=node('i',null,'fa fa-'+(remote?['mobile-alt','desktop']:['mobile-alt','desktop','lock'])[i]);
    icon.setAttribute('aria-hidden','true');
    b.prepend(icon);
    b.setAttribute('aria-expanded','false');
    // The phone sends (or is the remote), the computer receives. A tablet may be either, so it keeps both.
    b.hidden=me.sure && i===(me.phone?1:0);
    tabs.append(b);
  });
  window.addEventListener('pagehide',reset);
  window.addEventListener('teacher-exit',reset);
  if(!remote){
    function followAddress(){
      const view=routes.indexOf(location.hash);
      if(view<0){reset();return;}
      start(view,true);
      host.scrollIntoView({block:'start'});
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
    const login=field(T('Офлайн-логин','Офлайн логин'),'text');
    const pass=field(T('Пароль от 10 символов','Құпиясөз кемінде 10 таңба'),'password');
    const repeat=create?field(T('Повторите пароль','Құпиясөзді қайталаңыз'),'password'):null;
    return ()=>{
      const id=login.value.trim().normalize('NFC').toLowerCase();
      if(id.length<3 || (repeat && pass.value!==repeat.value)){
        say(T('Проверьте логин и совпадение паролей.','Логин мен құпиясөзді тексеріңіз.'));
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
    const choose=node('label',T('Выберите свои документы · до 20 МБ каждый','Құжаттарды таңдаңыз · әрқайсысы 20 МБ дейін'),'near-wide');
    choose.append(pick);form.append(choose);
    const selected=[];
    const copies=node('details',null,'near-wide');
    form.append(copies);
    refresh=()=>{
      const keep=selected.filter(o=>o.check.checked).map(o=>o.file.path);
      selected.length=0;
      copies.replaceChildren(node('summary',T('Выбрать из сохранённых файлов','Сақталған файлдардан таңдау')));
      for(const file of files()){
        const label=node('label',null,'tf-check near-wide'),check=node('input');
        check.type='checkbox';
        check.checked=keep.includes(file.path);
        label.append(check,file.name);
        selected.push({check,file});copies.append(label);
      }
      copies.hidden=!selected.length;
    };
    refresh();
    panel.append(hint(T('Телефон и ПК должны быть в одной Wi-Fi сети. Можно включить точку доступа телефона. Пароль не нужен.','Телефон мен компьютер бір Wi-Fi желісінде болсын. Телефоннан интернет тарату режимін қосуға болады. Құпиясөз қажет емес.')),form);
    const guard=node('details',null,'near-wide near-guard');
    guard.append(node('summary',T('Защитить паролем (для флешки или сохранения)','Құпиясөзбен қорғау (флешка немесе сақтау үшін)')));
    form.append(guard);
    const read=credentials(guard,true),fields=guard.querySelectorAll('input');
    const need=on=>{for(const el of fields) el.required=on;};
    need(false);
    guard.ontoggle=()=>need(guard.open);
    const run=async local=>{
      const open=!guard.open,who=open?{secret:OPEN}:read();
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
        const blob=await pack(rows,who.secret,f=>f.blob,open?quick:standard);
        if(id!==generation) return;
        if(local){
          await vault(who.id,'add',blob);
          if(id!==generation) return;
          form.remove();
          say(T('Папка сохранена в этом браузере. Чтобы открыть её, нажмите «Войти без интернета».','Папка осы браузерде сақталды. «Интернетсіз кіру» арқылы ашыңыз.'));
        } else {
          form.remove();
          pair(blob,open);
          panel.scrollIntoView({block:"center"});
        }
      }catch(e){
        if(id!==generation) return;
        say(e.name==='ConstraintError'?taken():T('Проверьте формат, размер и свободное место. До 100 файлов, суммарно 100 МБ.','Файл пішімін, көлемін және бос орынды тексеріңіз. 100 файлға және 100 МБ дейін.'));
      }finally{controls.forEach(el=>el.disabled=false);}
    };
    submit(form,T('Далее · подключить ПК','Келесі · компьютерге қосылу'),()=>run(false));
    form.append(btn(T('Сохранить только здесь','Тек осында сақтау'),()=>{guard.open=true;need(true);if(form.reportValidity()) run(true);}));
  }
  const taken=()=>T('Такой офлайн-логин уже есть на этом ПК. Старая папка сохранена. Выберите другой логин при отправке.','Бұл логин бос емес. Ескі папка сақталды. Жіберу кезінде басқа логин таңдаңыз.');
  // who is set when the folder is also stored in this browser
  function opened(rows,who){
    panel.append(status);
    const access=preview(rows);
    for(const f of rows) panel.append(btn(f.name,()=>access(f),'tf-open near-file'));
    panel.append(hint((who?T('Сохранено под паролем. ','Құпиясөзбен сақталды. '):'')+T('Папка закроется через 15 минут. Скачанные оригиналы удалите отдельно.','Папка 15 минуттан кейін жабылады. Жүктелген түпнұсқаларды бөлек өшіріңіз.')));
    panel.append(btn(T('Закрыть папку','Папканы жабу'),closePanel,'tf-main'));
    if(who) panel.append(btn(T('Удалить с этого ПК','Компьютерден өшіру'),async()=>{
      if(!confirm(T('Удалить эту офлайн-папку из данного браузера?','Осы браузерден папканы өшіресіз бе?'))) return;
      try{await vault(who.id,'delete');closePanel();}catch{say(T('Не удалось удалить.','Өшіру мүмкін болмады.'));}
    }));
    readerTimer=setTimeout(closePanel,900000);
  }
  async function unlock(blob){
    const id=generation;
    if(blob){
      panel.append(status);
      say(T('Открываем…','Ашылуда…'));
      const rows=await unpack(blob,OPEN,quick).catch(()=>null);
      if(id!==generation) return;
      say('');
      if(rows) return opened(rows);
    }
    const form=node('form');
    panel.append(hint(blob?T('Папка получена. Введите логин и пароль, заданные на телефоне.','Папка қабылданды. Телефонда енгізген логин мен құпиясөзді жазыңыз.'):T('Открывает защищённую папку, заранее сохранённую в этом браузере. Для новой папки используйте «Принять на ПК».','Осы браузерде сақталған қорғалған папканы ашады. Жаңа папка үшін «Компьютерде қабылдау» таңдаңыз.')),form);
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
        if(id===generation) say(T('Проверьте офлайн-логин, пароль и наличие папки в этом браузере.','Логинді, құпиясөзді және папка осы браузерде бар екенін тексеріңіз.'));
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
      form.remove();
      opened(rows,saved&&who);
    });
    panel.append(status);
  }
  function pair(blob,open){
    const id=generation,stage=node('div',null,'near-stage');
    panel.append(stage,status);
    const usb=node('details',null,'near-usb');
    usb.append(node('summary',T('Через USB или Bluetooth','USB немесе Bluetooth арқылы')));
    if(!remote)panel.append(usb);
    if(!remote && blob){
      const a=node('a',T('Скачать для передачи','Жіберу үшін жүктеу'),'tf-main');
      download=URL.createObjectURL(blob);
      a.href=download;
      a.download='Ustaz-PC.ulpc';
      usb.append(hint(T('Передайте файл .ulpc на компьютер и выберите его в разделе «Принять на ПК».','Файлды компьютерге жіберіп, «Компьютерде қабылдау» бөлімінде .ulpc файлын таңдаңыз.')+(open?T(' Файл без пароля: его откроет любой, кто получит флешку.',' Файлда құпиясөз жоқ: флешканы алған кез келген адам аша алады.'):'')),a);
    }else if(!remote){
      const file=node('input');
      file.type='file';file.accept='.ulpc';
      file.setAttribute('aria-label',T('Выбрать файл .ulpc','.ulpc файлын таңдау'));
      file.onchange=()=>{
        const data=file.files[0];
        if(!data || generation!==id) return;
        stopCamera();
        connection?.stop();
        usb.remove();stage.remove();say('');
        unlock(data);
      };
      usb.append(hint(T('Выберите полученный с телефона файл .ulpc.','Телефоннан келген .ulpc файлын таңдаңыз.')),file);
    }
    const fallback=()=>{
      stopCamera();
      connection?.stop();
      if(id!==generation) return;
      stage.replaceChildren();
      usb.open=true;
      say(remote?T('Пульт отключён. Проверьте общую сеть Wi-Fi.','Пульт ажыратылды. Ортақ Wi-Fi желісін тексеріңіз.'):T('Нет прямой связи. Проверьте общую сеть и повторите. Если Wi-Fi блокирует соединение, перенесите файл .ulpc по USB.','Байланыс жоқ. Ортақ желіні тексеріп, қайталаңыз. Wi-Fi бұғаттаса, .ulpc файлын USB арқылы көшіріңіз.'));
      stage.append(btn(T('Повторить','Қайталау'),()=>{stage.remove();usb.remove();if(download) URL.revokeObjectURL(download);pair(blob,open);}));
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
    say(T('Создаём соединение…','Байланыс орнатылуда…'));
    try{
      connection=link({blob,remote:remote&&{
        command:remote,
        connected(){
          if(id!==generation)return;
          stage.replaceChildren();
          if(blob){
            for(const [key,label] of [['prev',T('← Назад','← Артқа')],['next',T('Далее →','Келесі →')],['timer',T('Таймер · 1 мин','Таймер · 1 мин')],['pick',T('Номер ученика','Оқушы нөмірі')]]){
              stage.append(btn(label,()=>connection.send(key),'tf-main'));
            }
          }
          say(blob?T('Пульт подключён. Оставьте экран включённым.','Пульт қосылды. Экранды қосулы қалдырыңыз.'):T('Пульт подключён на час. Откройте файл и нажмите «На доску».','Пульт бір сағатқа қосылды. Файлды ашып, «Тақтаға» басыңыз.'));
        }
      },onCode:display,onError:fallback,
        onProgress:(n,size)=>{say(T('Передача · ','Жіберілуде · ')+Math.floor(n*100/size)+'%');},
        onDone:received=>{
          if(id!==generation) return;
          stage.remove();usb.remove();
          say('');
          if(received) unlock(received);
          else if(open) say(T('Готово. Файлы открыты на компьютере.','Дайын. Файлдар компьютерде ашылды.'));
          else say(T('Папка передана. Введите на ПК офлайн-логин и пароль с телефона.','Папка жіберілді. Компьютерге офлайн логин мен құпиясөзді енгізіңіз.'));
        }
      });
      if(blob){say(remote?T('На ПК выберите «ПК · подключить пульт».','Компьютерде «Компьютер · пультті қосу» таңдаңыз.'):T('На ПК нажмите «Принять на ПК».','Компьютерде «Компьютерде қабылдау» таңдаңыз.'));scan();}
      else connection.start().catch(fallback);
    }catch{fallback();}
  }
}
