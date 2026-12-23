// Quick transfer from a phone to a computer. The computer shows a QR code, the phone opens it with its own camera.
// A file is cut into numbered parts and the computer confirms each one. So nothing has to start again when a phone falls
// asleep, the Wi-Fi blinks or a page is reloaded: both sides find each other and only the missing parts are sent.
// Parts take the direct line (drop-line.js) while it is open, otherwise the server passes them on, encrypted. Nothing stays there.
import {line,canLine,shrink,grow} from './drop-line.js?v=1';
import {pack,unpack} from './offline-folder.js?v=2';
import {types} from './files-store.js?v=1';

const MB=1024*1024;
// Supabase accepts up to 256 KB in one message, the site's own server up to 1 MB
const SMALL=96*1024,LARGE=480*1024;
export const relayLimit=25*MB;
export const rules={max:99*MB,rounds:1,types:{...types,
  heic:'image/heic',heif:'image/heif',gif:'image/gif',csv:'text/csv',rtf:'application/rtf',odt:'application/vnd.oasis.opendocument.text',
  mp3:'audio/mpeg',m4a:'audio/mp4',wav:'audio/wav',mp4:'video/mp4',mov:'video/quicktime',zip:'application/zip'}};

const b64=bytes=>{
  let s='';
  for(let i=0;i<bytes.length;i+=8192) s+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(s);
};
const url64=bytes=>b64(bytes).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const raw=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));

