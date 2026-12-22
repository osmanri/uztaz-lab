// Quick transfer from a phone to a computer. The computer shows a QR code, the phone opens it with its own camera.
// The server only introduces the two devices. Files go directly over the local network. When a school network blocks
// that, the same encrypted package goes through the server in parts. Nothing stays on the server.
// Two independent ways lead through the server: the site's own /api/drop and the Supabase channel. Either is enough.
import {link} from './local-link.js?v=2';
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
export async function identity(){
  const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveBits']);
  return {key:pair.privateKey,pub:b64(new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey)))};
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
function viaSite(box,onMessage,pace){
  const key=url64(crypto.getRandomValues(new Uint8Array(18)));
  let closed=false,wake=()=>{},up,down;
  const ready=new Promise((a,b)=>{up=a;down=b;});
  const call=(body,ms,keepalive)=>fetch('/api/drop',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
    cache:'no-store',credentials:'omit',keepalive:!!keepalive,signal:AbortSignal.timeout(ms)}).then(r=>{if(!r.ok) throw Error(String(r.status));return r.json();});
  const nudge=()=>{if(!document.hidden) wake();};
  // Letters are numbered by their writer: the server may run in several copies that share only numbered entries
  const w=url64(crypto.getRandomValues(new Uint8Array(6))),readers=new Map(),sent=new Map();
  function sort({mail,heads={},items}){
    if(!mail) return items||[];
    const now=performance.now(),fresh=[];
    for(const name of [...Object.keys(heads),...mail.map(x=>x.w).filter(Boolean)]) if(!readers.has(name)) readers.set(name,{low:0,got:new Set(),since:now});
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
      try{items=sort(await call({box,key,at:Object.fromEntries([...readers].map(([n,r])=>[n,r.low]))},15000));misses=0;up();}
      catch(e){
        // No such address or a foreign box: this way will not open. Anything else is a bad connection, so keep trying.
        misses++;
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
    async post(to,m,near){
      // A large part is first left only in the copy that answered: usually there is just one, and it is quicker
      const letter=near?{box:to,m,near:1}:{box:to,m,w,s:sent.get(to)||0};
      if(!near) sent.set(to,letter.s+1);
      for(let i=0;i<3&&(!closed||m.t==='bye');i++){
        try{await call(letter,30000,m.t==='bye');wake();return;}
        catch(e){if(/^4/.test(e.message)&&e.message!=='429') return;await sleep(400*(i+1));}
      }
    },
    close(){closed=true;wake();document.removeEventListener('visibilitychange',nudge);window.removeEventListener('online',nudge);}
  };
}
// Supabase Realtime. Its library is large, so it is loaded only here and never delays the QR code.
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
    post:async(to,m)=>{try{await channel?.send({type:'broadcast',event:'m',payload:m});}catch{/* repeated by the sender */}}};
}
function open(code,box,onMessage,pace){
  const live=[];
  let turn=0;
  const ways=[viaSite(box,onMessage,pace),viaChannel(code,onMessage)];
  for(const w of ways) w.ready.then(()=>{live.push(w);live.sort((a,b)=>b.large-a.large);},()=>{});
  return {
    ready:Promise.any(ways.map(w=>w.ready)).catch(()=>{throw Error('service');}),
    large:()=>!!live[0]?.large,
    // Short messages take every open way, repeats are harmless. Parts of files take one; a repeat tries the next.
    post:(to,m,near)=>m.t==='part'?live[m.d.length>200000?0:turn++%live.length]?.post(to,m,near):Promise.all(live.map(w=>w.post(to,m))),
    close(){for(const w of ways) w.close();}
  };
}

