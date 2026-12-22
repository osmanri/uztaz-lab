// Live subtitles for a lesson: for pupils who hear badly or are still learning the language.
// The speech is recognised by the browser's own service, so the teacher is told where the sound goes before the start.
import {T,KK,el,icon,btn,field,choice,load,save,copy} from './kit.js?v=1';
import {stage,download,today} from './more.js?v=1';
const KEY='ul_captions',host=document.getElementById('app'),Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
const state={lang:KK?'kk-KZ':'ru-RU',size:2,...load(KEY,{})};let said=[];
const keep=()=>save(KEY,state);
function draw(){
  const out=el('section','kit-card');out.hidden=!said.length;
  if(said.length){
    const text=said.join('\n'),c=btn(T('Скопировать','Көшіру'),'copy',()=>copy(text,c));
    out.append(el('h2','',T('Текст урока','Сабақ мәтіні')),el('div','cap-text',...said.map(s=>el('p','',s))),el('p','kit-note',T('Проверьте текст: программа иногда слышит не то слово. После закрытия страницы он исчезнет.','Мәтінді тексеріңіз: бағдарлама кейде сөзді қате естиді. Бет жабылғанда ол жойылады.')),el('div','kit-row',c,btn(T('Скачать файл','Файлды жүктеу'),'download',()=>download(new Blob(['\ufeff'+text],{type:'text/plain;charset=utf-8'}),'urok-'+today()+'.txt'))));
  }
  host.replaceChildren(el('section','kit-card',el('div','kit-grid',field(T('На каком языке вы говорите','Қай тілде сөйлейсіз'),choice([['kk-KZ','Қазақша'],['ru-RU','Русский'],['en-US','English']],state.lang,v=>{state.lang=v;keep();})),field(T('Размер букв','Әріп өлшемі'),choice([[1,T('Обычный','Қалыпты')],[2,T('Крупный','Үлкен')],[3,T('Очень крупный','Өте үлкен')]],state.size,v=>{state.size=+v;keep();}))),
    el('p','kit-note',icon('info-circle'),' ',T('Речь в текст переводит ваш браузер: звук уходит на сервер его создателя (в Chrome это Google). Говорите только сами, без имён и личных сведений об учениках. Сайт звук не получает и не хранит.','Сөзді мәтінге браузеріңіз айналдырады: дыбыс оны жасаушының серверіне жіберіледі (Chrome-да бұл Google). Тек өзіңіз сөйлеңіз, оқушылардың аты мен жеке мәліметін айтпаңыз. Сайт дыбысты алмайды және сақтамайды.')),
    Speech?btn(T('Понятно, начать','Түсінікті, бастау'),'microphone',start,'main big'):el('p','kit-bad',T('Этот браузер не умеет распознавать речь. Откройте страницу в Chrome или Edge.','Бұл браузер сөзді тани алмайды. Бетті Chrome немесе Edge браузерінде ашыңыз.'))),out);
}
function start(){
  stage(T('Субтитры','Субтитр'),(body,foot,close)=>{
    let on=true,fails=0;
    const old=el('div','cap-old'),now=el('p','cap-now',T('Говорите…','Сөйлеңіз…')),note=el('p','cap-note');body.append(old,now,note);body.dataset.size=state.size;note.setAttribute('role','status');
    const r=new Speech();r.lang=state.lang;r.continuous=true;r.interimResults=true;
    r.onresult=e=>{
      let live='';fails=0;note.textContent='';
      for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript.trim();if(!t) continue;if(e.results[i].isFinal){said.push(t[0].toUpperCase()+t.slice(1));old.append(el('p','',said.at(-1)));while(old.children.length>12) old.firstChild.remove();}else live+=t+' ';}
      now.textContent=live;body.scrollTop=body.scrollHeight;
    };
    r.onerror=e=>{
      if(e.error==='no-speech'||e.error==='aborted') return;
      if(['not-allowed','service-not-allowed','audio-capture'].includes(e.error)){on=false;note.textContent=T('Микрофон недоступен. Разрешите его в браузере и начните снова.','Микрофон қолжетімсіз. Браузерде рұқсат беріп, қайта бастаңыз.');}
      else if(e.error==='language-not-supported'){on=false;note.textContent=T('Этот браузер не знает выбранный язык.','Бұл браузер таңдалған тілді білмейді.');}
      else{fails++;note.textContent=T('Нет связи с распознаванием. Проверьте интернет.','Тану қызметімен байланыс жоқ. Интернетті тексеріңіз.');}
    };
    // Browsers stop listening after a pause: go on until the teacher closes the screen
    r.onend=()=>{if(on&&fails<5) setTimeout(()=>{try{if(on) r.start();}catch{/* already listening */}},300+fails*1000);};
    try{r.start();}catch{note.textContent=T('Не удалось включить микрофон.','Микрофон қосылмады.');}
    foot.append(btn('A+','',()=>{state.size=Math.min(3,state.size+1);body.dataset.size=state.size;keep();}),btn('A−','',()=>{state.size=Math.max(1,state.size-1);body.dataset.size=state.size;keep();}));
    return ()=>{on=false;r.onend=null;try{r.abort();}catch{/* closed */}draw();};
  },'cap-stage');
}
draw();