// ---- keys. The QR carries a fingerprint of the computer's key, so nobody on the server can stand in for it.
export async function identity(saved){
  const kind={name:'ECDH',namedCurve:'P-256'};
  if(saved) return {key:await crypto.subtle.importKey('jwk',saved.jwk,kind,false,['deriveBits']),pub:saved.pub,saved};
  const pair=await crypto.subtle.generateKey(kind,true,['deriveBits']);
  const pub=b64(new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey)));
  return {key:pair.privateKey,pub,saved:{pub,jwk:await crypto.subtle.exportKey('jwk',pair.privateKey)}};
}
export async function fingerprint(pub){
  return url64(new Uint8Array(await crypto.subtle.digest('SHA-256',raw(pub))).subarray(0,16));
}
export async function shared(key,pub){
  const theirs=await crypto.subtle.importKey('raw',raw(pub),{name:'ECDH',namedCurve:'P-256'},false,[]);
  return b64(new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:theirs},key,256)));
}
export function newCode(){
  // Eight digits without modulo bias
  const n=new Uint32Array(1);
  do crypto.getRandomValues(n); while(n[0]>=4200000000);
  return String(n[0]%100000000).padStart(8,'0');
}
// "#12345678.fingerprint" from the QR, or a code typed by hand with any spaces. Phones keep a saved copy of the site,
// so the form of the code must not change: an older page has to read the code of a newer one, and the other way round
export function readCode(text){
  const m=/(?:^|#)\s*(\d[\d\s-]{6,12}\d)(?:\.([\w-]{22}))?\s*$/.exec(text||'');
  const code=m&&m[1].replace(/\D/g,'');
  return code?.length===8?{code,print:m[2]||''}:null;
}

const sleep=(ms,wake)=>new Promise(r=>{const t=setTimeout(r,ms);if(wake) wake(()=>{clearTimeout(t);r();});});

// The site's own server: letters are left in a box and collected by polling
export const newKey=()=>url64(crypto.getRandomValues(new Uint8Array(18)));
function viaSite(box,onMessage,pace,key=newKey(),onNet=()=>{}){
  let closed=false,wake=()=>{},up,down;
  const ready=new Promise((a,b)=>{up=a;down=b;});
  const call=(body,ms,keepalive,data)=>fetch('/api/drop',{method:'POST',headers:{'Content-Type':data?'application/octet-stream':'application/json'},
    body:data?new Blob([JSON.stringify(body)+'\n',data]):JSON.stringify(body),
    cache:'no-store',credentials:'omit',keepalive:!!keepalive,signal:AbortSignal.timeout(ms)}).then(r=>{if(!r.ok) throw Error(String(r.status));return r.json();});
  const nudge=()=>{if(!document.hidden) wake();};
  // Letters are numbered by their writer: the server may run in several copies that share only numbered entries
  const w=url64(crypto.getRandomValues(new Uint8Array(6))),readers=new Map(),sent=new Map();
  function sort({mail,heads={},items}){
    if(!mail) return items||[];
    const now=performance.now(),fresh=[];
    for(const name of [...Object.keys(heads),...mail.map(x=>x.w).filter(Boolean)]) if(!readers.has(name)) readers.set(name,{low:Math.max(0,(heads[name]||0)-3),got:new Set(),since:now});
    for(const x of mail){
      const r=readers.get(x.w);
      if(r){if(x.s<r.low||r.got.has(x.s)) continue;r.got.add(x.s);r.since=now;}
      fresh.push(x.m);
    }
    for(const [name,r] of readers){
      // A letter that never came must not hold back the next ones: its sender repeats it under a new number
      if(now-r.since>2500){if(r.got.size) r.low=Math.min(...r.got);else if(heads[name]>r.low+3) r.low=heads[name]-3;}
      while(r.got.delete(r.low)) r.low++;
    }
    return fresh;
  }
  document.addEventListener('visibilitychange',nudge);
  window.addEventListener('online',nudge);
  (async()=>{
    let misses=0;
    while(!closed){
      let items=[];
      try{items=sort(await call({box,key,at:Object.fromEntries([...readers].map(([n,r])=>[n,r.low]))},15000));misses=0;up();onNet(true);}
      catch(e){
        // No such address or a foreign box: this way will not open. Anything else is a bad connection, so keep trying.
        if(++misses===2) onNet(false);
        if(/^(404|405|409|501)$/.test(e.message) || misses===4) down(Error('service'));
        if(/^(404|405|409|501)$/.test(e.message)) return;
      }
      if(closed) return;
      for(const m of items) if(m&&typeof m.t==='string') onMessage(m);
      if(!items.length) await sleep(misses?Math.min(4000,500*misses):pace(),f=>{wake=f;});
    }
  })();
  return {
    ready,large:true,
    // True when the server has taken the letter
    async post(to,m,data){
      // The last word of a closing page is not numbered after the others: those still on their way are cut off with the page,
      // and the reader would wait for them. The browser may cut off a request too, so it goes twice.
      const last=m.t==='bye',letter=last?{box:to,m,w:url64(crypto.getRandomValues(new Uint8Array(6))),s:0}:{box:to,m,w,s:sent.get(to)||0};
      if(!last) sent.set(to,letter.s+1);
      if(last) try{navigator.sendBeacon?.('/api/drop',JSON.stringify(letter));}catch{/* the request below may still pass */}
      for(let i=0;i<3&&(!closed||last);i++){
        try{await call(letter,30000,last,data);wake();return true;}
        catch(e){if(/^4/.test(e.message)&&e.message!=='429') return false;await sleep(400*(i+1));}
      }
      return false;
    },
    wake:()=>wake(),
    close(){closed=true;wake();document.removeEventListener('visibilitychange',nudge);window.removeEventListener('online',nudge);}
  };
}
// Supabase Realtime, the spare way. Its library is large, so it is loaded only when the site's own server does not answer.
function viaChannel(code,onMessage){
  let client,channel,closed=false;
  const ready=(async()=>{
    const [{createClient},{endpoint,anon}]=await Promise.all([import('./files-vendor.js?v=1'),import('./files-config.js?v=1')]);
    if(closed) throw Error('gone');
    client=createClient(endpoint,anon,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    channel=client.channel('drop-'+code);
    channel.on('broadcast',{event:'m'},({payload})=>{if(payload&&typeof payload.t==='string') onMessage(payload);});
    await new Promise((resolve,reject)=>{
      let misses=0;
      const timer=setTimeout(()=>reject(Error('service')),10000);
      channel.subscribe(state=>{
        if(state==='SUBSCRIBED'){clearTimeout(timer);resolve();}
        else if(state==='CHANNEL_ERROR' && ++misses===2){clearTimeout(timer);reject(Error('service'));}
      });
    });
  })();
  function close(){
    closed=true;
    if(client){client.removeAllChannels().catch(()=>{});client.realtime.disconnect();}
  }
  ready.catch(close);
  return {ready,large:false,close,
    post:async(to,m,data)=>{try{await channel?.send({type:'broadcast',event:'m',payload:data?{...m,d:b64(new Uint8Array(data))}:m});return true;}catch{return false;}},wake(){}};
}
function open(code,box,onMessage,pace,key,onNet){
  const live=[],ways=[];
  let closed=false,late;
  const site=viaSite(box,onMessage,pace,key,ok=>onNet?.(ok||live.some(w=>w!==site)));
  const add=w=>{ways.push(w);w.ready.then(()=>{if(!closed){live.push(w);live.sort((a,b)=>b.large-a.large);}},()=>{});return w.ready;};
  const first=add(site),spare=new Promise((resolve,reject)=>{
    const start=()=>{clearTimeout(late);if(closed||ways[1]) return;add(viaChannel(code,onMessage)).then(resolve,reject);};
    late=setTimeout(start,5000);first.then(()=>clearTimeout(late),start);
  });
  return {
    ready:Promise.any([first,spare]).catch(()=>{throw Error('service');}),
    large:()=>!live.length||live[0].large,
    // Short messages take every open way, repeats are harmless. Parts of files take the first one.
    async post(to,m,data){
      if(data) return live[0]?live[0].post(to,m,data):false;
      return (await Promise.all(live.map(w=>w.post(to,m)))).some(Boolean);
    },
    wake(){for(const w of live) w.wake();},
    close(){closed=true;clearTimeout(late);for(const w of ways) w.close();}
  };
}
// A part on the direct line: number of the package, number of the part, place in it, bytes
const FRAME=60000;
function frame(n,i,at,data){
  const out=new Uint8Array(12+data.length),v=new DataView(out.buffer);
  v.setUint32(0,n);v.setUint32(4,i);v.setUint32(8,at);out.set(data,12);
  return out;
}

// ---- computer. `saved` is what a reloaded page remembers, so its code and the phones stay the same.
// onState: 'on' a phone is here, 'away' all phones are silent, 'offline' no internet on this computer
export async function receive({onPhone,onState=()=>{},onProgress,onFiles,onBad,saved,offline}){
  const me=await identity(saved?.me),code=saved?.code||newCode(),key=saved?.key||newKey(),peers=new Map(),born=performance.now();
  let closed=false,talk=-1e6,state='',net=true;
  // Letters may come late. By this mark a phone tells a page that has said goodbye from the same page opened again.
  const run=newKey().slice(0,6);
  const now=()=>performance.now();
  const busy=()=>[...peers.values()].some(p=>p.job&&!p.job.result&&p.job.parts&&now()-p.heard<20000);
  const direct=()=>[...peers.values()].some(p=>p.line?.open);
  // Quick while files travel or a phone is talking, calm while the page only waits
  const pace=()=>busy()&&!direct()?60:now()-talk<8000?250:direct()?5000:peers.size&&now()-talk<300000?1000:
    now()-born>300000?5000:document.hidden||now()-born>120000?3000:1000;
  const room=offline?null:open(code,code,m=>{handle(m).catch(()=>{});},pace,key,ok=>{net=ok;look();});

  function look(){
    if(closed) return;
    const here=[...peers.values()].some(p=>!p.gone&&now()-p.heard<(p.v>2?45000:600000));
    const next=!net&&!direct()?'offline':!peers.size?'':here?'on':'away';
    if(next!==state){state=next;onState(state);}
  }
  const watch=setInterval(look,2000);

  function callLine(id,peer){
    if(!room||!canLine()||peer.line||now()-peer.tried<(peer.tries>3?60000:5000)) return;
    peer.tried=now();peer.tries++;
    const k=peer.tries;
    const mine=peer.line=line({
      onOpen(){peer.tries=0;look();},onText:t=>hear(t,mine),onBytes:b=>bytes(peer,b),
      onDead(){if(peer.line===mine) peer.line=null;peer.draft=null;look();}
    });
    mine.k=k;
    mine.call().then(c=>room.post(id,{t:'line',k,c,from:'pc',id}),()=>mine.stop());
  }
  function hear(text,way){
    let m;try{m=JSON.parse(text);}catch{return;}
    handle(m,way).catch(()=>{});
  }
  async function handle(m,way){
    if(closed || !m || typeof m.id!=='string' || m.from!=='phone') return;
    let peer=peers.get(m.id);
    const say=msg=>{
      const p=peers.get(m.id),out={...msg,from:'pc',id:m.id};
      if(!(p?.line?.open&&p.line.send(JSON.stringify(out)))) room?.post(m.id,out);
    };
    if(m.t==='hi'){
      if(!peer){
        const secret=await shared(me.key,m.pub);
        peer=peers.get(m.id);
        if(!peer){
          // Reloaded pages leave old entries behind: the one silent for longest gives its place
          if(peers.size>=20){const [old,p]=[...peers].sort((a,b)=>a[1].heard-b[1].heard)[0];p.line?.stop();peers.delete(old);}
          peer={secret,v:m.v||1,job:null,line:null,tried:-1e6,tries:0,heard:now()};peers.set(m.id,peer);
          talk=now();onPhone();
        }
      }
      if(peer.left) return;
      peer.heard=now();peer.gone=false;
      if(way&&!peer.line) peer.line=way;
      say({t:'ok',pub:me.pub,v:3,run});
      if(m.v>2&&!m.line) callLine(m.id,peer);
      return look();
    }
    if(!peer) return;
    if(peer.left) return;
    peer.heard=now();
    if(m.t==='bye'){peer.gone=peer.left=true;if(!way) peer.line?.stop();return look();}
    if(m.t!=='line') talk=now();
    look();
    if(m.t==='lineok') return peer.line?.k===m.k?peer.line.accept(m.c).catch(()=>peer.line?.stop()):undefined;
    let job=peer.job;
    const ready=()=>say({t:'ready',n:job.n,h:job.parts?Array.from(job.parts.keys()).filter(i=>job.parts[i]):[]});
    if(m.t==='send'){
      if(job?.n!==m.n){
        if(!Number.isSafeInteger(m.size)||m.size<50||m.size>101*MB||(job&&!(m.n>job.n))) return;
        job=peer.job={n:m.n,size:m.size,parts:null,left:0,acks:[],q:Array.isArray(m.q)&&m.q.every(Number.isSafeInteger)?m.q:[1,1]};peer.draft=null;
      }
      if(job.result) return say({t:job.result,n:m.n});
      // Pages saved before this version ask for an address first; an empty one sends them the other way at once
      if(!(m.v>2)) return say({t:'offer',n:m.n,c:''});
      if(cut(job,m.p)) ready();
      return;
    }
    // A reloaded page has forgotten the package: the phone is asked to begin it again
    if(!job || job.n!==m.n) return m.t==='part'&&!(job?.n>m.n)?say({t:'again',n:m.n}):undefined;
    if(job.result) return say({t:job.result,n:job.n});
    if(m.t==='relay'){if(job.size<=relayLimit&&cut(job,m.p)) ready();return;}
    if(m.t==='part' && typeof m.d==='string') take(peer,job,m.i,raw(m.d),say);
  }
  function cut(job,p){
    if(job.parts) return true;
    if(p!==SMALL&&p!==LARGE) return false;
    job.part=p;job.left=Math.ceil(job.size/p);job.parts=Array(job.left).fill(null);
    return true;
  }
  const length=(job,i)=>Math.min(job.part,job.size-i*job.part);
  function take(peer,job,i,data,say){
    if(!job.parts || !Number.isInteger(i) || i<0 || i>=job.parts.length || data.length!==length(job,i)) return;
    if(!job.parts[i]){job.parts[i]=data;job.left--;onProgress(job.parts.length-job.left,job.parts.length,job.q);}
    if(peer.v>2){
      // Several confirmations share one letter
      job.acks.push(i);
      if(!job.timer) job.timer=setTimeout(()=>{job.timer=0;if(!closed) say({t:'got',n:job.n,l:job.acks.splice(0)});},peer.line?.open?20:80);
    }else say({t:'got',n:job.n,i});
    if(!job.left) finish(job,say);
  }
  function bytes(peer,buffer){
    if(closed||buffer.byteLength<13) return;
    const v=new DataView(buffer),n=v.getUint32(0),i=v.getUint32(4),at=v.getUint32(8),data=new Uint8Array(buffer,12),job=peer.job;
    peer.heard=talk=now();
    const id=[...peers].find(([,p])=>p===peer)?.[0];
    const say=msg=>{const out={...msg,from:'pc',id};if(!(peer.line?.open&&peer.line.send(JSON.stringify(out)))) room?.post(id,out);};
    if(!job||job.n<n){if(at===0) say({t:'again',n});return;}
    if(job.n!==n||job.result||!job.parts||i>=job.parts.length) return;
    const drafts=peer.draft=peer.draft||new Map(),whole=length(job,i);
    let d=drafts.get(i);
    if(at===0) drafts.set(i,d={buf:new Uint8Array(whole),got:0});
    // The line keeps the order, so a gap means a part that was begun again
    if(!d||d.got!==at||at+data.length>whole) return;
    d.buf.set(data,at);d.got+=data.length;
    if(d.got<whole) return;
    drafts.delete(i);
    take(peer,job,i,d.buf,say);
  }
  async function finish(job,say){
    if(job.busy || closed) return;
    job.busy=true;
    const peer=[...peers.values()].find(p=>p.job===job);
    let files;
    try{files=await unpack(new Blob(job.parts),peer.secret,rules);job.result='done';}
    catch{job.result='bad';}
    job.parts=null;
    say({t:job.result,n:job.n});
    if(closed) return;
    if(files) onFiles(files,job.q);else onBad();
  }
  function close(){
    if(closed) return;
    closed=true;clearInterval(watch);
    for(const [id,p] of peers){
      const bye={t:'bye',from:'pc',id,run};
      if(p.line?.open) p.line.send(JSON.stringify(bye));
      room?.post(id,bye);
    }
    setTimeout(()=>{for(const p of peers.values()) p.line?.stop();room?.close();},300);
  }
  room?.ready.catch(()=>{if(!direct()){closed=true;clearInterval(watch);room.close();}});
  // Without internet: a short text for the QR code, then the answer read from the phone's screen
  async function call(){
    const way=line({offline:true,patience:900000,onOpen(){},onText:t=>hear(t,way),
      onBytes:b=>{const p=[...peers.values()].find(x=>x.line===way);if(p) bytes(p,b);},
      onDead(){for(const p of peers.values()) if(p.line===way){p.line=null;p.gone=true;p.draft=null;}look();}});
    return {text:shrink(await way.call()),accept:t=>way.accept(grow(t,'answer')),stop:way.stop};
  }
  // The code can be shown at once: `ready` tells whether the server answered
  return {code,print:await fingerprint(me.pub),ready:room?room.ready:Promise.resolve(),close,call,saved:{me:me.saved,code,key}};
}

// ---- phone. The session keeps itself alive; `onState` tells the page what to say:
// 'wait' connecting, 'on', 'offline' no internet on the phone, 'silent' the computer never answered,
// 'away' it stopped answering, 'closed' its page was closed, 'code' it is not the computer from the QR
export function join({code,print,onState=()=>{},offer}){
  const id=crypto.randomUUID(),began=performance.now(),now=()=>performance.now();
  let me,secret,version=0,heard=0,closed=false,state='',net=true,wire=null,last=null,batch=0,job=null,left=false,ended='',timer,ring=()=>{};
  const me0=identity().then(x=>{me=x;});
  const alive=()=>Boolean(wire?.open);
  const room=offer?null:open(code,id,hear,()=>alive()?6000:job||!secret||left?300:3000,undefined,ok=>{net=ok;look();});
  function set(next){if(next!==state&&!closed){state=next;onState(next);ring();}}
  function look(){
    if(closed||state==='code') return;
    if(!room) return set(alive()?secret?'on':'wait':secret?'closed':'wait');
    const quiet=now()-heard;
    if(secret&&!left&&(alive()&&quiet<20000||net&&quiet<(job?12000:25000))) return set('on');
    if(!net&&!alive()) return set('offline');
    if(left) return set('closed');
    set(secret?'away':now()-began>25000?'silent':'wait');
  }
  function post(m,data){
    const out={...m,from:'phone',id};
    if(!data&&alive()&&wire.send(JSON.stringify(out))) return Promise.resolve(true);
    return room?room.post(code,out,data):Promise.resolve(false);
  }
  async function hear(m){
    if(closed || !m || m.from!=='pc' || m.id!==id) return;
    if(m.t==='ok'){
      if(!secret){
        if(print && await fingerprint(m.pub)!==print){set('code');return close(true);}
        secret=await shared(me.key,m.pub);
      }
      version=m.v||1;
    }
    if(m.t==='bye'){left=true;ended=m.run||'';return look();}
    if(left&&(m.t!=='ok'||ended&&m.run===ended)) return;
    heard=now();
    if(m.t==='ok') left=false;
    look();
    if(m.t==='line') return answer(m);
    if(job&&m.n===job.n) job.hear(m);
    ring();
  }
  const text=t=>{let m;try{m=JSON.parse(t);}catch{return;}hear(m);};
  async function answer({k,c}){
    if(!canLine()||last===k) return;
    last=k;wire?.stop();
    const mine=wire=line({onOpen:up,onText:text,onDead(){if(wire===mine) wire=null;ring();look();}});
    try{const sdp=await mine.answer(c);await room.post(code,{t:'lineok',k,c:sdp,from:'phone',id});}catch{mine.stop();}
  }
  function up(){beat();ring();look();}
  // A sign of life. It also finds the computer again after any break and asks for a new direct line.
  function beat(){
    clearTimeout(timer);
    if(closed) return;
    look();
    if(me) post({t:'hi',pub:me.pub,v:3,line:alive()});
    const calm=now()-Math.max(heard,began);
    timer=setTimeout(beat,state==='on'?job?4000:8000:calm>600000?15000:calm>60000?4000:1500);
  }
  const woke=()=>{if(!document.hidden){room?.wake();beat();}};
  document.addEventListener('visibilitychange',woke);
  window.addEventListener('online',woke);
  const watch=setInterval(look,1000);
  function close(quiet){
    if(closed) return;
    if(!quiet&&me) post({t:'bye'});
    closed=true;clearTimeout(timer);clearInterval(watch);ring();
    document.removeEventListener('visibilitychange',woke);window.removeEventListener('online',woke);
    setTimeout(()=>{wire?.stop();room?.close();},300);
  }
  const tick=(ms=200)=>new Promise(done=>{const t=setTimeout(end,ms);function end(){clearTimeout(t);ring=()=>{};done();}ring=end;});

  // One package. Leaves only with an answer of the computer; breaks in between are waited out.
  async function ship(blob,progress,q){
    const n=++batch,part=room&&!room.large()?SMALL:LARGE,count=Math.ceil(blob.size/part);
    const fly=new Map();
    let got=new Set(),ready=false,asked=-1e6,moved=now(),noLine=0,pulse=0,result='',queue=Promise.resolve();
    job={n,hear(m){
      if(m.t==='ready'){if(!ready||got.size===count) got=new Set(m.h||(ready?got:[]));ready=true;moved=now();}
      else if(m.t==='got'){for(const i of m.l||[m.i]){got.add(i);fly.delete(i);}moved=now();progress(got.size/count);}
      else if(m.t==='again'){ready=false;fly.clear();}
      else if(m.t==='done'||m.t==='bad') result=m.t;
    }};
    const free=i=>{fly.delete(i);ring();};
    async function near(i,mark){
      const way=wire;
      try{
        const data=new Uint8Array(await blob.slice(i*part,(i+1)*part).arrayBuffer());
        for(let at=0;at<data.length;at+=FRAME){
          if(fly.get(i)!==mark||result) return;
          if(!way||!await way.space()||!way.send(frame(n,i,at,data.subarray(at,at+FRAME)))) throw 0;
          pulse=now();
        }
      }catch{if(fly.get(i)===mark) free(i);}
    }
    async function far(i,mark){
      const ok=await room.post(code,{t:'part',n,i,from:'phone',id},await blob.slice(i*part,(i+1)*part).arrayBuffer());
      mark.at=now();mark.sent=true;
      if(!ok) setTimeout(()=>{if(fly.get(i)===mark) free(i);},800);
    }
    try{
      let was='on';
      while(!result){
        if(closed) throw Error('gone');
        const t=now();
        if(state!=='on'){was='';await tick();continue;}
        // After a break the computer says again what it has
        if(was!=='on'){was='on';ready=false;fly.clear();asked=-1e6;}
        if(!ready||got.size>=count){
          if(t-asked>1500){
            asked=t;post({t:'send',n,size:blob.size,p:part,v:3,q});
            if(version<3) post({t:'relay',n,p:part});
          }
          await tick();continue;
        }
        const direct=alive();
        for(const [i,f] of fly){
          const quiet=t-Math.max(f.near?pulse:0,f.at,moved);
          if(f.near&&(!direct||quiet>7000)){if(direct) wire.stop();fly.delete(i);}
          else if(!f.near&&f.sent&&quiet>10000) fly.delete(i);
        }
        if(!direct&&(blob.size>relayLimit||!room)){
          noLine=noLine||t;
          if(!room||t-noLine>25000) throw Error(room?'wifi':'gone');
          await tick();continue;
        }
        noLine=0;
        if(fly.size<(direct?12:4)){
          let i=0;while(i<count&&(got.has(i)||fly.has(i))) i++;
          if(i<count){
            const mark={at:t,near:direct,sent:false};fly.set(i,mark);
            if(direct) queue=queue.then(()=>near(i,mark));else far(i,mark);
            continue;
          }
        }
        await tick();
      }
    }finally{job=null;}
    return result;
  }
  const session={
    close,
    get state(){return state;},
    // Files leave one by one: each is saved on the computer as soon as it has arrived
    async send(files,onProgress){
      const total=files.reduce((a,f)=>a+f.size,0)||1;
      const wrap=f=>pack([{name:f.name,size:f.size,date:f.lastModified||Date.now(),blob:f}],secret,x=>x.blob,rules);
      while(!secret){if(closed) throw Error('gone');await tick();}
      let before=0,next=wrap(files[0]);
      next.catch(()=>{});
      for(const [i,f] of files.entries()){
        const blob=await next;
        // The next file is prepared while this one travels
        next=files[i+1]&&f.size+files[i+1].size<40*MB?wrap(files[i+1]):null;
        next?.catch(()=>{});
        let result;
        for(let k=0;k<3&&result!=='done';k++) result=await ship(blob,x=>onProgress(before+x*f.size,total),[i+1,files.length]);
        if(result!=='done') throw Error('bad');
        before+=f.size;onProgress(before,total,i+1);
        if(!next&&files[i+1]) next=wrap(files[i+1]);
      }
    }
  };
  if(offer){
    wire=line({offline:true,patience:600000,onOpen:up,onText:text,onDead(){wire=null;ring();look();}});
    session.answer=me0.then(()=>wire.answer(grow(offer,'offer'))).then(shrink);
    session.answer.catch(()=>{});
  }else me0.then(beat);
  look();
  return session;
}
