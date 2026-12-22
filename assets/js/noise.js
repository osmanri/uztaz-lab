// Only the loudness is measured, the sound is never recorded or sent.
import {T,el,icon,btn,field,input,load,save} from './kit.js?v=1';
import {stage} from './more.js?v=1';
const KEY='ul_noise',host=document.getElementById('app'),state={limit:55,...load(KEY,{})};const keep=()=>save(KEY,state);
const bad=el('p','kit-bad');bad.hidden=true;
const range=input(state.limit,{type:'range',min:20,max:90,step:5});range.oninput=()=>{state.limit=+range.value;keep();};
const go=btn(T('Включить шумомер','Шу өлшегішті қосу'),'microphone',start,'main big');
host.replaceChildren(el('section','kit-card',go,bad,field(T('Когда предупреждать: левее строже, правее мягче','Қашан ескерту: солға қатаң, оңға жұмсақ'),range),el('p','kit-note',icon('info-circle'),' ',T('Звук не записывается и никуда не отправляется, измеряется только громкость.','Дыбыс жазылмайды және ешқайда жіберілмейді, тек қаттылығы өлшенеді.'))));
async function start(){
  go.disabled=true;bad.hidden=true;let mic;
  try{mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});}
  catch{bad.hidden=false;bad.textContent=T('Микрофон недоступен. Подключите его и разрешите доступ в браузере.','Микрофон қолжетімсіз. Оны қосып, браузерде рұқсат беріңіз.');go.disabled=false;return;}
  go.disabled=false;
  const ctx=new (window.AudioContext||window.webkitAudioContext)(),an=ctx.createAnalyser();an.fftSize=2048;ctx.createMediaStreamSource(mic).connect(an);ctx.resume();
  stage(T('Шумомер','Шу өлшегіш'),(body,foot)=>{
    const ring=el('div','noise-ring'),word=el('p','big-q'),quiet=el('p','noise-quiet'),buf=new Float32Array(an.fftSize);word.setAttribute('role','status');
    ring.append(el('i'),word);body.append(ring,quiet);let level=0,loud=0,calm=0,best=0,was=performance.now(),kind='';
    foot.append(btn(T('Строже','Қатаңырақ'),'minus',()=>{state.limit=Math.max(20,state.limit-5);range.value=state.limit;keep();}),btn(T('Мягче','Жұмсағырақ'),'plus',()=>{state.limit=Math.min(90,state.limit+5);range.value=state.limit;keep();}));
    const t=setInterval(()=>{
      an.getFloatTimeDomainData(buf);let s=0;for(const v of buf) s+=v*v;
      const db=20*Math.log10(Math.sqrt(s/buf.length)||1e-6),now=performance.now(),dt=(now-was)/1000;was=now;
      const v=Math.max(0,Math.min(100,(db+65)*100/55));level+=(v-level)*(v>level?.35:.12);
      loud=level>state.limit?loud+dt:0;
      // A cough is not noise: the warning comes after a second and a half
      const next=loud>1.5?'loud':level>state.limit*.8?'mid':'calm';
      if(loud>1.5) calm=0;else{calm+=dt;best=Math.max(best,calm);}
      ring.style.setProperty('--v',(.55+level/220).toFixed(3));
      if(next!==kind){kind=next;body.dataset.noise=kind;word.textContent=kind==='loud'?T('Тише, пожалуйста','Тыныш болайық'):kind==='mid'?T('Чуть тише','Сәл ақырын'):T('Хорошо','Жақсы');}
      const line=T('Тишина держится: ','Тыныштық уақыты: ')+Math.floor(calm/60)+':'+String(Math.floor(calm%60)).padStart(2,'0')+T(' · лучший результат: ',' · үздік нәтиже: ')+Math.floor(best/60)+':'+String(Math.floor(best%60)).padStart(2,'0');
      if(quiet.textContent!==line) quiet.textContent=line;
    },100);
    return ()=>{clearInterval(t);for(const x of mic.getTracks()) x.stop();ctx.close().catch(()=>{});};
  },'noise-stage');
}
