import {mountDrop} from './drop.js?v=1';
import {device} from './device.js?v=1';
const host=document.getElementById('sendApp'),lang=document.getElementById('sendLang');
const kk=document.documentElement.lang==='kk';
lang.textContent=kk?'РУС':'ҚАЗ';
lang.lang=lang.hreflang=kk?'ru':'kk';
lang.onclick=e=>{
  e.preventDefault();
  const next=kk?'ru':'kk';
  try{localStorage.setItem('ul_lang',next);}catch{/* the address keeps the choice */}
  // The code after # stays, so a phone reconnects to the same computer
  const to=new URL(location.href);to.searchParams.set('lang',next);location.replace(to);
};
const show=role=>mountDrop(host,{role,code:location.hash,onRole:show});
// A scanned code always means "this is the phone"
show(location.hash.length>8 || device().phone?'phone':'pc');
window.addEventListener('hashchange',()=>location.reload());
