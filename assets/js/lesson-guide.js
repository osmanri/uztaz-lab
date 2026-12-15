import {T,el,action} from './lesson-files.js?v=5';

export function guide(host){
  const routes=[
    [T('С телефона','Телефоннан'),'mobile-alt',[
      T('Для передачи рядом откройте сайт заранее на обоих устройствах. Дождитесь «Сайт готов» и подключите их к одной сети Wi-Fi.','Екі құрылғыда сайтты алдын ала ашып, дайын болғанын күтіңіз. Бір Wi-Fi желісіне қосыңыз.'),
      T('Выберите файлы. Придумайте отдельные логин и пароль папки. На ПК нажмите «Принять на ПК».','Файлдарды таңдаңыз. Қалтаға жеке логин мен құпиясөз қойыңыз. Компьютерде «Компьютерде қабылдау» таңдаңыз.'),
      T('Считайте QR с ПК, затем покажите ответный QR камере компьютера. Без камеры используйте USB.','Компьютердегі QR кодты оқып, жауап QR кодын компьютер камерасына көрсетіңіз. Камера болмаса USB қолданыңыз.')],0],
    [T('На компьютере','Компьютерде'),'desktop',[
      T('Чтобы принять файлы без интернета, заранее откройте сайт и дождитесь «Сайт готов». Подключитесь к одной сети Wi-Fi с телефоном.','Сайтты алдын ала ашып, дайын болғанын күтіңіз. Телефонмен ортақ Wi-Fi желісіне қосылыңыз.'),
      T('Покажите QR телефону. На ПК отсканируйте ответный QR или откройте файл .ulpc через USB.','QR кодын телефонға көрсетіңіз. Жауап QR кодын оқыңыз немесе USB арқылы .ulpc файлын ашыңыз.'),
      T('Введите логин и пароль папки с телефона. На общем ПК не сохраняйте папку. После урока удалите скачанные копии.','Телефонда қойылған логин мен құпиясөзді енгізіңіз. Ортақ компьютерде қалтаны сақтамаңыз. Сабақтан кейін жүктелген көшірмелерді өшіріңіз.')],1],
    [T('Без интернета','Интернетсіз'),'lock',[
      T('Откройте тот же браузер, где уже сохранили папку. Введите её отдельный логин и пароль.','Қалтаны сақтаған браузерді ашып, қалта логині мен құпиясөзін енгізіңіз.'),
      T('Выберите документ и нажмите «Скачать оригинал». Если папки здесь нет, передайте её с телефона по Wi-Fi или USB.','Құжатты таңдап, «Түпнұсқаны жүктеу» басыңыз. Қалта жоқ болса, телефоннан Wi-Fi немесе USB арқылы жіберіңіз.')],2],
    [T('Через аккаунт','Аккаунт арқылы'),'cloud',[
      T('С интернетом войдите на телефоне и загрузите файлы. На своём ПК войдите тем же способом и включите сохранение на личном устройстве.','Интернетпен телефоннан кіріп, файлдарды жүктеңіз. Жеке компьютерде сол тәсілмен кіріп, сақтауды қосыңыз.'),
      T('Нажмите «Обновить», выберите класс или «На завтра», затем «Проверить готовность». Оставайтесь в аккаунте на личном ПК.','«Жаңарту» басып, сыныпты немесе «Ертеңге» таңдаңыз. Дайындықты тексеріңіз. Жеке компьютерде аккаунттан шықпаңыз.'),
      T('Без сети откройте «Мои материалы» в том же браузере. Доступны только копии, сохранённые здесь. На общем ПК используйте временный вход.','Желісіз сол браузерде «Менің материалдарым» ашыңыз. Тек сақталған көшірмелер ашылады. Ортақ компьютерде уақытша кіріңіз.')],-1]
  ];
  const help=el('details',null,'lf-guide'),summary=el('summary',T('Как открыть файлы без интернета?','Файлдарды интернетсіз қалай ашуға болады?'));
  const content=el('div',null,'lf-row');
  const sharing=el('p',T('На Android установите Ustaz Lab через Chrome. Если приложение появится в меню «Поделиться», отправьте документ туда и выберите, что с ним сделать.','Android жүйесінде Chrome арқылы Ustaz Lab орнатыңыз. «Бөлісу» мәзірінде қолданба шықса, құжатты жіберіп, әрекетті таңдаңыз.'));
  function choices(){
    sharing.hidden=false;content.replaceChildren();
    for(const route of routes){
      const b=action(route[0],()=>step(route,0));
      b.prepend(el('i',null,'fa fa-'+route[1]));content.append(b);
    }
  }
  function step(route,i){
    sharing.hidden=true;
    const [,icon,steps,target]=route;
    const p=el('p',steps[i]);p.setAttribute('aria-live','polite');
    const back=action(T('Назад','Артқа'),()=>i?step(route,i-1):choices());
    const go=action(i+1<steps.length?T('Далее →','Келесі →'):target<0?T('К аккаунту','Аккаунтқа'):host.querySelectorAll('.near-tabs button')[target].textContent,()=>{
      if(i+1<steps.length)return step(route,i+1);
      help.open=false;choices();
      const b=host.querySelectorAll('.near-tabs button')[target];
      if(!b){location.hash='tfPanel';return;}
      if(b&&b.getAttribute('aria-expanded')!=='true')b.click();
      (b||document.getElementById('tfPanel')).scrollIntoView({block:'center'});
    },'tf-main');
    content.replaceChildren(el('i',null,'fa fa-'+icon+' lf-art'),el('strong',route[0]+' · '+(i+1)+' / '+steps.length),p,back,go);go.focus({preventScroll:true});
  }
  help.append(summary,content,sharing);host.before(help);choices();
  function followGuide(){
    if(location.hash==='#guide'){help.open=true;help.scrollIntoView({block:'center'});}
    else if(location.hash)help.open=false;
  }
  window.addEventListener('hashchange',followGuide);
  followGuide();
}

