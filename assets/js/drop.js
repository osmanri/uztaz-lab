// Screens of the quick transfer: /send on the computer and on the phone, and the "Share" menu on /my.
import {jsQR,QRCode} from './transfer-vendor.js?v=1';
import {extension} from './files-store.js?v=1';
import {receive,join,readCode,rules} from './drop-room.js?v=2';
import {device} from './device.js?v=1';

const T=(ru,kk)=>document.documentElement.lang==='kk'?kk:ru;
const accept=Object.keys(rules.types).map(t=>'.'+t).concat('image/*').join(',');
function el(tag,cls,text){
  const e=document.createElement(tag);
  if(cls) e.className=cls;
  if(text) e.textContent=text;
  return e;
}
function button(text,icon,run,cls='drop-btn'){
  const b=el('button',cls);
  b.type='button';
  if(icon){const i=el('i','fa fa-'+icon);i.setAttribute('aria-hidden','true');b.append(i);}
  b.append(text);
  b.onclick=run;
  return b;
}
const size=n=>n<1048576?Math.max(1,Math.round(n/1024))+T(' КБ',' КБ'):(n/1048576).toFixed(1).replace('.',',')+T(' МБ',' МБ');
function countFiles(n){
  const a=n%10,b=n%100;
  return n+' '+T(a===1&&b!==11?'файл':a>1&&a<5&&(b<12||b>14)?'файла':'файлов','файл');
}
function icon(name,cls=''){
  const i=el('i','fa fa-'+name+(cls&&' '+cls));
  i.setAttribute('aria-hidden','true');
  return i;
}
// A round gauge while files travel, a tick when they have arrived
function gauge(){
  const box=el('div','drop-ring'),n=el('b');
  box.append(n);box.hidden=true;
  box.setAttribute('role','progressbar');
  box.setAttribute('aria-label',T('Передача файлов','Файлдарды жіберу'));
  return {box,
    set(a,b){const p=Math.floor(a*100/b);box.hidden=false;delete box.dataset.done;box.style.setProperty('--p',p);n.textContent=p+'%';box.setAttribute('aria-valuenow',p);},
    done(){box.hidden=false;box.dataset.done='';box.style.setProperty('--p',100);n.replaceChildren(icon('check'));box.setAttribute('aria-valuenow',100);},
    hide(){box.hidden=true;}};
}
// The school PC has no internet: the phone can share its own, or a cable will do. Shown at once when the PC is offline.
function offlineHelp(open){
  const box=el('details','drop-card drop-offline'),ways=el('ol');
  box.open=open;
  for(const [sign,title,text] of [
    ['wifi',T('Раздайте интернет с телефона','Телефоннан интернет таратыңыз'),T('На телефоне включите «Точку доступа» (на iPhone «Режим модема»). На компьютере подключитесь к этой сети Wi-Fi. Код появится здесь сам.','Телефонда «Кіру нүктесін» (iPhone-да «Модем режимін») қосыңыз. Компьютерді осы Wi-Fi желісіне қосыңыз. Код осында өзі шығады.')],
    ['plug',T('Или подключите кабель','Немесе кабельмен қосыңыз'),T('Соедините телефон с компьютером кабелем от зарядки. На телефоне выберите «Передача файлов» (на iPhone «Доверять»). На компьютере откройте «Этот компьютер», ваш телефон, папку DCIM или Download и скопируйте файл.','Телефонды зарядтау кабелімен компьютерге қосыңыз. Телефонда «Файл жіберу» (iPhone-да «Сену») дегенді таңдаңыз. Компьютерде «Бұл компьютер», телефоныңыз, DCIM немесе Download қалтасын ашып, файлды көшіріңіз.')]]){
    const li=el('li'),body=el('div');
    body.append(el('b','',title));
    body.append(el('p','',text));
    li.append(icon(sign),body);ways.append(li);
  }
  box.append(el('summary','',T('Нет интернета на компьютере?','Компьютерде интернет жоқ па?')),ways);
  return box;
}