// ---- computer
export async function receive({onPhone,onProgress,onFiles,onBad}){
  const me=await identity(),code=newCode(),peers=new Map();
  let closed=false,heard=0;
  const born=performance.now();
  // Quick while a phone is talking, calm while the page only waits
  const room=open(code,code,msg=>{handle(msg).catch(()=>{});},()=>performance.now()-heard<20000?250:performance.now()-born>300000?5000:document.hidden||performance.now()-born>120000?3000:1000);
  async function handle(m){
    if(closed || typeof m.id!=='string' || m.from!=='phone') return;
    heard=performance.now();
    const say=msg=>room.post(m.id,{...msg,from:'pc',id:m.id});
    if(m.t==='hi'){
      if(!peers.has(m.id)){
        if(peers.size>=20) return;
        const secret=await shared(me.key,m.pub);
        if(!peers.has(m.id)){peers.set(m.id,{secret,job:null});onPhone();}
      }
      return say({t:'ok',pub:me.pub});
    }
    const peer=peers.get(m.id);
    if(!peer) return;
    let job=peer.job;
    if(m.t==='send'){
      if(job?.n===m.n){
        if(job.result) say({t:job.result,n:m.n});
        else if(job.offer!==undefined) say({t:'offer',n:m.n,c:job.offer});
        return;
      }
      if(!Number.isSafeInteger(m.size)||m.size<50||m.size>101*MB||(job&&!(m.n>job.n))) return;
      job?.direct?.stop();
      job=peer.job={n:m.n,size:m.size,parts:null,left:0,secret:peer.secret,say};
      const mine=job;
      const offer=c=>{if(mine.offer===undefined){mine.offer=c;say({t:'offer',n:mine.n,c});}};
      try{
        job.direct=link({onCode:offer,onError:()=>offer(''),onProgress:(a,b)=>onProgress(a,b),onDone:blob=>finish(mine,blob)});
        job.direct.start().catch(()=>offer(''));
      }catch{offer('');}
      return;
    }
    if(!job || job.n!==m.n) return;
    if(job.result) return say({t:job.result,n:job.n});
    if(m.t==='answer') return job.direct?.accept(m.c).catch(()=>{});
    if(m.t==='relay'){
      if(!job.parts){
        if(job.size>relayLimit) return;
        if(m.p!==SMALL&&m.p!==LARGE) return;
        job.direct?.stop();
        job.part=m.p;
        job.left=Math.ceil(job.size/job.part);
        job.parts=Array(job.left);
      }
      return say({t:'ready',n:job.n});
    }
    if(m.t==='part' && job.parts && Number.isInteger(m.i) && m.i>=0 && m.i<job.parts.length && typeof m.d==='string'){
      if(!job.parts[m.i]){
        const data=raw(m.d);
        if(data.length!==Math.min(job.part,job.size-m.i*job.part)) return;
        job.parts[m.i]=data;
        job.left--;
        onProgress(job.parts.length-job.left,job.parts.length);
      }
      say({t:'got',n:job.n,i:m.i});
      if(!job.left) finish(job,new Blob(job.parts));
    }
  }
  async function finish(job,blob){
    if(job.busy || closed) return;
    job.busy=true;
    let files;
    try{files=await unpack(blob,job.secret,rules);job.result='done';}
    catch{job.result='bad';}
    job.parts=null;
    job.say({t:job.result,n:job.n});
    if(closed) return;
    if(files) onFiles(files);else onBad();
  }
  function close(){
    if(closed) return;
    closed=true;
    for(const [id,p] of peers){p.job?.direct?.stop();room.post(id,{t:'bye',from:'pc',id});}
    setTimeout(room.close,300);
  }
  room.ready.catch(()=>{closed=true;room.close();});
  // The code can be shown at once: `ready` tells whether the server answered
  return {code,print:await fingerprint(me.pub),ready:room.ready,close};
}