// Android Web Share Target. Nothing is uploaded until the teacher explicitly submits.
export function receiveShare(host){
  if(!location.hash.startsWith('#incoming-'))return;
  const token=location.hash.slice(10);
  history.replaceState(null,'',location.pathname);
  const box=el('div',null,'lf-guide');
  document.getElementById('matIncoming').append(box);
  box.textContent=T('Если документы не появились, выберите их через «Отправить с телефона».','Құжаттар шықпаса, «Телефоннан жіберу» арқылы таңдаңыз.');
  const port=new MessageChannel();
  port.port1.onmessage=({data})=>{
    if(!data?.length)return;
    const transfer=new DataTransfer();
    for(const file of data)transfer.items.add(file);
    const discard=action(T('Отменить','Болдырмау'),()=>box.remove());
    const send=action(T('Передать на ПК','Компьютерге жіберу'),()=>{
      document.getElementById('matFiles').hidden=true;
      document.getElementById('matTransfer').hidden=false;
      const b=host.querySelector('button');
      if(b.getAttribute('aria-expanded')!=='true')b.click();
      host.querySelector('form input[type=file]').files=transfer.files;box.remove();window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    const upload=action(T('Загрузить в аккаунт','Аккаунтқа жүктеу'),()=>{
      const pick=document.getElementById('tfPick');
      if(!pick||document.querySelector('#tfActions button').disabled){
        note.textContent=T('Войдите с интернетом, дождитесь обновления и повторите.','Интернетпен кіріп, жаңартуды күтіп, қайталаңыз.');return;
      }
      pick.files=transfer.files;pick.dispatchEvent(new Event('change'));box.remove();
    });
    const note=el('p');
    box.replaceChildren(el('p',data.map(f=>f.name).join(', ')),send,upload,discard,note);
    box.scrollIntoView({block:'center'});
    window.addEventListener('teacher-exit',()=>box.remove(),{once:true});
  };
  navigator.serviceWorker?.controller?.postMessage({type:'take-share',token},[port.port2]);
}