export function mountDrop(host,{role,files=[],code='',onRole}={}){
  host.replaceChildren();
  host.classList.add('drop');
  host.setAttribute('data-noi18n','');
  // Once two devices are linked, the "wrong device" switch only distracts
  delete host.dataset.linked;
  const live=el('p','drop-status');
  live.setAttribute('role','status');
  let session=null,stopCamera=()=>{},gone=false;
  const say=(text,kind='')=>{live.textContent=text;live.dataset.kind=kind;};
  function stop(){gone=true;stopCamera();session?.close();session=null;}
  window.addEventListener('pagehide',stop,{once:true});
  // Back button may restore a page whose connection is closed
  window.addEventListener('pageshow',e=>{if(e.persisted) location.reload();});
  function other(text,next){
    if(onRole && !device().sure) host.append(button(text,null,()=>{stop();window.removeEventListener('pagehide',stop);onRole(next);},'drop-link'));
  }
  if(role==='pc') computer();else phone();
  return {stop};

  function computer(){
    const title=el('h1','',T('Файлы с телефона','Телефоннан файл алу'));
    const pair=el('section','drop-card drop-pair'),frame=el('div','drop-frame'),canvas=el('canvas','drop-qr'),how=el('div','drop-how');
    canvas.setAttribute('role','img');canvas.setAttribute('aria-label',T('QR-код для телефона','Телефонға арналған QR код'));
    frame.append(canvas);
    // The teacher sees in each step the very thing that will appear on the phone
    const steps=el('ol');
    for(const [text,sign,sample] of [[T('Откройте камеру на телефоне и наведите на код','Телефон камерасын ашып, кодқа бағыттаңыз')],
      [T('Нажмите надпись, которая появится','Шыққан жазуды басыңыз'),'link','uztaz-lab…'],
      [T('Выберите фото или файл','Фото не файлды таңдаңыз'),'folder-open',T('Выбрать фото или файл','Фото не файл таңдау')]]){
      const li=el('li'),body=el('div');body.append(el('span','',text));
      if(sample){const s=el('span','drop-sample drop-sample-'+sign,sample);s.prepend(icon(sign));s.setAttribute('aria-hidden','true');body.append(s);}
      li.append(body);steps.append(li);
    }
    const typed=el('details','drop-typed'),line=el('p'),digits=el('strong','drop-code');
    line.append(T('На телефоне откройте Ustaz\u00a0Lab, нажмите «Передать файл» и введите код:','Телефоннан Ustaz\u00a0Lab ашып, «Файл жіберу» түймесін басыңыз да, кодты енгізіңіз:'),digits);
    typed.append(el('summary','',T('Камера не читает код?','Камера кодты оқымай ма?')),line);
    how.append(steps,live,typed);
    pair.append(frame,how);
    const work=el('section','drop-card drop-work'),ring=gauge(),phoneIcon=icon('mobile-alt','drop-sign'),lineTwo=el('p','drop-status');
    lineTwo.setAttribute('role','status');
    work.hidden=true;work.append(phoneIcon,ring.box,lineTwo);
    const inbox=el('section','drop-card drop-inbox'),head=el('div','drop-inbox-head'),list=el('ul','drop-files');
    inbox.hidden=true;inbox.append(head,list);
    const more=button(T('Подключить ещё телефон','Тағы бір телефон қосу'),'qrcode',()=>{pair.hidden=false;more.hidden=true;});
    more.hidden=true;
    const foot=el('p','drop-note',T('Вход и пароль не нужны. На чужом компьютере после урока удалите скачанное.','Кіру де, құпиясөз де қажет емес. Бөтен компьютерде сабақтан кейін жүктелгенді өшіріңіз.'));
    const helpOffline=offlineHelp(!navigator.onLine);
    host.append(title,work,inbox,pair,more,helpOffline,foot);
    other(T('Это телефон? Отправить файлы отсюда','Бұл телефон ба? Файлдарды осыдан жіберу'),'phone');
    let linked=false;
    const tell=(text,kind='')=>{lineTwo.textContent=text;lineTwo.dataset.kind=kind;};
    const got=[];
    function save({url,name}){
      const a=el('a');a.href=url;a.download=name;
      document.body.append(a);a.click();a.remove();
    }
    function draw(){
      head.replaceChildren(el('h2','',T('Получено: ','Қабылданды: ')+countFiles(got.length)));
      if(got.length>1) head.append(button(T('Скачать все','Барлығын жүктеу'),'download',async e=>{
        const b=e.currentTarget;b.disabled=true;
        for(const f of [...got].reverse()){save(f);await new Promise(r=>setTimeout(r,350));}
        b.disabled=false;
      },'drop-btn drop-main'));
      list.replaceChildren();
      for(const f of got){
        const row=el('li'),text=el('div','drop-file');
        text.append(el('b','',f.name),el('small','',size(f.size)));
        if(/^(png|jpe?g|webp|gif)$/.test(extension(f.name))){const pic=el('img','drop-pic');pic.src=f.url;pic.alt='';row.append(pic);}
        else row.append(icon(/^(mp4|mov|mp3|m4a|wav)$/.test(extension(f.name))?'play':'file-alt','drop-pic'));
        row.append(text);
        if(/^(pdf|png|jpe?g|webp|gif|txt|mp3|m4a|wav|mp4)$/.test(extension(f.name))){
          const view=el('a','drop-btn'+(got.length>1?'':' drop-main'),T('Открыть','Ашу'));
          view.href=f.url;view.target='_blank';view.rel='noopener';
          row.append(view);
        }
        row.append(button(T('Скачать','Жүктеу'),'download',()=>save(f),'drop-btn'));
        list.append(row);
      }
      inbox.hidden=false;
    }
    async function begin(){
      say(T('Готовим код…','Код дайындалуда…'));
      frame.dataset.wait='';
      let room,expiry;
      const fail=()=>{
        if(gone) return;
        clearTimeout(expiry);
        pair.dataset.off='';
        say(navigator.onLine?T('Быстрая передача сейчас недоступна.','Жылдам жіберу қазір қолжетімсіз.'):T('Нет интернета на этом компьютере.','Бұл компьютерде интернет жоқ.'),'bad');
        helpOffline.open=true;
        const retry=()=>{window.removeEventListener('online',retry);if(gone||!again.isConnected) return;again.remove();delete pair.dataset.off;begin();};
        const again=button(T('Повторить','Қайталау'),'redo',retry,'drop-btn drop-main');
        // The phone has just shared its internet: the code comes without a click
        window.addEventListener('online',retry);
        live.after(again);
      };
      try{
        room=await receive({
          onPhone(){
            linked=true;clearTimeout(expiry);
            host.dataset.linked='';pair.hidden=true;more.hidden=false;work.hidden=false;
            if(ring.box.hidden) phoneIcon.hidden=false;
            tell(T('Телефон подключён. Выберите на нём файлы.','Телефон қосылды. Телефоннан файлдарды таңдаңыз.'),'ok');
          },
          onProgress(a,b){phoneIcon.hidden=true;ring.set(a,b);tell(T('Получаем файлы…','Файлдар қабылдануда…'));},
          onBad(){ring.hide();phoneIcon.hidden=false;tell(T('Файлы пришли повреждёнными. Отправьте их ещё раз.','Файлдар бүлініп жетті. Қайта жіберіңіз.'),'bad');},
          onFiles(rows){
            const fresh=rows.map(f=>{
              const mime=rules.types[extension(f.name)];
              return {name:f.name,size:f.size,url:URL.createObjectURL(f.blob.slice(0,f.blob.size,mime))};
            });
            got.unshift(...[...fresh].reverse());
            phoneIcon.hidden=true;ring.done();
            draw();
            tell(fresh.length>1?T('Готово! Файлы скачиваются. Если браузер спросит, нажмите «Разрешить».','Дайын! Файлдар жүктелуде. Браузер сұраса, «Рұқсат беру» түймесін басыңыз.')
              :T('Готово! Файл в папке «Загрузки».','Дайын! Файл «Жүктемелер» қалтасында.'),'ok');
            // The teacher has just sent them here on purpose, so they are saved without another click
            (async()=>{for(const f of fresh){save(f);await new Promise(r=>setTimeout(r,350));}})();
          }
        });
        if(gone) return room.close();
        session=room;
        await QRCode.toCanvas(canvas,location.origin+'/send'+(document.documentElement.lang==='kk'?'?lang=kk':'')+'#'+room.code+'.'+room.print,{errorCorrectionLevel:'M',margin:2,scale:12,color:{dark:'#0f1f3d',light:'#ffffff'}});
        digits.textContent=room.code.slice(0,4)+' '+room.code.slice(4);
        room.ready.then(()=>{
          if(gone || linked) return;
          delete frame.dataset.wait;
          say(T('Файл сам придёт сюда. Ждём телефон','Файл осында өзі келеді. Телефон күтілуде'),'wait');
          // An abandoned page stops asking the server
          expiry=setTimeout(()=>{
            if(gone || linked) return;
            room.close();session=null;pair.dataset.off='';
            say(T('Код устарел.','Кодтың мерзімі өтті.'));
            const renew=()=>{document.removeEventListener('pointermove',renew);if(gone||!again.isConnected) return;again.remove();delete pair.dataset.off;begin();};
            const again=button(T('Показать новый код','Жаңа код көрсету'),'redo',renew,'drop-btn drop-main');
            // The teacher is back at the computer: a new code comes without a click
            document.addEventListener('pointermove',renew);
            live.after(again);
          },900000);
        },fail);
      }catch{fail();}
    }
    begin();
  }

  function phone(){
    const title=el('h1','',T('Отправить на компьютер','Компьютерге жіберу')),stage=el('div','drop-stage'),ring=gauge();
    const card=el('section','drop-card drop-phone');
    card.append(ring.box,live,stage);
    host.append(title,card);
    other(T('Это компьютер? Показать код','Бұл компьютер ме? Кодты көрсету'),'pc');
    let queue=files,target=readCode(code),busy=false;
    const names=()=>queue.length>3?countFiles(queue.length):queue.map(f=>f.name).join(', ');
    const why={
      service:T('Быстрая передача сейчас недоступна. Проверьте интернет и повторите.','Жылдам жіберу қазір қолжетімсіз. Интернетті тексеріп, қайталаңыз.'),
      code:T('Компьютер с таким кодом не найден. Проверьте код на экране компьютера.','Мұндай коды бар компьютер табылмады. Компьютер экранындағы кодты тексеріңіз.'),
      gone:T('Страница на компьютере закрыта. Откройте её снова и наведите камеру на новый код.','Компьютердегі бет жабылған. Оны қайта ашып, камераны жаңа кодқа бағыттаңыз.'),
      lost:T('Связь прервалась. Файлы не отправлены, попробуйте ещё раз.','Байланыс үзілді. Файлдар жіберілмеді, қайталап көріңіз.'),
      bad:T('Компьютер не смог прочитать файлы. Отправьте их ещё раз.','Компьютер файлдарды оқи алмады. Қайта жіберіңіз.'),
      wifi:T('Больше 25 МБ можно передать только в одной сети Wi-Fi с компьютером. Подключитесь к ней или отправьте файлы частями.','25 МБ-тан артығын тек компьютермен бір Wi-Fi желісінде жіберуге болады. Сол желіге қосылыңыз немесе файлдарды бөліп жіберіңіз.')
    };
    const explain=e=>why[e.message]||why.lost;

    function ask(){
      ring.hide();
      stage.replaceChildren();
      if(queue.length) stage.append(el('p','drop-note',T('Отправим: ','Жіберіледі: ')+names()));
      const lead=el('p','drop-lead',T('На компьютере откройте Ustaz\u00a0Lab и нажмите «Передать файл». Наведите телефон на код.','Компьютерде Ustaz\u00a0Lab ашып, «Файл жіберу» түймесін басыңыз. Телефонды кодқа бағыттаңыз.'));
      const form=el('form','drop-form'),label=el('label','',T('Код с компьютера','Компьютердегі код')),input=el('input');
      input.inputMode='numeric';input.autocomplete='off';input.required=true;input.maxLength=11;input.placeholder='1234 5678';
      label.append(input);
      const go=button(T('Подключить','Қосу'),null,null);go.type='submit';
      form.append(label,go);
      form.onsubmit=e=>{
        e.preventDefault();
        target=readCode(input.value);
        if(target){stopCamera();connect();}
        else say(T('В коде 8 цифр.','Кодта 8 сан бар.'),'bad');
      };
      const scan=button(T('Сканировать код','Кодты сканерлеу'),'qrcode',()=>camera(scan),'drop-btn drop-main drop-big');
      const typed=el('details','drop-typed');
      typed.append(el('summary','',T('Ввести код цифрами','Кодты санмен енгізу')),form);
      stage.append(lead,scan,typed);
      return scan;
    }
    async function camera(scan){
      scan.disabled=true;
      let media;
      try{
        media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
        const video=el('video'),view=el('div','drop-view');
        view.append(video);
        video.muted=true;video.playsInline=true;video.srcObject=media;
        let on=true;
        stopCamera=()=>{on=false;media.getTracks().forEach(t=>t.stop());view.remove();scan.hidden=false;scan.disabled=false;stopCamera=()=>{};};
        if(gone || !scan.isConnected) return stopCamera();
        say('');scan.hidden=true;scan.after(view);
        await video.play();
        const canvas=el('canvas'),g=canvas.getContext('2d',{willReadFrequently:true});
        // The phone's own reader is the best one. The spare one takes a small picture, then a large one: grain of a dim room is lost in the small.
        const own=await window.BarcodeDetector?.getSupportedFormats?.().then(f=>f.includes('qr_code')?new BarcodeDetector({formats:['qr_code']}):null).catch(()=>null);
        let turn=0;
        const read=async()=>{
          const text=(await own?.detect(video).catch(()=>[]))?.[0]?.rawValue;
          if(text) return text;
          const k=Math.min(1,[420,900,600][turn++%3]/Math.max(video.videoWidth,video.videoHeight));
          canvas.width=video.videoWidth*k;canvas.height=video.videoHeight*k;
          g.drawImage(video,0,0,canvas.width,canvas.height);
          const frame=g.getImageData(0,0,canvas.width,canvas.height);
          return jsQR(frame.data,frame.width,frame.height,{inversionAttempts:'dontInvert'})?.data;
        };
        const look=async()=>{
          if(!on) return;
          if(video.videoWidth){
            const text=await read().catch(()=>'');
            if(!on) return;
            const found=text?.startsWith(location.origin+'/send')&&readCode(text);
            if(found){target=found;stopCamera();connect();return;}
          }
          setTimeout(look,120);
        };
        look();
      }catch{
        media?.getTracks().forEach(t=>t.stop());
        scan.disabled=false;
        const typed=stage.querySelector('details');
        if(typed) typed.open=true;
        say(T('Камера недоступна. Введите 8 цифр кода.','Камера қолжетімсіз. 8 сандық кодты енгізіңіз.'),'bad');
      }
    }
    // The buttons are there at once: while the teacher looks for a file, the phone connects
    async function connect(){
      const early=!queue.length;
      if(early) choose();else{stage.replaceChildren(el('p','drop-note',names()));}
      say(T('Подключаемся к компьютеру…','Компьютерге қосылуда…'),'wait');
      try{
        const room=await join({...target,onBye(){session=null;delete host.dataset.linked;if(!gone){target=null;ask();say(why.gone,'bad');}}});
        if(gone) return room.close();
        session=room;
        host.dataset.linked='';
        if(queue.length) transfer();else say(T('Компьютер подключён','Компьютер қосылды'),'ok');
      }catch(e){
        if(gone) return;
        if(e.message==='service'){
          stage.replaceChildren(button(T('Повторить','Қайталау'),'redo',connect,'drop-btn drop-main drop-big'));
        }else if(e.message==='code' && target?.print){
          // The code was scanned, so there is nothing to retype: one button tries again, the chosen files stay
          stage.replaceChildren(button(T('Повторить','Қайталау'),'redo',connect,'drop-btn drop-main drop-big'),
            button(T('Сканировать код заново','Кодты қайта сканерлеу'),'qrcode',()=>{target=null;say('');camera(ask());}));
          return say(T('Компьютер не ответил. Проверьте, что на нём открыта страница с кодом и есть интернет.','Компьютер жауап бермеді. Онда код беті ашық әрі интернет бар екенін тексеріңіз.'),'bad');
        }else ask();
        say(explain(e),'bad');
      }
    }
    function picker(text,icon,cls,camera){
      const input=el('input');
      input.type='file';input.hidden=true;
      if(camera){input.accept='image/*';input.setAttribute('capture','environment');}
      else{input.accept=accept;input.multiple=true;}
      input.onchange=()=>{queue=Array.from(input.files);input.value='';if(!queue.length) return;
        if(session) transfer();
        else{stage.replaceChildren(el('p','drop-note',names()));say(T('Подключаемся к компьютеру…','Компьютерге қосылуда…'),'wait');}};
      const b=button(text,icon,()=>input.click(),'drop-btn drop-big '+cls);
      stage.append(b,input);
      return b;
    }
    function choose(done){
      if(!done) ring.hide();
      stage.replaceChildren();
      picker(done?T('Отправить ещё','Тағы жіберу'):T('Выбрать фото или файл','Фото не файл таңдау'),'folder-open','drop-main');
      picker(T('Сделать фото','Суретке түсіру'),'camera','',true);
      stage.append(el('p','drop-note',T('Можно выбрать сразу несколько.','Бірден бірнешеуін таңдауға болады.')));
    }
    async function transfer(again){
      if(busy) return;
      const wrong=queue.filter(f=>!Object.hasOwn(rules.types,extension(f.name))||!f.size);
      if(wrong.length){
        say(T('Этот формат не поддерживается: ','Бұл пішімге қолдау жоқ: ')+wrong.map(f=>f.name).join(', '),'bad');
        queue=[];choose();return;
      }
      if(queue.length>100 || queue.reduce((n,f)=>n+f.size,0)>rules.max){
        say(T('За один раз можно до 100 файлов и 99 МБ. Отправьте частями.','Бір жолы 100 файлға және 99 МБ-қа дейін. Бөліп жіберіңіз.'),'bad');
        queue=[];choose();return;
      }
      stage.replaceChildren(el('p','drop-note',names()));
      say(T('Отправляем. Не закрывайте страницу.','Жіберілуде. Бетті жаппаңыз.'));
      ring.set(0,1);
      busy=true;
      // A sleeping screen would break the connection
      const awake=await navigator.wakeLock?.request('screen').catch(()=>null);
      let error;
      try{await session.send(queue,(a,b)=>ring.set(a,b));}catch(e){error=e;}
      awake?.release().catch(()=>{});
      busy=false;
      if(gone || !session) return;
      if(!error){
        ring.done();
        say(T('Готово! На компьютере: ','Дайын! Компьютерде: ')+countFiles(queue.length),'ok');
        queue=[];choose(true);
        return;
      }
      // One short break in the network should not bother the teacher
      if(error.message==='lost' && again!==true) return transfer(true);
      ring.hide();
      say(explain(error),'bad');
      stage.replaceChildren(button(T('Отправить ещё раз','Қайта жіберу'),'redo',()=>transfer(),'drop-btn drop-main drop-big'),
        button(T('Выбрать другие файлы','Басқа файлдарды таңдау'),'folder-open',()=>{queue=[];choose();}));
    }
    if(target) connect();
    else{
      // Someone who opened this page on a phone came to scan, so the camera starts without one more button
      const scan=ask();
      if(device().phone && navigator.mediaDevices?.getUserMedia) camera(scan);
    }
  }
}
