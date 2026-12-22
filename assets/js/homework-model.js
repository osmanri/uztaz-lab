// Homework by link, without a server. The pupil's link has the questions only; the right answers stay with the teacher.
// One byte for each Russian or Kazakh letter keeps the link half as long as ordinary base64 of UTF-8.
const extra='ӘәҒғҚқҢңӨөҰұҮүҺһІіЁё№«»–—×÷²³°√≤≥≠±½¼·…•“”’−−∙π€₸';
const table=new Map();
[...extra].forEach((c,i)=>{if(!table.has(c)) table.set(c,192+i);});
const back=new Map([...table].map(([c,b])=>[b,c]));
function check(bytes){let a=7,b=3;for(const x of bytes){a=(a*31+x)%251;b=(b+a+x)%241;}return [a,b];}
export function pack(value){
  const out=[];
  for(const c of JSON.stringify(value)){
    const p=c.codePointAt(0);
    if(p<128) out.push(p);
    else if(p>=0x410&&p<=0x44f) out.push(p-0x410+128);
    else if(table.has(c)) out.push(table.get(c));
    else out.push(255,p>>16,p>>8&255,p&255);
  }
  out.push(...check(out));
  let s='';for(const b of out) s+=String.fromCharCode(b);
  return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
export function unpack(text){
  try{
    const bytes=Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)),body=bytes.slice(0,-2),sum=check(body);
    if(sum[0]!==bytes.at(-2)||sum[1]!==bytes.at(-1)) return null;
    let s='';
    for(let i=0;i<body.length;i++){
      const b=body[i];
      if(b<128) s+=String.fromCharCode(b);
      else if(b<192) s+=String.fromCharCode(b-128+0x410);
      else if(b===255){s+=String.fromCodePoint(body[i+1]<<16|body[i+2]<<8|body[i+3]);i+=3;}
      else s+=back.get(b);
    }
    return JSON.parse(s);
  }catch{return null;}
}
const str=(v,max)=>typeof v==='string'&&v.length<=max;
const id=v=>typeof v==='string'&&/^[a-z0-9]{4,12}$/.test(v);
export const newId=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>(b%36).toString(36)).join('');
// q: [text, options or 0]. A choice has 2–6 options, otherwise the pupil writes a short answer.
export const taskCode=w=>pack([w.i,w.t,w.q.map(q=>q.o?[q.q,q.o]:[q.q])]);
export function readTask(code){
  const d=unpack(code);
  if(!Array.isArray(d)||!id(d[0])||!str(d[1],200)||!Array.isArray(d[2])||!d[2].length||d[2].length>40) return null;
  const q=[];
  for(const x of d[2]){
    if(!Array.isArray(x)||!str(x[0],1000)||x[1]!==undefined&&(!Array.isArray(x[1])||x[1].length<2||x[1].length>6||!x[1].every(o=>str(o,400)))) return null;
    q.push({q:x[0],o:x[1]});
  }
  return {i:d[0],t:d[1],q};
}
export const keyCode=w=>pack([w.i,w.t,w.q.map(q=>[q.q,q.o||0,q.a])]);
export function readKey(code){
  const d=unpack(code);
  if(!Array.isArray(d)||!Array.isArray(d[2])) return null;
  const w=readTask(pack([d[0],d[1],d[2].map(x=>x[1]?[x[0],x[1]]:[x[0]])]));
  if(!w) return null;
  for(let i=0;i<w.q.length;i++){const a=d[2][i][2];if(w.q[i].o?!(Number.isInteger(a)&&a>=0&&a<w.q[i].o.length):!str(a,200)) return null;w.q[i].a=a;}
  return w;
}
export const answerCode=a=>pack([a.i,a.u,a.n,a.a]);
export function readAnswer(code){
  const d=unpack(code);
  if(!Array.isArray(d)||!id(d[0])||!id(d[1])||!str(d[2],60)||!d[2].trim()||!Array.isArray(d[3])||d[3].length>40||!d[3].every(v=>str(v,120)||Number.isInteger(v))) return null;
  return {i:d[0],u:d[1],n:d[2].trim(),a:d[3]};
}
// Any text copied from a chat: names, dates and other messages around the codes do not matter
export function answersIn(text){
  const found=[];let broken=0;
  for(const m of String(text).matchAll(/#r=([A-Za-z0-9_-]{8,})/g)){const a=readAnswer(m[1]);if(a) found.push(a);else broken++;}
  return {found,broken};
}
const plain=s=>String(s).toLowerCase().replace(/ё/g,'е').replace(/[−–—]/g,'-').replace(/,(?=\d)/g,'.').replace(/\s+/g,' ').replace(/\s*([=+\-*/:;<>])\s*/g,'$1').trim().replace(/[.!]+$/,'');
export function right(q,v){
  if(v===''||v===undefined||v===null) return null;
  return q.o?v===q.a:String(q.a).split(';').some(a=>plain(a)&&plain(a)===plain(v));
}
export function results(work){
  const rows=Object.entries(work.got||{}).map(([key,p])=>{
    const ok=work.q.map((q,i)=>p.ok?.[i]??right(q,p.a[i]));
    return {key,name:p.n,answers:p.a,ok,score:ok.filter(x=>x===true).length};
  }).sort((a,b)=>a.name.localeCompare(b.name,'kk'));
  const hard=work.q.map((q,i)=>({i,wrong:rows.filter(r=>r.ok[i]!==true).length})).filter(x=>rows.length&&x.wrong*2>=rows.length).sort((a,b)=>b.wrong-a.wrong);
  return {rows,hard};
}
// A test copied from Word: numbered questions, options A) B) C), the right one marked * or given in a line "Ответ: B".
export function parse(text){
  const list=[];let q=null;
  const end=()=>{if(!q) return;if(q.o.length<2){if(q.o.length) q.q+='\n'+q.o.map((o,i)=>q.labels[i]+') '+o).join('\n');delete q.o;}
    if(q.o){if(q.a===undefined&&q.key!==undefined){const k=q.key.replace(/[).\s]+$/,'').toUpperCase();const at=q.labels.indexOf(k);q.a=at>=0?at:undefined;}}
    else q.a=q.key??'';
    delete q.labels;delete q.key;list.push(q);q=null;};
  for(const raw of String(text).replace(/\r/g,'').split('\n')){
    const l=raw.trim();
    if(!l) continue;
    const ans=/^(?:правильный ответ|верный ответ|ответ|дұрыс жауабы?|жауабы?)\s*[:–-]\s*(.+)$/i.exec(l);
    if(ans&&q){q.key=ans[1].trim();continue;}
    const opt=/^([*+]?)\s*([A-FА-ЕӘ])\s*[).:]\s*([*+]?)\s*(.+?)\s*([*+]?)$/i.exec(l);
    if(opt&&q&&q.o.length<6){
      q.o.push(opt[4]);q.labels.push(opt[2].toUpperCase());
      if(opt[1]||opt[3]||opt[5]) q.a=q.o.length-1;
      continue;
    }
    const num=/^(?:№\s*)?\d{1,2}\s*[).:]\s*(.+)$/.exec(l);
    if(num||!q||q.o.length||q.key!==undefined){end();q={q:num?num[1]:l,o:[],labels:[]};}
    else q.q+='\n'+l;
  }
  end();
  return list.slice(0,40);
}
