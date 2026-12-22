// One helper button for all tools in /app: full screen, a code for pupils' phones, a timer and the class list.
// It stays outside the exercise: no answers, scores or settings of the tool are read or changed.
(() => {
  'use strict';
  const q=new URLSearchParams(location.search),slug=(/^\/app\/([a-z0-9-]+)\.html$/.exec(location.pathname)||[])[1];
  if(!slug||q.get('embed')==='1'||window.top!==window) return;
  const kk=()=>/^k[kz]/.test(document.documentElement.lang)||window.UL_I18N?.lang==='kk',T=(a,b)=>kk()?b:a;
  const FIELDS={randomizer:['groupParticipantsInput','singleNamesInput'],spinner:['namesInput']};
  const el=(tag,cls,...kids)=>{const e=document.createElement(tag);if(cls) e.className=cls;e.append(...kids.filter(Boolean));return e;};
  const ic=n=>{const i=el('i','fa fa-'+n);i.setAttribute('aria-hidden','true');return i;};
  const btn=(text,name,run)=>{const b=el('button','tp-btn',name&&ic(name),el('span','',text));b.type='button';b.dataset.an='none';b.onclick=run;return b;};
  function init(){
    const root=el('div','tp-root'),panel=el('div','tp-panel'),clock=el('button','tp-clock'),open=el('button','tp-open','•••');
    root.dataset.noi18n='';panel.hidden=true;clock.hidden=true;open.type=clock.type='button';open.dataset.an=clock.dataset.an='none';
    open.setAttribute('aria-expanded','false');panel.id='tpPanel';open.setAttribute('aria-controls','tpPanel');panel.setAttribute('role','group');
    const label=()=>{const t=T('Помощник урока','Сабақ көмекшісі');open.setAttribute('aria-label',t);open.title=t;panel.setAttribute('aria-label',t);};label();
    new MutationObserver(()=>{label();if(!panel.hidden) menu();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
    const show=on=>{panel.hidden=!on;open.setAttribute('aria-expanded',String(on));if(on) menu();};
    open.onclick=()=>show(panel.hidden);
    document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!root.contains(e.target)) show(false);});
    root.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.stopPropagation();show(false);open.focus();}});
    let end=0,tick=0;
    function timer(min){
      clearInterval(tick);end=min?Date.now()+min*6e4:0;clock.hidden=!min;clock.removeAttribute('data-end');if(!min) return;
      const step=()=>{const s=Math.max(0,Math.ceil((end-Date.now())/1000));clock.textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0');if(!s){clearInterval(tick);clock.dataset.end='';beep();}};
      clock.setAttribute('aria-label',T('Таймер. Нажмите, чтобы убрать','Таймер. Алып тастау үшін басыңыз'));step();tick=setInterval(step,250);show(false);
    }
    clock.onclick=()=>timer(0);
    let audio;
    function beep(){try{audio??=new (window.AudioContext||window.webkitAudioContext)();[0,.35,.7].forEach(t=>{const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=740;g.gain.setValueAtTime(.18,audio.currentTime+t);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+t+.3);o.connect(g).connect(audio.destination);o.start(audio.currentTime+t);o.stop(audio.currentTime+t+.3);});}catch{/* silent */}}
    function menu(){
      const full=!!document.fullscreenElement,rows=[];
      if(document.documentElement.requestFullscreen) rows.push(btn(full?T('Выйти из полного экрана','Толық экраннан шығу'):T('На весь экран','Толық экран'),full?'compress':'expand',()=>{(full?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>{});show(false);}));
      rows.push(btn(T('Открыть на телефонах учеников','Оқушы телефонында ашу'),'qrcode',code));
      if(FIELDS[slug]) rows.push(btn(T('Вставить список класса','Сынып тізімін қою'),'users',people));
      const t=el('div','tp-row',...[1,3,5,10].map(m=>btn(m+T(' мин',' мин'),'',()=>{audio??=window.AudioContext&&new AudioContext();timer(m);})));
      panel.replaceChildren(...rows,el('b','',T('Таймер поверх урока','Сабақ үстіндегі таймер')),t);
    }
    // Pupils scan from their desks, so the code fills the screen
    async function code(){
      const url=location.origin+location.pathname+(kk()?'?lang=kk':''),c=el('canvas'),box=el('dialog','tp-code'),close=btn(T('Закрыть','Жабу'),'times',()=>box.close());
      const title=el('b','',T('Наведите камеру телефона на код','Телефон камерасын кодқа бағыттаңыз'));title.id='tpCodeTitle';box.setAttribute('aria-labelledby',title.id);
      box.append(title,c,el('p','',T('Нажмите надпись, которая появится на телефоне.','Телефонда шыққан жазуды басыңыз.')),close);
      if(/^(localhost|127\.)/.test(location.hostname)||!navigator.onLine) close.before(el('p','',T('Нужен интернет на телефонах.','Телефондарда интернет керек.')));
      box.onclose=()=>{box.remove();open.focus();};
      show(false);root.append(box);box.showModal();
      try{const {QRCode}=await import('/assets/js/transfer-vendor.js?v=1');await QRCode.toCanvas(c,url,{errorCorrectionLevel:'M',margin:3,scale:16});c.removeAttribute('style');c.setAttribute('role','img');c.setAttribute('aria-label',url);}
      catch{c.replaceWith(el('p','',url));}
    }
    function people(){
      const store=window.ULPrivate?.local,t=el('textarea');t.rows=7;t.setAttribute('aria-label',T('Список класса','Сынып тізімі'));t.placeholder=T('Каждое имя с новой строки','Әр есім жаңа жолдан');
      try{const a=JSON.parse(store.getItem('ul_names'));if(Array.isArray(a)) t.value=a.join('\n');}catch{/* no list yet */}
      panel.replaceChildren(el('b','',T('Список класса','Сынып тізімі')),t,btn(T('Вставить','Қою'),'check',()=>{
        const list=t.value.split(/\n/).map(s=>s.trim().slice(0,40)).filter(Boolean).slice(0,45);if(!list.length){t.focus();return;}
        try{store.setItem('ul_names',JSON.stringify(list));}catch{/* the list still goes into the tool */}
        for(const id of FIELDS[slug]){const f=document.getElementById(id);if(f){f.value=list.join('\n');f.dispatchEvent(new Event('input',{bubbles:true}));f.dispatchEvent(new Event('change',{bubbles:true}));}}
        show(false);
      }),btn(T('Назад','Артқа'),'arrow-left',menu));t.focus();
    }
    root.append(clock,panel,open);document.body.append(root);
    // In full screen of one element only that element is visible, so the button moves into it
    document.addEventListener('fullscreenchange',()=>{const f=document.fullscreenElement;(f&&f!==document.documentElement&&!/^(VIDEO|CANVAS|IFRAME|DIALOG)$/.test(f.tagName)?f:document.body).append(root);});
  }
  if(document.body) init();else document.addEventListener('DOMContentLoaded',init,{once:true});
})();
