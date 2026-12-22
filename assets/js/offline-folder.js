// The package contains original files only. No cloud tokens, account IDs or passwords.
import {types,extension} from './files-store.js?v=1';
const encoder=new TextEncoder();
const magic=encoder.encode('ULAB01');
const MB=1024*1024;
const random=n=>crypto.getRandomValues(new Uint8Array(n));
async function derive(password,salt,rounds=600000) {
  const base=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:rounds,salt},base,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
function options(prefix,index){
  const iv=new Uint8Array(12);
  iv.set(prefix);
  new DataView(iv.buffer).setUint32(8,index);
  return {name:'AES-GCM',iv,additionalData:magic};
}
// Callers may allow other formats (quick transfer also takes HEIC, audio, video). Folders kept for lessons use the default.
// rounds: only for random keys, which need no stretching. A password typed by a teacher always gets the default.
export const standard={types,max:20*MB};
function check(files,rules){
  if(!Array.isArray(files)||!files.length||files.length>100) throw Error('count');
  let total=0;
  for(const f of files){
    if(typeof f.name!=='string'||f.name.length>550||/[\\/\x00-\x1f]/.test(f.name)||
       !Object.hasOwn(rules.types,extension(f.name))||!Number.isSafeInteger(f.size)||f.size<1||
       f.size>rules.max||!Number.isFinite(f.date)) throw Error('file');
    total+=f.size;
  }
  if(total>100*MB) throw Error('size');
}
export async function pack(files,password,read,rules=standard){
  check(files,rules);
  const salt=random(16), prefix=random(8), key=await derive(password,salt,rules.rounds);
  const index=files.map(({name,size,date})=>({name,size,date}));
  const head=await crypto.subtle.encrypt(options(prefix,0),key,encoder.encode(JSON.stringify(index)));
  const n=new DataView(new ArrayBuffer(4));
  n.setUint32(0,head.byteLength);
  const parts=[magic,salt,prefix,n,head];
  for(const [i,f] of files.entries()){
    const blob=await read(f);
    if(blob.size!==f.size) throw Error('size');
    parts.push(await crypto.subtle.encrypt(options(prefix,i+1),key,await blob.arrayBuffer()));
  }
  return new Blob(parts,{type:'application/octet-stream'});
}
export async function unpack(blob,password,rules=standard){
  if(blob.size>101*MB || blob.size<50) throw Error('format');
  const bytes=new Uint8Array(await blob.slice(0,34).arrayBuffer());
  if(!magic.every((x,i)=>x===bytes[i])) throw Error('format');
  const prefix=bytes.slice(22,30), n=new DataView(bytes.buffer).getUint32(30);
  if(n>MB || n+34>blob.size) throw Error('format');
  const key=await derive(password,bytes.slice(6,22),rules.rounds);
  let pos=34;
  async function read(i,size){
    const buffer=await blob.slice(pos,pos+size).arrayBuffer();
    pos+=size;
    return crypto.subtle.decrypt(options(prefix,i),key,buffer);
  }
  const index=JSON.parse(new TextDecoder().decode(await read(0,n)));
  check(index,rules);
  const files=[];
  for(const [i,{name,size,date}] of index.entries()){
    const data=await read(i+1,size+16);
    files.push({name,size,date,path:String(i),blob:new Blob([data])});
  }
  if(pos!==blob.size) throw Error('format');
  return files;
}
