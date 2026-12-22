// Shared by the universal tools: one class list, a full-screen stage and small helpers.
import {T,el,btn,field,load,save} from './kit.js?v=1';
export const lines=text=>String(text||'').split(/\r?\n/).map(s=>s.replace(/^\s*\d{1,2}[.)]\s*/,'').trim()).filter(Boolean);
export function area(value='',opts={}){return Object.assign(el('textarea'),{value,rows:4,autocomplete:'off',...opts});}
// Names are typed once and offered in every tool. They stay in this browser only.
const LIST='ul_names';
export const names=()=>load(LIST,[]).filter(x=>typeof x==='string').slice(0,45);
export function namesField(run,hint){
  const a=area(names().join('\n'),{rows:6,placeholder:T('Аида А.\nБолат К.\nВера С.','Аида А.\nБолат К.\nВера С.')});
  a.oninput=()=>{save(LIST,lines(a.value).slice(0,45).map(s=>s.slice(0,40)));run(names());};
  return field(T('Список класса, каждый с новой строки','Сынып тізімі, әрқайсысы жаңа жолдан'),a,hint||T('Можно вставить столбец из Excel. Список запоминается для других инструментов.','Excel бағанын қоюға болады. Тізім басқа құралдарда да сақталады.'));
}
// A black-board view: fills the screen, keeps it awake, closes by Esc or the button
export function stage(title,build,cls=''){
  const d=el('dialog','big-stage '+cls),body=el('div','big-body'),foot=el('div','big-foot');
  d.setAttribute('aria-label',title);
  let awake,done=()=>{};
  const close=()=>d.close();
  d.append(body,foot);document.body.append(d);
  done=build(body,foot,close)||done;
  foot.append(btn(T('Закрыть','Жабу'),'times',close));
  d.showModal();d.requestFullscreen?.().catch(()=>{});
  navigator.wakeLock?.request('screen').then(l=>{awake=l;},()=>{});
  d.onclose=()=>{done();awake?.release().catch(()=>{});if(document.fullscreenElement) document.exitFullscreen().catch(()=>{});d.remove();};
  return d;
}
export function shuffle(a,rnd=Math.random){const b=[...a];for(let i=b.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[b[i],b[j]]=[b[j],b[i]];}return b;}
export function download(blob,name){const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),20000);}
export function tabs(options,value,run){
  const box=el('div','kit-tabs');box.setAttribute('role','group');
  for(const [k,text] of options){const b=btn(text,'',()=>{for(const x of box.children) x.setAttribute('aria-pressed',String(x===b));run(k);});b.setAttribute('aria-pressed',String(k===value));box.append(b);}
  return box;
}
export const today=(d=new Date())=>new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
