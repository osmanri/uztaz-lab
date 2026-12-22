// Application-level isolation on this origin. Pre-v2 keys and DBs are never adopted.
// This is not encryption, OS user isolation or revocation of an already open old client.
// This file is the first on every page, so what phones of 2020-2022 lack is added here (Android Chrome 80+, iOS 13.4+).
(function(){
  function add(o,name,f){if(o&&!o[name]) Object.defineProperty(o,name,{value:f,writable:true,configurable:true});}
  add(Object,'hasOwn',function(o,k){return Object.prototype.hasOwnProperty.call(o,k);});
  add(String.prototype,'replaceAll',function(a,b){return a instanceof RegExp?this.replace(a,b):this.split(a).join(typeof b==='function'?b(a):b);});
  [Array.prototype,String.prototype].concat(Object.getPrototypeOf(Uint8Array.prototype)).forEach(function(p){
    add(p,'at',function(i){i=Math.trunc(i)||0;return this[i<0?this.length+i:i];});});
  [Element.prototype,Document.prototype,DocumentFragment.prototype].forEach(function(p){
    add(p,'replaceChildren',function(){while(this.lastChild) this.removeChild(this.lastChild);this.append.apply(this,arguments);});});
  add(Promise,'any',function(list){return new Promise(function(ok,no){
    var all=Array.from(list),left=all.length;if(!left) no(new Error('none'));
    all.forEach(function(p){Promise.resolve(p).then(ok,function(){if(!--left) no(new Error('none'));});});});});
  if(window.AbortSignal) add(AbortSignal,'timeout',function(ms){var c=new AbortController();setTimeout(function(){c.abort();},ms);return c.signal;});
  if(window.crypto) add(crypto,'randomUUID',function(){
    var b=crypto.getRandomValues(new Uint8Array(16));b[6]=b[6]&15|64;b[8]=b[8]&63|128;
    var h=Array.from(b,function(x){return (x+256).toString(16).slice(1);}).join('');
    return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');});
})();
(() => {
  'use strict';
  // Vendored verbatim from lockfile fast-sha256 1.3.0 (Unlicense); see private-storage-LICENSE.txt.
  // Used only for discarding stale tab state, never for authenticating a user.
  const fingerprint=(()=>{const module={exports:{}};
!function(t){var e={};!function(e){"use strict";e.__esModule=true,e.digestLength=32,e.blockSize=64;var y=new Uint32Array([1116352408,1899447441,3049323471,3921009573,961987163,1508970993,2453635748,2870763221,3624381080,310598401,607225278,1426881987,1925078388,2162078206,2614888103,3248222580,3835390401,4022224774,264347078,604807628,770255983,1249150122,1555081692,1996064986,2554220882,2821834349,2952996808,3210313671,3336571891,3584528711,113926993,338241895,666307205,773529912,1294757372,1396182291,1695183700,1986661051,2177026350,2456956037,2730485921,2820302411,3259730800,3345764771,3516065817,3600352804,4094571909,275423344,430227734,506948616,659060556,883997877,958139571,1322822218,1537002063,1747873779,1955562222,2024104815,2227730452,2361852424,2428436474,2756734187,3204031479,3329325298]);function a(t,e,i,r,s){var n,h,a,f,o,u,d,v,p,c,g,l,b;while(s>=64){n=e[0];h=e[1];a=e[2];f=e[3];o=e[4];u=e[5];d=e[6];v=e[7];for(c=0;c<16;c++){g=r+c*4;t[c]=(i[g]&255)<<24|(i[g+1]&255)<<16|(i[g+2]&255)<<8|i[g+3]&255}for(c=16;c<64;c++){p=t[c-2];l=(p>>>17|p<<32-17)^(p>>>19|p<<32-19)^p>>>10;p=t[c-15];b=(p>>>7|p<<32-7)^(p>>>18|p<<32-18)^p>>>3;t[c]=(l+t[c-7]|0)+(b+t[c-16]|0)}for(c=0;c<64;c++){l=(((o>>>6|o<<32-6)^(o>>>11|o<<32-11)^(o>>>25|o<<32-25))+(o&u^~o&d)|0)+(v+(y[c]+t[c]|0)|0)|0;b=((n>>>2|n<<32-2)^(n>>>13|n<<32-13)^(n>>>22|n<<32-22))+(n&h^n&a^h&a)|0;v=d;d=u;u=o;o=f+l|0;f=a;a=h;h=n;n=l+b|0}e[0]+=n;e[1]+=h;e[2]+=a;e[3]+=f;e[4]+=o;e[5]+=u;e[6]+=d;e[7]+=v;r+=64;s-=64}return r}var r=function(){function t(){this.digestLength=e.digestLength;this.blockSize=e.blockSize;this.state=new Int32Array(8);this.temp=new Int32Array(64);this.buffer=new Uint8Array(128);this.bufferLength=0;this.bytesHashed=0;this.finished=false;this.reset()}t.prototype.reset=function(){this.state[0]=1779033703;this.state[1]=3144134277;this.state[2]=1013904242;this.state[3]=2773480762;this.state[4]=1359893119;this.state[5]=2600822924;this.state[6]=528734635;this.state[7]=1541459225;this.bufferLength=0;this.bytesHashed=0;this.finished=false;return this};t.prototype.clean=function(){for(var t=0;t<this.buffer.length;t++){this.buffer[t]=0}for(var t=0;t<this.temp.length;t++){this.temp[t]=0}this.reset()};t.prototype.update=function(t,e){if(e===void 0){e=t.length}if(this.finished){throw new Error("SHA256: can't update because hash was finished.")}var i=0;this.bytesHashed+=e;if(this.bufferLength>0){while(this.bufferLength<64&&e>0){this.buffer[this.bufferLength++]=t[i++];e--}if(this.bufferLength===64){a(this.temp,this.state,this.buffer,0,64);this.bufferLength=0}}if(e>=64){i=a(this.temp,this.state,t,i,e);e%=64}while(e>0){this.buffer[this.bufferLength++]=t[i++];e--}return this};t.prototype.finish=function(t){if(!this.finished){var e=this.bytesHashed;var i=this.bufferLength;var r=e/536870912|0;var s=e<<3;var n=e%64<56?64:128;this.buffer[i]=128;for(var h=i+1;h<n-8;h++){this.buffer[h]=0}this.buffer[n-8]=r>>>24&255;this.buffer[n-7]=r>>>16&255;this.buffer[n-6]=r>>>8&255;this.buffer[n-5]=r>>>0&255;this.buffer[n-4]=s>>>24&255;this.buffer[n-3]=s>>>16&255;this.buffer[n-2]=s>>>8&255;this.buffer[n-1]=s>>>0&255;a(this.temp,this.state,this.buffer,0,n);this.finished=true}for(var h=0;h<8;h++){t[h*4+0]=this.state[h]>>>24&255;t[h*4+1]=this.state[h]>>>16&255;t[h*4+2]=this.state[h]>>>8&255;t[h*4+3]=this.state[h]>>>0&255}return this};t.prototype.digest=function(){var t=new Uint8Array(this.digestLength);this.finish(t);return t};t.prototype._saveState=function(t){for(var e=0;e<this.state.length;e++){t[e]=this.state[e]}};t.prototype._restoreState=function(t,e){for(var i=0;i<this.state.length;i++){this.state[i]=t[i]}this.bytesHashed=e;this.finished=false;this.bufferLength=0};return t}();e.Hash=r;var c=function(){function t(t){this.inner=new r;this.outer=new r;this.blockSize=this.inner.blockSize;this.digestLength=this.inner.digestLength;var e=new Uint8Array(this.blockSize);if(t.length>this.blockSize){(new r).update(t).finish(e).clean()}else{for(var i=0;i<t.length;i++){e[i]=t[i]}}for(var i=0;i<e.length;i++){e[i]^=54}this.inner.update(e);for(var i=0;i<e.length;i++){e[i]^=54^92}this.outer.update(e);this.istate=new Uint32Array(8);this.ostate=new Uint32Array(8);this.inner._saveState(this.istate);this.outer._saveState(this.ostate);for(var i=0;i<e.length;i++){e[i]=0}}t.prototype.reset=function(){this.inner._restoreState(this.istate,this.inner.blockSize);this.outer._restoreState(this.ostate,this.outer.blockSize);return this};t.prototype.clean=function(){for(var t=0;t<this.istate.length;t++){this.ostate[t]=this.istate[t]=0}this.inner.clean();this.outer.clean()};t.prototype.update=function(t){this.inner.update(t);return this};t.prototype.finish=function(t){if(this.outer.finished){this.outer.finish(t)}else{this.inner.finish(t);this.outer.update(t,this.digestLength).finish(t)}return this};t.prototype.digest=function(){var t=new Uint8Array(this.digestLength);this.finish(t);return t};return t}();function t(t){var e=(new r).update(t);var i=e.digest();e.clean();return i}function d(t,e){var i=new c(t).update(e);var r=i.digest();i.clean();return r}function v(t,e,i,r){var s=r[0];if(s===0){throw new Error("hkdf: cannot expand more")}e.reset();if(s>1){e.update(t)}if(i){e.update(i)}e.update(r);e.finish(t);r[0]++}e.HMAC=c,e.hash=t,e["default"]=t,e.hmac=d;var p=new Uint8Array(e.digestLength);function i(t,e,i,r){if(e===void 0){e=p}if(r===void 0){r=32}var s=new Uint8Array([1]);var n=d(e,t);var h=new c(n);var a=new Uint8Array(h.digestLength);var f=a.length;var o=new Uint8Array(r);for(var u=0;u<r;u++){if(f===a.length){v(a,h,i,s);f=0}o[u]=a[f++]}h.clean();a.fill(0);s.fill(0);return o}function s(t,e,i,r){var s=new c(t);var n=s.digestLength;var h=new Uint8Array(4);var a=new Uint8Array(n);var f=new Uint8Array(n);var o=new Uint8Array(r);for(var u=0;u*n<r;u++){var d=u+1;h[0]=d>>>24&255;h[1]=d>>>16&255;h[2]=d>>>8&255;h[3]=d>>>0&255;s.reset();s.update(e);s.update(h);s.finish(f);for(var v=0;v<n;v++){a[v]=f[v]}for(var v=2;v<=i;v++){s.reset();s.update(f).finish(f);for(var p=0;p<n;p++){a[p]^=f[p]}}for(var v=0;v<n&&u*n+v<r;v++){o[u*n+v]=a[v]}}for(var u=0;u<n;u++){a[u]=f[u]=0}for(var u=0;u<4;u++){h[u]=0}s.clean();return o}e.hkdf=i,e.pbkdf2=s}(e);var i=e.default;for(var r in e)i[r]=e[r];"object"==typeof module&&"object"==typeof module.exports?module.exports=i:"function"==typeof define&&define.amd?define(function(){return i}):t.sha256=i}(this);
return module.exports;})();
  const API = 'teacher-session', OUT = 'teacher-signout', SLOT = 'ustaz:v2:tab';
  // Set only by the teacher's own click: "this is my device, keep my work here".
  const DEVICE = 'ustaz:v2:device';
  const route = location.pathname.replace(/\/index\.html$|\/$/g,'');
  const core = ['', '/lesson', '/sor-builder', '/sor-analysis', '/my', '/kk', '/ai', '/constructor', '/poll', '/quarter', '/parents', '/two-classes', '/homework', '/variants', '/chain', '/seating', '/photo-pdf', '/recall', '/ask', '/pace', '/captions', '/noise', '/reading', '/notebooks', '/missed', '/awards', '/kit'].includes(route);
  const pinned = 'https://jsxloooowamqgmclhjos.supabase.co';
  const allowed = new Set(['ul_lang', API, OUT, 'teacher-last-active']);
  let local, tab;
  try {local=window.localStorage;} catch {}
  try {tab=window.sessionStorage;} catch {}
  const read = (s,k) => {try{return s?.getItem(k)||'';}catch{return '';}};
  const snapshot = () => JSON.stringify([read(tab,API), read(local,API), read(local,OUT)]);
  const initial = snapshot(), [ts,ls,exit] = JSON.parse(initial);
  let session, ambiguous=!!(ts && ls);
  try {session=JSON.parse(ts||ls||'null');}catch{ambiguous=true;}
  let scope=null, epoch=null, owner=null, phase='pending', expires=0, timer, renewTimer, proofRisk=false, reload=false;
  const uuid=v=>/^[0-9a-f-]{36}$/.test(v)?v:'';
  const deviceId=()=>uuid(read(local,DEVICE));
  function live(){
    if(phase==='revoked')return false;
    if(phase==='device' && scope!=='device:'+deviceId()){revoke();return false;}
    if(snapshot()!==initial || (owner && (Date.now()>=expires || !navigator.onLine))) {revoke();return false;}
    return true;
  }
  function revoke(){
    if(phase==='revoked')return;
    phase='revoked';scope=epoch=owner=null;clearTimeout(timer);clearTimeout(renewTimer);
    document.documentElement.style.visibility='hidden';
    window.dispatchEvent(new Event('ul:clear-data'));
    if(!reload){reload=true;setTimeout(()=>location.reload(),0);}
  }
  function interact(e){if(!live()){e.preventDefault();e.stopImmediatePropagation();}}
  ['click','input','submit','keydown','beforeprint','copy'].forEach(k=>window.addEventListener(k,interact,true));
  window.addEventListener('teacher-exit',revoke,true);
  window.addEventListener('storage',e=>{
    if(e.key===OUT && e.newValue!==null){try{tab?.removeItem(API);}catch{}revoke();}
    else if(!e.key || e.key===API || e.key===DEVICE)live();
    else if((phase==='verified' || phase==='device') && live()){
      const prefix='ustaz:v2:'+scope+':local:';
      if(e.key.startsWith(prefix))window.dispatchEvent(new CustomEvent('ul:private-change',{detail:e.key.slice(prefix.length)}));
    }
  },true);
  window.addEventListener('offline',()=>{if(owner)revoke();});
  window.addEventListener('pagehide',e=>{if(e.persisted)document.documentElement.style.visibility='hidden';});
  window.addEventListener('pageshow',e=>{if(e.persisted)revoke();else live();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)live();});
  // The binding only discards stale temporary work; it is never used to open a durable account.
  // No auth token is copied to another storage record.
  function temporary(binding) {
    const key=SLOT+(core?':core':':tools');
    let slot=null;try{slot=JSON.parse(read(tab,key)||'null');}catch{}
    const prior = slot && slot.binding===binding && /^[0-9a-f-]{36}$/.test(slot.id) && !window.opener;
    const id=prior?slot.id:crypto.randomUUID();
    if(!prior)tab.setItem(key,JSON.stringify({binding,id}));
    epoch=id;scope='tab:'+id;phase='temporary';
  }
  function initTemp(binding){try{temporary(binding);}catch{phase='unavailable';scope=null;}}
  function device(){if(phase==='temporary'){scope='device:'+deviceId();phase='device';}}
  const under=(s,p)=>{const out=[];for(let i=0;i<s.length;i++){const k=s.key(i);if(k?.startsWith(p))out.push(k);}return out;};
  // Same key kept twice: lists of records are joined, anything else stays as already kept.
  function joined(kept,fresh){
    if(kept===null)return fresh;
    try{
      const a=JSON.parse(kept),b=JSON.parse(fresh);
      if(![a,b].every(l=>Array.isArray(l) && l.every(x=>x?.id)))return kept;
      const ids=new Set(a.map(x=>x.id));
      return JSON.stringify([...b.filter(x=>!ids.has(x.id)),...a]);
    }catch{return kept;}
  }
  // Guest only, and only on request. Takes the work of this tab along; pre-v2 records are not touched.
  function keep(){
    if(!live())return false;
    if(phase==='device')return true;
    if(phase!=='temporary' || ts || ls || !local)return false;
    const had=deviceId(),id=had||crypto.randomUUID(),to='ustaz:v2:device:'+id+':local:',undo=[];
    try{
      for(const slot of [':core',':tools']){
        let s=null;try{s=JSON.parse(read(tab,SLOT+slot)||'null');}catch{}
        if(!uuid(s?.id) || s.binding!==JSON.stringify(['guest',exit]))continue;
        const from='ustaz:v2:tab:'+s.id+':local:';
        for(const k of under(tab,from)){
          const target=to+k.slice(from.length),before=local.getItem(target);
          undo.push([target,before]);local.setItem(target,joined(before,tab.getItem(k)));
        }
      }
      if(!had)local.setItem(DEVICE,id);
    }catch{
      for(const [k,v] of undo)try{v===null?local.removeItem(k):local.setItem(k,v);}catch{}
      return false;
    }
    device();window.dispatchEvent(new Event('ul:kept'));
    return true;
  }
  // Erases only what this mode has saved, then starts clean.
  function forget(){
    if(!live() || phase!=='device')return false;
    const id=deviceId();
    for(const k of under(local,'ustaz:v2:device:'+id+':'))local.removeItem(k);
    for(const slot of [':core',':tools'])tab.removeItem(SLOT+slot);
    local.removeItem(DEVICE);revoke();
    return true;
  }
  // A lease is never extended by interaction, cached identity, or a delayed response.
  // The school/shared-PC inactivity policy is independent and is never refreshed here.
  async function proofEnd(){
    const {endpoint,anon}=await import('./files-config.js?v=1');
    if(endpoint!==pinned)return 0;
    const r=await fetch(endpoint+'/auth/v1/user',{method:'GET',headers:{apikey:anon,Authorization:'Bearer '+session.access_token},cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(4000)});
    if(r.status===401 || r.status===403)return 0;
    if(!r.ok)throw Error('Verification unavailable');
    const user=await r.json(),end=Number(session.expires_at)*1000;
    return user && typeof user.id==='string' && user.id===session.user.id &&
      Number.isFinite(end) && end>Date.now()?end:0;
  }
  function risk(value){
    if(proofRisk===value)return;
    proofRisk=value;window.dispatchEvent(new Event('ul:proof-risk'));
  }
  function grant(end){
    clearTimeout(timer);clearTimeout(renewTimer);
    const now=Date.now();
    expires=Math.min(end,now+15*60*1000);
    timer=setTimeout(revoke,Math.max(1,expires-now));
    if(route!=='/lesson' || phase!=='verified')return;
    risk(false);
    // Let the teacher keep a copy before an unrenewable token expires.
    const lead=60000,delay=Math.max(0,expires-now-lead);
    renewTimer=setTimeout(async()=>{
      if(!live())return;
      if(expires===end){risk(true);return;}
      try{
        const next=await proofEnd();
        if(!live())return; // logout, changed identity, offline or hard deadline wins
        if(!next){revoke();return;}
        grant(next);
      }catch{if(live())risk(true);} // hard deadline remains armed
    },delay);
  }
  function readyMode(){
    if(!ts && !ls){initTemp(JSON.stringify(['guest',exit]));if(deviceId())device();return Promise.resolve();}
    let bind;
    try{
      const bytes=new TextEncoder().encode(initial);
      bind=Array.from(fingerprint(bytes),b=>b.toString(16).padStart(2,'0')).join('');
    }catch{phase='unavailable';return Promise.resolve();}
    if(!core){
      const end=Number(session?.expires_at)*1000;
      const active=Number.isFinite(end)&&end>Date.now();
      initTemp('tool:'+active+':'+bind);
      if(active)timer=setTimeout(revoke,Math.min(end-Date.now(),2147483647));
      return Promise.resolve();
    }
    return (async()=>{
      if(!live())return;
      if(!ambiguous && core && session?.access_token && session?.user?.id && navigator.onLine){
        try {
          const end=await proofEnd();
          if(!live())return;
          if(!end || !navigator.onLine)throw Error('identity');
          initTemp((ts?'verified-shared:':'verified-personal:')+bind);
          if(!epoch)return;
          owner=session.user.id;
          if(!ts){scope='user:'+encodeURIComponent(owner);phase='verified';}
          grant(end);
          return;
        } catch {/* No stale/offline proof. Preserve durable data but don't open it. */}
      }
      if(live())initTemp('unverified:'+bind);
    })();
  }
  // Browsers may restore form values on Back even without BFCache. Do not let an
  // old history entry redisplay another session's form or persist its stale values.
  const back=performance.getEntriesByType('navigation')[0]?.type==='back_forward';
  if(back)document.documentElement.style.visibility='hidden';
  const mark='ulPrivateTabEpoch';
  const disableAutofill=node=>{
    if(node.nodeType!==1)return;
    if(node.matches('form,input:not([type=password]),textarea,select') && !node.hasAttribute('autocomplete'))node.setAttribute('autocomplete','off');
    node.querySelectorAll('form:not([autocomplete]),input:not([type=password]):not([autocomplete]),textarea:not([autocomplete]),select:not([autocomplete])').forEach(el=>el.setAttribute('autocomplete','off'));
  };
  new MutationObserver(rs=>{for(const r of rs)for(const n of r.addedNodes)disableAutofill(n);}).observe(document.documentElement,{subtree:true,childList:true});
  const ready=readyMode().then(()=>{
    if(!live())return;
    const previous=history.state?.[mark];
    try{history.replaceState({...history.state,[mark]:epoch},'');}catch{}
    if(back && (!epoch || previous!==epoch)){revoke();return;}
    if(back)requestAnimationFrame(()=>{if(live())document.documentElement.style.visibility='';});
  });
  function material(kind,k){
    if(!live() || !scope)throw Error('Private storage unavailable');
    const s=(phase==='verified' || phase==='device') && kind==='local'?local:tab;
    if(!s)throw Error('Storage denied');
    const ns=kind==='session'?'tab:'+epoch:scope;
    return [s,'ustaz:v2:'+ns+':'+kind+':',String(k)];
  }
  function facade(kind) {
    const native=kind==='local'?local:tab;
    const keys=()=>{const [s,p]=material(kind,'');const out=[];for(let i=0;i<s.length;i++){const k=s.key(i);if(k?.startsWith(p))out.push(k.slice(p.length));}return out;};
    return Object.freeze({
      get length(){return keys().length;},key:i=>keys()[i]??null,
      getItem(k){if(allowed.has(k))return native?.getItem(k)??null;
        if(!live() || !scope)return null;const [s,p,n]=material(kind,k);return s.getItem(p+n);},
      setItem(k,v){if(allowed.has(k)){native.setItem(k,String(v));if(k===API || k===OUT)live();return;}
        const [s,p,n]=material(kind,k);s.setItem(p+n,String(v));},
      removeItem(k){if(allowed.has(k)){native.removeItem(k);if(k===API || k===OUT)live();return;}
        const [s,p,n]=material(kind,k);s.removeItem(p+n);},
      clear(){const [s,p]=material(kind,'');for(const k of keys())s.removeItem(p+k);}
    });
  }
  window.ULPrivate=Object.freeze({ready,local:facade('local'),session:facade('session'),
    get mode(){return live()?phase:'revoked';},get verifiedId(){return live()?owner:null;},get proofAtRisk(){return proofRisk;},
    scopeId(){return live()?epoch:null;},get scope(){return live()?epoch:null;},
    get canKeep(){return live() && phase==='temporary' && !ts && !ls && !!local;},keep,forget,revoke});
  ready.then(()=>{
    function note(){
      if((!core && !location.pathname.startsWith('/app/')) || !live() || !document.body)return;
      const main=document.querySelector('main,[role="main"]');
      const title=main?.querySelector('h1')||document.querySelector('h1')||main?.querySelector('h2')||document.querySelector('header h2');
      if((!title && !main) || document.getElementById('privacyMode'))return;
      const el=document.createElement('p');el.id='privacyMode';el.dataset.noi18n='';
      el.style.cssText='font:inherit;font-size:.85rem;color:inherit;line-height:1.5;margin:.5rem 0';
      const kk=document.documentElement.lang==='kk'||read(local,'ul_lang')==='kk';
      const say=()=>{el.textContent=
        phase==='device'?(kk?'Жұмысыңыз осы құрылғыда сақталады.':'Работа сохраняется на этом устройстве.'):
        phase==='verified'?(kk?'Жұмысыңыз аккаунтыңызға сақталады.':'Работа сохраняется в вашем аккаунте.'):
        phase==='temporary'?(kk?'Жұмыс қойынды жабылғанша ғана сақталады. ':'Работа хранится, пока открыта эта вкладка. '):
        (kk?'Сақтау қолжетімсіз. Жұмысты жаппай тұрып жүктеңіз.':'Хранилище недоступно. Скачайте работу до закрытия.');};
      say();
      window.addEventListener('ul:kept',say);
      if(phase==='temporary' && !ts && !ls && local){
        const b=document.createElement('button');b.type='button';b.id='keepHere';
        b.textContent=kk?'Бұл менің құрылғым, осында сақтау':'Это моё устройство, сохранять здесь';
        b.style.cssText='font:inherit!important;font-weight:700!important;min-height:44px!important;width:auto!important;padding:6px 2px!important;margin:0!important;border:0!important;border-radius:4px!important;background:none!important;box-shadow:none!important;color:#1d4ed8!important;text-decoration:underline!important;text-underline-offset:.2em;cursor:pointer;white-space:normal;text-align:start';
        b.onclick=()=>{
          el.setAttribute('role','status');
          if(!keep())el.textContent=kk?'Браузер сақтауға рұқсат бермеді. Жұмысты жаппай тұрып жүктеңіз.':'Браузер не дал сохранить. Скачайте работу до закрытия.';
        };
        el.append(b);
      }else if(phase==='temporary')el.append(kk?'Аккаунт расталмады: жаппай тұрып көшірмесін жүктеңіз.':'Вход не подтверждён: скачайте копию до закрытия.');
      // A logo's horizontal flex row is not a place for a paragraph, especially at 320px.
      const header=title?.closest('header');
      if(header && !main?.contains(header)){
        el.style.cssText+=';box-sizing:border-box;min-inline-size:0;inline-size:100%;max-inline-size:88rem;overflow-wrap:anywhere;padding-inline:1rem;margin:.5rem auto';
        header.after(el);
      }else if(title)title.after(el);
      else main.prepend(el);
    }
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',note,{once:true});else note();
  });
})();
