// Screens of the quick transfer: /send on the computer and on the phone, and the "Share" menu on /my.
import {QRCode} from './transfer-vendor.js?v=1';
import {extension} from './files-store.js?v=1';
import {receive,join,readCode,rules} from './drop-room.js?v=2';
import {canLine} from './drop-line.js?v=1';
import {T,el,icon,button,readCamera} from './drop-ui.js?v=1';
import {ways,wizard,names} from './drop-offline.js?v=1';
import {device} from './device.js?v=1';

const accept=Object.keys(rules.types).map(t=>'.'+t).concat('image/*').join(',');
const size=n=>n<1048576?Math.max(1,Math.round(n/1024))+T(' КБ',' КБ'):(n/1048576).toFixed(1).replace('.',',')+T(' МБ',' МБ');
function countFiles(n){
  const a=n%10,b=n%100;
  return n+' '+T(a===1&&b!==11?'файл':a>1&&a<5&&(b<12||b>14)?'файла':'файлов','файл');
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
const paint=(canvas,text,errorCorrectionLevel='M')=>QRCode.toCanvas(canvas,text,{errorCorrectionLevel,margin:2,scale:12,color:{dark:'#0f1f3d',light:'#ffffff'}});
const page=()=>location.origin+'/send'+(document.documentElement.lang==='kk'?'?lang=kk':'');
// Without internet the code holds the whole introduction of the computer
const readOffer=text=>/#~([\w-]{70,400})$/.exec(text||'')?.[1]||'';
const hasCamera=async()=>{
  if(!canLine()||!navigator.mediaDevices?.getUserMedia) return false;
  try{return (await navigator.mediaDevices.enumerateDevices()).some(d=>d.kind==='videoinput');}catch{return false;}
};
// A reloaded page keeps its code, so the phone finds the same computer. The note lives only in this tab.
const KEEP=1800000;
function remembered(){const d=history.state?.drop;return d&&Date.now()-d.at<KEEP?d:null;}
function remember(saved){try{history.replaceState({...history.state,drop:saved&&{...saved,at:Date.now()}},'');}catch{/* the code will be new */}}
// A copied tab remembers the same code: only one of them may use it
async function own(code,until){
  if(!navigator.locks) return true;
  for(let i=0;i<4;i++){
    const mine=await new Promise(done=>{navigator.locks.request('drop-'+code,{ifAvailable:true},l=>{done(Boolean(l));return l?until:undefined;}).catch(()=>done(true));});
    if(mine) return true;
    await new Promise(r=>setTimeout(r,250));
  }
  return false;
}

export function mountDrop(host,{role,files=[],code='',onRole}={}){
  host.replaceChildren();
  host.classList.add('drop');
  host.setAttribute('data-noi18n','');
  // Once two devices are linked, the "wrong device" switch only distracts
  delete host.dataset.linked;
  const live=el('p','drop-status');
  live.setAttribute('role','status');
  let session=null,stopCamera=()=>{},gone=false,release=()=>{};
  const held=new Promise(r=>{release=r;});
  const say=(text,kind='')=>{live.textContent=text;live.dataset.kind=kind;};
  function stop(){gone=true;stopCamera();session?.close();session=null;release();}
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
    const noNet=button(T('Нет интернета? Показать, что делать','Интернет жоқ па? Не істеу керегін көрсету'),'wifi',()=>help(),'drop-btn drop-nonet');
    const spare=el('div','drop-spare');spare.hidden=true;
    host.append(title,work,spare,inbox,pair,more,noNet,foot);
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
    let beat=0,watch,again=null,mode='net',at='';
    // Whatever happens, the screen says what is going on and shows the one thing to do
    const on={
      onPhone(){
        linked=true;host.dataset.linked='';
        if(mode==='net'&&session) remember(session.saved);
        if(ring.box.hidden) phoneIcon.hidden=false;
        show('on');
      },
      onState(state){if(!gone) show(state);},
      onProgress(a,b,[i,n]=[1,1]){
        beat=performance.now();work.hidden=false;
        phoneIcon.hidden=true;ring.set(a,b);
        tell(n>1?T('Получаем файл ','Файл қабылдануда: ')+i+T(' из ',' / ')+n:T('Получаем файл…','Файл қабылдануда…'));
        clearInterval(watch);
        watch=setInterval(()=>{
          if(ring.box.hidden||ring.box.dataset.done!==undefined) return clearInterval(watch);
          if(performance.now()-beat>6000&&at==='on') tell(T('Телефон замолчал. Подождите, всё продолжится само.','Телефон үнсіз қалды. Күте тұрыңыз, бәрі өзі жалғасады.'),'warn');
        },1000);
      },
      onBad(){ring.hide();phoneIcon.hidden=false;tell(T('Файл пришёл повреждённым. Телефон отправит его ещё раз.','Файл бүлініп жетті. Телефон оны қайта жібереді.'),'warn');},
      onFiles(rows,[i,n]=[1,1]){
        const fresh=rows.map(f=>{
          const mime=rules.types[extension(f.name)];
          return {name:f.name,size:f.size,url:URL.createObjectURL(f.blob.slice(0,f.blob.size,mime))};
        });
        got.unshift(...[...fresh].reverse());
        phoneIcon.hidden=true;ring.done();
        draw();
        tell(i<n?T('Получено ','Қабылданды: ')+i+T(' из ',' / ')+n:n>1||fresh.length>1?T('Готово! Файлы в папке «Загрузки». Если браузер спросит, нажмите «Разрешить».','Дайын! Файлдар «Жүктемелер» қалтасында. Браузер сұраса, «Рұқсат беру» түймесін басыңыз.')
          :T('Готово! Файл в папке «Загрузки».','Дайын! Файл «Жүктемелер» қалтасында.'),'ok');
        // The teacher has just sent them here on purpose, so they are saved without another click
        (async()=>{for(const f of fresh){save(f);await new Promise(r=>setTimeout(r,350));}})();
      }
    };
    function show(state){
      at=state;
      const receiving=!ring.box.hidden&&ring.box.dataset.done===undefined;
      if(state==='on'){
        host.dataset.linked='';pair.hidden=true;more.hidden=mode!=='net';work.hidden=false;noNet.hidden=true;spare.hidden=true;
        if(!receiving) tell(T('Телефон подключён. Выберите на нём файлы.','Телефон қосылды. Телефоннан файлдарды таңдаңыз.'),'ok');
      }else if(state==='away'){
        // The same code still works: the phone comes back by itself, or it is scanned once more
        delete host.dataset.linked;work.hidden=false;more.hidden=true;noNet.hidden=false;
        if(mode==='net'){pair.hidden=false;tell(T('Телефон отключился. Наведите его на код ещё раз.','Телефон ажырап қалды. Оны кодқа қайта бағыттаңыз.'),'warn');}
        else{ring.hide();phoneIcon.hidden=false;tell(T('Телефон отключился.','Телефон ажырап қалды.'),'warn');spare.replaceChildren(button(T('Соединить снова','Қайта қосу'),'redo',()=>byCamera(),'drop-btn drop-main drop-big'));spare.hidden=false;}
      }else if(state==='offline'){
        work.hidden=!linked;noNet.hidden=false;more.hidden=true;
        const text=T('На компьютере пропал интернет. Подождите, всё продолжится само.','Компьютерде интернет үзілді. Күте тұрыңыз, бәрі өзі жалғасады.');
        if(linked) tell(text,'warn');else say(text,'warn');
      }else if(!linked) say(T('Файл сам придёт сюда. Ждём телефон','Файл осында өзі келеді. Телефон күтілуде'),'wait');
    }
    function leave(){session?.close();session=null;again?.remove();again=null;linked=false;delete host.dataset.linked;}
    async function begin(fresh){
      mode='net';leave();
      delete pair.dataset.off;pair.hidden=false;noNet.hidden=false;spare.hidden=true;spare.replaceChildren();
      say(T('Готовим код…','Код дайындалуда…'));
      frame.dataset.wait='';
      let room,expiry;
      const offer=(text,run)=>{again?.remove();again=button(text,'redo',run,'drop-btn drop-main');live.after(again);};
      const fail=()=>{
        if(gone||room&&session!==room) return;
        clearTimeout(expiry);session=null;
        pair.dataset.off='';
        const retry=()=>{window.removeEventListener('online',retry);if(!gone&&again?.isConnected&&!session&&!spare.querySelector('[data-way=wire]')) begin();};
        offer(T('Повторить','Қайталау'),retry);
        // The phone has just shared its internet: the code comes without a click
        window.addEventListener('online',retry);
        if(navigator.onLine) say(T('Сайт не отвечает. Проверьте интернет.','Сайт жауап бермейді. Интернетті тексеріңіз.'),'bad');
        else help();
      };
      try{
        let saved=fresh?null:remembered();
        if(saved&&!await own(saved.code,held)) saved=null;
        room=await receive({...on,saved});
        if(gone) return room.close();
        session=room;
        if(!saved) own(room.code,held);
        remember(room.saved);
        await paint(canvas,page()+'#'+room.code+'.'+room.print);
        digits.textContent=room.code.slice(0,4)+' '+room.code.slice(4);
        room.ready.then(()=>{
          if(gone || linked || session!==room) return;
          delete frame.dataset.wait;
          show('');
          // An abandoned page stops asking the server
          expiry=setTimeout(()=>{
            if(gone || linked || session!==room) return;
            room.close();session=null;remember(null);pair.dataset.off='';
            say(T('Код устарел.','Кодтың мерзімі өтті.'));
            const renew=()=>{document.removeEventListener('pointermove',renew);if(!gone&&again?.isConnected&&!session) begin(true);};
            offer(T('Показать новый код','Жаңа код көрсету'),renew);
            // The teacher is back at the computer: a new code comes without a click
            document.addEventListener('pointermove',renew);
          },900000);
        },fail);
      }catch{fail();}
    }
    // ---- no internet: a large choice, then one step at a time
    async function help(){
      stopCamera();
      const back=()=>help(),close=()=>{spare.hidden=true;spare.replaceChildren();if(session) pair.hidden=linked;else begin();noNet.hidden=false;};
      const put=(...x)=>{spare.replaceChildren(...x);spare.hidden=false;pair.hidden=true;noNet.hidden=true;spare.scrollIntoView({block:'nearest'});};
      const list=[[...names.wire(),()=>put(wizard('wire',{back,end:[T('Готово','Дайын'),close]}))]];
      if(await hasCamera()) list.push([...names.camera(),()=>put(sameWifi(back))]);
      list.push([...names.share(),()=>put(wizard('share',{back,end:[T('Сделано, показать код','Дайын, кодты көрсету'),()=>{leave();close();}]}))]);
      if(gone) return;
      const box=ways(list);
      if(navigator.onLine) box.append(button(T('Интернет есть, вернуться к коду','Интернет бар, кодқа оралу'),'arrow-left',close,'drop-link'));
      put(box);
    }
    function sameWifi(back){
      const box=el('section','drop-card drop-wizard'),row=el('div','drop-row');
      box.append(el('h2','drop-step',T('Телефон и компьютер подключены к одному Wi-Fi? Интернет в нём не нужен.','Телефон мен компьютер бір Wi-Fi-ға қосылған ба? Онда интернет болмаса да болады.')));
      row.append(button(T('Да, к одному','Иә, бір желіге'),'check',()=>byCamera(),'drop-btn drop-big drop-main'),
        button(T('Нет или не знаю','Жоқ немесе білмеймін'),null,()=>box.replaceWith(wizard('share',{back,end:[T('Сделано, дальше','Дайын, әрі қарай'),()=>byCamera()]})),'drop-btn drop-big'));
      box.append(row,button(T('Назад','Артқа'),'arrow-left',back,'drop-link'));
      return box;
    }
    // The computer shows its code, the phone answers with its own code to the computer's camera
    async function byCamera(){
      leave();mode='camera';stopCamera();
      const box=el('section','drop-card drop-meet'),left=el('div'),right=el('div'),mine=el('canvas','drop-qr'),shell=el('div','drop-frame'),view=el('div','drop-view drop-mirror'),state=el('p','drop-status');
      state.setAttribute('role','status');
      shell.append(mine);
      left.append(el('h2','',T('1. Наведите камеру телефона на этот код','1. Телефон камерасын осы кодқа бағыттаңыз')),shell);
      right.append(el('h2','',T('2. Потом покажите экран телефона сюда','2. Содан кейін телефон экранын осында көрсетіңіз')),view,state);
      const bar=el('div','drop-row');
      bar.append(button(T('Не получается? Проводом','Болмай жатыр ма? Сыммен'),'plug',()=>{stopCamera();leave();mode='net';spare.replaceChildren(wizard('wire',{back:()=>help(),end:[T('Готово','Дайын'),()=>help()]}));},'drop-btn'));
      box.append(left,right,bar);
      spare.replaceChildren(box);spare.hidden=false;pair.hidden=true;work.hidden=true;noNet.hidden=true;
      const note=(text,kind='wait')=>{state.textContent=text;state.dataset.kind=kind;};
      note(T('Если браузер спросит про камеру, нажмите «Разрешить»','Браузер камера туралы сұраса, «Рұқсат беру» түймесін басыңыз'));
      try{
        let line;
        const answer=text=>/^~[\w-]{70,400}$/.test(text)&&text.slice(1);
        // The camera goes first: with it allowed, the browser tells the real address of the computer in the school network
        stopCamera=await readCamera({view,facing:'user',wanted:answer,found(text){
          note(T('Код прочитан, соединяем…','Код оқылды, қосылуда…'));
          line.accept(text).catch(()=>note(T('Код не подошёл. Наведите телефон на код слева ещё раз.','Код сай келмеді. Телефонды сол жақтағы кодқа қайта бағыттаңыз.'),'bad'));
          setTimeout(()=>{if(!gone&&!linked&&box.isConnected) byCamera();},20000);
        }});
        const room=await receive({...on,offline:true});
        if(gone||!box.isConnected) return room.close();
        session=room;
        line=await room.call();
        await paint(mine,page().split('?')[0]+'#~'+line.text,'L');
        note(T('Ждём телефон','Телефон күтілуде'));
      }catch(e){
        stopCamera();
        if(!gone&&box.isConnected) note(e.message==='network'?T('Компьютер не подключён к Wi-Fi. Подключите его и нажмите «Назад».','Компьютер Wi-Fi-ға қосылмаған. Қосып, «Артқа» түймесін басыңыз.')
          :T('Камера компьютера недоступна. Передайте файлы проводом.','Компьютер камерасы қолжетімсіз. Файлдарды сыммен жіберіңіз.'),'bad');
      }
    }
    if(location.hash==='#offline') help();else begin();
  }

  function phone(){
    const title=el('h1','',T('Отправить на компьютер','Компьютерге жіберу')),stage=el('div','drop-stage'),ring=gauge(),rescue=el('div','drop-rescue');
    const card=el('section','drop-card drop-phone');
    card.append(ring.box,live,stage,rescue);
    host.append(title,card);
    other(T('Это компьютер? Показать код','Бұл компьютер ме? Кодты көрсету'),'pc');
    let queue=files,busy=false,slow=0;
    let target=readCode(code)||(readOffer(code)?{offer:readOffer(code)}:null);
    const names3=()=>queue.length>3?countFiles(queue.length):queue.map(f=>f.name).join(', ');
    const why={
      gone:T('Связь с компьютером прервана. Наведите телефон на код ещё раз.','Компьютермен байланыс үзілді. Телефонды кодқа қайта бағыттаңыз.'),
      bad:T('Компьютер не смог прочитать файл. Отправьте его ещё раз.','Компьютер файлды оқи алмады. Қайта жіберіңіз.'),
      wifi:T('Файл больше 25 МБ. Подключите телефон и компьютер к одному Wi-Fi и отправьте ещё раз.','Файл 25 МБ-тан үлкен. Телефон мен компьютерді бір Wi-Fi-ға қосып, қайта жіберіңіз.')
    };
    const words={
      wait:[T('Подключаемся к компьютеру…','Компьютерге қосылуда…'),'wait'],
      on:[T('Компьютер подключён','Компьютер қосылды'),'ok'],
      offline:[T('На телефоне пропал интернет. Как только он появится, всё продолжится само.','Телефонда интернет үзілді. Ол қосылғанда бәрі өзі жалғасады.'),'warn'],
      away:[T('Компьютер не отвечает. Подождите, всё продолжится само.','Компьютер жауап бермейді. Күте тұрыңыз, бәрі өзі жалғасады.'),'warn'],
      silent:[T('Компьютер не отвечает. Проверьте, что на нём открыта страница с кодом.','Компьютер жауап бермейді. Онда код беті ашық екенін тексеріңіз.'),'warn'],
      closed:[T('Страница на компьютере закрыта. Откройте её снова и наведите телефон на код.','Компьютердегі бет жабылған. Оны қайта ашып, телефонды кодқа бағыттаңыз.'),'warn'],
      code:[T('Это код от другого компьютера. Наведите телефон на код ещё раз.','Бұл басқа компьютердің коды. Телефонды кодқа қайта бағыттаңыз.'),'bad']
    };
    const rescan=()=>button(T('Навести на код ещё раз','Кодқа қайта бағыттау'),'qrcode',()=>{drop();target=null;const scan=ask();if(navigator.mediaDevices?.getUserMedia) camera(scan);},'drop-btn drop-big');
    const without=()=>button(T('Нет интернета? Показать, что делать','Интернет жоқ па? Не істеу керегін көрсету'),'wifi',help,'drop-btn drop-nonet');
    function drop(){session?.close();session=null;busy=false;clearTimeout(slow);rescue.replaceChildren();delete host.dataset.linked;}
    // Breaks heal by themselves. The page only says what is happening, and offers one button when a person can help.
    function state(name){
      if(gone) return;
      if(name==='on') host.dataset.linked='';
      clearTimeout(slow);rescue.replaceChildren();
      if(name==='on'&&busy) say(T('Отправляем. Не закрывайте страницу.','Жіберілуде. Бетті жаппаңыз.'));
      else if(name==='on'&&ring.box.dataset.done!==undefined&&!ring.box.hidden) return;
      else say(...words[name]);
      if(['silent','closed','code'].includes(name)) rescue.append(rescan());
      if(name==='code'){stage.replaceChildren();busy=false;}
      if(name==='away') slow=setTimeout(()=>rescue.append(rescan()),8000);
      if(name==='offline') slow=setTimeout(()=>rescue.append(without()),4000);
    }

    function ask(){
      ring.hide();rescue.replaceChildren();
      stage.replaceChildren();
      if(queue.length) stage.append(el('p','drop-note',T('Отправим: ','Жіберіледі: ')+names3()));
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
      stage.append(lead,scan,typed,without());
      return scan;
    }
    async function camera(scan){
      scan.disabled=true;
      const view=el('div','drop-view');
      try{
        say('');scan.after(view);
        const end=await readCamera({view,facing:'environment',
          wanted:text=>text.startsWith(location.origin+'/send')&&(readCode(text)||readOffer(text)&&{offer:readOffer(text)}),
          found(next){stopCamera=()=>{};target=next;connect();}});
        stopCamera=()=>{end();scan.hidden=false;scan.disabled=false;stopCamera=()=>{};};
        if(gone || !scan.isConnected) return stopCamera();
        scan.hidden=true;
      }catch{
        view.remove();
        scan.disabled=false;
        const typed=stage.querySelector('details');
        if(typed) typed.open=true;
        say(T('Камера недоступна. Введите 8 цифр кода.','Камера қолжетімсіз. 8 сандық кодты енгізіңіз.'),'bad');
      }
    }
    // The buttons are there at once: while the teacher looks for a file, the phone connects
    function connect(){
      drop();
      if(target.offer) return meet();
      if(!queue.length) choose();
      session=join({...target,onState:state});
      if(queue.length) transfer();
    }
    // Without internet: the phone's own code is shown to the camera of the computer
    async function meet(){
      stage.replaceChildren();say(T('Готовим код…','Код дайындалуда…'),'wait');
      let linked=false;
      const mine=session=join({...target,onState(name){
        if(name==='on'&&!linked){linked=true;if(queue.length) transfer();else choose();}
        if(name==='closed') return failed(Error('gone'));
        if(linked) state(name);
      }});
      try{
        const text=await mine.answer;
        if(gone||session!==mine) return;
        const canvas=el('canvas','drop-qr'),frame=el('div','drop-frame');
        frame.append(canvas);
        await paint(canvas,'~'+text,'L');
        if(linked) return;
        stage.replaceChildren(frame,el('p','drop-note',T('Держите телефон перед экраном компьютера, на расстоянии ладони или двух.','Телефонды компьютер экранының алдында, бір-екі алақан қашықтықта ұстаңыз.')));
        say(T('Теперь покажите этот код камере компьютера','Енді осы кодты компьютер камерасына көрсетіңіз'),'wait');
      }catch{
        if(gone||session!==mine) return;
        drop();
        say(T('Телефон не подключён к Wi-Fi. Подключите его к той же сети, что и компьютер.','Телефон Wi-Fi-ға қосылмаған. Оны компьютермен бір желіге қосыңыз.'),'bad');
        stage.replaceChildren(button(T('Подключил, дальше','Қостым, әрі қарай'),'check',connect,'drop-btn drop-main drop-big'));
      }
    }
    function help(){
      stopCamera();say('');rescue.replaceChildren();
      const back=()=>{if(session){choose();state(session.state||'wait');}else ask();},put=(...x)=>stage.replaceChildren(...x);
      const list=[[...names.wire(),()=>put(wizard('wire',{back:help,end:[T('Готово','Дайын'),back]}))]];
      if(canLine()&&navigator.mediaDevices?.getUserMedia) list.push([...names.camera(),()=>{
        drop();target=null;
        const scan=ask();
        stage.querySelector('.drop-lead').textContent=T('На компьютере нажмите «Нет интернета?», потом «Без провода». Наведите телефон на код.','Компьютерде «Интернет жоқ па?», содан кейін «Сымсыз» түймесін басыңыз. Телефонды кодқа бағыттаңыз.');
        camera(scan);
      }]);
      put(ways(list),button(T('Назад','Артқа'),'arrow-left',back,'drop-link'));
    }
    function picker(text,icon,cls,camera){
      const input=el('input');
      input.type='file';input.hidden=true;
      if(camera){input.accept='image/*';input.setAttribute('capture','environment');}
      else{input.accept=accept;input.multiple=true;}
      input.onchange=()=>{queue=Array.from(input.files);input.value='';if(queue.length) transfer();};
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
    function failed(error){
      busy=false;ring.hide();
      if(error.message==='gone'){drop();target=null;ask();return say(why.gone,'bad');}
      say(why[error.message]||why.bad,'bad');
      stage.replaceChildren(button(T('Отправить ещё раз','Қайта жіберу'),'redo',()=>transfer(),'drop-btn drop-main drop-big'),
        button(T('Выбрать другие файлы','Басқа файлдарды таңдау'),'folder-open',()=>{queue=[];choose();}));
    }
    async function transfer(){
      if(busy) return;
      const wrong=queue.filter(f=>!Object.hasOwn(rules.types,extension(f.name))||!f.size);
      if(wrong.length){
        say(T('Этот формат не поддерживается: ','Бұл пішімге қолдау жоқ: ')+wrong.map(f=>f.name).join(', '),'bad');
        queue=[];choose();return;
      }
      if(queue.length>100 || queue.some(f=>f.size>rules.max)){
        say(T('За один раз можно до 100 файлов, каждый до 99 МБ.','Бір жолы 100 файлға дейін, әрқайсысы 99 МБ-қа дейін.'),'bad');
        queue=[];choose();return;
      }
      const mine=session,all=queue.length;
      stage.replaceChildren(el('p','drop-note',names3()));
      ring.set(0,1);
      busy=true;
      state(mine.state||'wait');
      // A sleeping screen would break the connection. It is asked for again when the teacher comes back to the page.
      let awake;
      const light=async()=>{if(!document.hidden&&busy) awake=await navigator.wakeLock?.request('screen').catch(()=>null);};
      light();document.addEventListener('visibilitychange',light);
      let error;
      const list=queue;
      try{await mine.send(list,(a,b,sent)=>{if(session!==mine) return;ring.set(a,b);if(sent) queue=list.slice(sent);});}catch(e){error=e;}
      document.removeEventListener('visibilitychange',light);awake?.release().catch(()=>{});
      // Another code was scanned meanwhile: the rest of the files leaves there
      if(gone || session!==mine) return;
      busy=false;
      if(error) return failed(error);
      ring.done();
      say(T('Готово! На компьютере: ','Дайын! Компьютерде: ')+countFiles(all),'ok');
      queue=[];choose(true);
    }
    if(target) connect();
    else if(location.hash==='#offline') help();
    else{
      // Someone who opened this page on a phone came to scan, so the camera starts without one more button
      const scan=ask();
      if(device().phone && navigator.mediaDevices?.getUserMedia) camera(scan);
    }
  }
}