// ---- phone
export async function join({code,print,onBye}){
  const me=await identity(),id=crypto.randomUUID(),waiting=new Set();
  let batch=0,closed=false;
  const room=open(code,id,m=>{
    if(closed || m.from!=='pc' || m.id!==id) return;
    if(m.t==='bye'){closed=true;for(const w of [...waiting]) w.fail(Error('gone'));room.close();onBye();return;}
    for(const w of [...waiting]) if(w.test(m)) w.done(m);
  },()=>waiting.size?300:3000);
  const post=(msg,near)=>room.post(code,{...msg,from:'phone',id},near);
  // Resolves with the first matching answer. Optionally repeats the question: a phone that opened its gallery may have been offline.
  function wait(test,ms,error,ask,every=2000){
    return new Promise((resolve,reject)=>{
      if(closed) return reject(Error('gone'));
      const end=()=>{clearTimeout(timer);clearInterval(again);waiting.delete(w);};
      const w={test,done:m=>{end();resolve(m);},fail:e=>{end();reject(e);}};
      const timer=setTimeout(()=>w.fail(Error(error)),ms);
      const again=ask&&setInterval(()=>post(ask),every);
      waiting.add(w);
      if(ask) post(ask);
    });
  }
  function close(){closed=true;for(const w of [...waiting]) w.fail(Error('gone'));room.close();}
  let secret;
  try{
    await room.ready;
    const {pub}=await wait(m=>m.t==='ok',25000,'code',{t:'hi',pub:me.pub},1500);
    if(print && await fingerprint(pub)!==print) throw Error('code');
    secret=await shared(me.key,pub);
  }catch(e){close();throw e;}

  function direct(blob,n,offer,onProgress){
    return new Promise(resolve=>{
      let timer,conn;
      const end=ok=>{clearTimeout(timer);if(!ok) conn?.stop();resolve(ok);};
      const alive=(ms=8000)=>{clearTimeout(timer);timer=setTimeout(end,ms,false);};
      // On one network the devices meet within a second or two. A small package need not wait longer: it can take the other way.
      alive(blob.size>relayLimit?12000:2500);
      try{
        conn=link({blob,onCode:c=>post({t:'answer',n,c}),onError:()=>end(false),onDone:()=>end(true),
          onProgress:(a,b)=>{alive();onProgress(a,b);}});
        conn.start(offer).catch(()=>end(false));
      }catch{end(false);}
    });
  }
  const ended=(m,n)=>(m.t==='done'||m.t==='bad')&&m.n===n;
  async function relay(blob,n,onProgress,over){
    if(blob.size>relayLimit) throw Error('wifi');
    const part=room.large()?LARGE:SMALL;
    await wait(m=>m.t==='ready'&&m.n===n||ended(m,n),15000,'lost',{t:'relay',n,p:part});
    const count=Math.ceil(blob.size/part);
    let next=0,done=0,near=room.large();
    async function lane(){
      while(next<count && !over()){
        const i=next++;
        const d=b64(new Uint8Array(await blob.slice(i*part,(i+1)*part).arrayBuffer()));
        const piece={t:'part',n,i,d},got=wait(m=>m.t==='got'&&m.n===n&&m.i===i||ended(m,n),60000,'lost');
        let taken=false;got.then(()=>{taken=true;},()=>{taken=true;});
        // First the quick way; if the computer is served by another copy of the server, all parts take the common memory
        for(let k=0;k<6&&!taken;k++){
          await post(piece,near);
          for(let t=0;t<(near?2000:8000)&&!taken;t+=100) await sleep(100);
          if(!taken) near=false;
        }
        await got;
        onProgress(++done,count);
      }
    }
    await Promise.all([lane(),lane(),lane(),lane()]);
  }
  return {
    close,
    async send(files,onProgress){
      const blob=await pack(files.map(f=>({name:f.name,size:f.size,date:f.lastModified||Date.now(),blob:f})),secret,f=>f.blob,rules);
      const n=++batch;
      let result;
      wait(m=>ended(m,n),900000,'lost').then(m=>{result=m.t;},()=>{});
      const start={t:'send',n,size:blob.size},small=blob.size<=relayLimit;
      const offer=await wait(m=>m.t==='offer'&&m.n===n,small?2500:20000,'lost',start).catch(e=>{if(!small||closed) throw e;return {};});
      const ok=offer.c&&typeof RTCPeerConnection==='function'&&await direct(blob,n,offer.c,onProgress);
      if(!ok && !result && !offer.c) post(start);
      if(!ok && !result) await relay(blob,n,onProgress,()=>result);
      if(!result) result=(await wait(m=>ended(m,n),30000,'lost',{t:'send',n,size:blob.size})).t;
      if(result!=='done') throw Error('bad');
    }
  };
}
