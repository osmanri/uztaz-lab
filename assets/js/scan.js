import {T,el,icon,btn,field,input} from './kit.js?v=1';
import {tabs,download,today} from './more.js?v=1';
import {clean,pdf} from './scan-model.js?v=1';
const host=document.getElementById('app'),MAX=40,SIDE=1800;let pages=[],look='gray',busy=false,name='';
const wait=()=>new Promise(r=>setTimeout(r));
async function render(p){
  const turn=p.turn%2,k=Math.min(1,SIDE/Math.max(p.bmp.width,p.bmp.height)),bw=Math.round(p.bmp.width*k),bh=Math.round(p.bmp.height*k),c=el('canvas');
  c.width=turn?bh:bw;c.height=turn?bw:bh;const g=c.getContext('2d',{willReadFrequently:true});
  g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.translate(c.width/2,c.height/2);g.rotate(p.turn*Math.PI/2);g.drawImage(p.bmp,-bw/2,-bh/2,bw,bh);g.setTransform(1,0,0,1,0,0);
  if(look!=='photo'){const d=g.getImageData(0,0,c.width,c.height);clean(d.data,c.width,c.height,{gray:look==='gray'});g.putImageData(d,0,0);}
  const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',look==='photo'?.85:.8));
  if(p.url) URL.revokeObjectURL(p.url);
  p.w=c.width;p.h=c.height;p.blob=blob;p.url=URL.createObjectURL(blob);c.width=c.height=0;
}
const out=el('section','kit-card'),say=el('p','kit-note');say.setAttribute('role','status');
async function all(run){if(busy) return;busy=true;draw();try{await run();}finally{busy=false;draw();}}
const add=files=>all(async()=>{
  const bad=[];
  for(const f of files){
    if(pages.length>=MAX){bad.push(T('больше '+MAX+' страниц нельзя',MAX+' беттен артық болмайды'));break;}
    say.textContent=T('Обрабатываю: ','Өңделуде: ')+(pages.length+1);await wait();
    try{
      // A smaller copy at once: ten big photos would not fit into a phone's memory
      let bmp=await createImageBitmap(f);const k=SIDE/Math.max(bmp.width,bmp.height);
      if(k<1){const s=await createImageBitmap(bmp,{resizeWidth:Math.round(bmp.width*k),resizeHeight:Math.round(bmp.height*k),resizeQuality:'high'});bmp.close();bmp=s;}
      const p={bmp,turn:0};await render(p);pages.push(p);
    }catch{bad.push(f.name);}
  }
  say.textContent=bad.length?T('Не удалось открыть: ','Ашылмады: ')+bad.join(', '):'';
});
const pick=(text,ic,cls,opts)=>{const i=Object.assign(input('',{type:'file',accept:'image/*',multiple:true}),opts);i.hidden=true;i.onchange=()=>{const f=[...i.files];i.value='';if(f.length) add(f);};const b=btn(text,ic,()=>i.click(),cls);return [b,i];};
const top=el('section','kit-card',el('div','kit-row',...pick(T('Выбрать фото','Фото таңдау'),'images','main big',{}),...pick(T('Снять камерой','Камерамен түсіру'),'camera','big scan-cam',{capture:'environment',multiple:false})),
  field(T('Вид страниц','Беттің түрі'),tabs([['gray',T('Как скан','Скан сияқты')],['color',T('Скан в цвете','Түрлі түсті скан')],['photo',T('Обычное фото','Кәдімгі фото')]],look,k=>{look=k;all(async()=>{for(const p of pages){say.textContent=T('Обрабатываю…','Өңделуде…');await wait();await render(p);}say.textContent='';});})),
  el('p','kit-note',T('Фото не отправляются в интернет: всё делается на вашем устройстве.','Фото интернетке жіберілмейді: бәрі құрылғыңызда жасалады.')),say);
top.querySelector('.kit-field')?.replaceWith(el('div','kit-field',el('span','',T('Вид страниц','Беттің түрі')),top.querySelector('.kit-tabs')));
host.replaceChildren(top,out);
function draw(){
  out.hidden=!pages.length;if(!pages.length){out.replaceChildren();return;}
  const list=el('div','scan-list');
  pages.forEach((p,i)=>{
    const act=(ic,label,run,off)=>{const b=btn('',ic,run);b.setAttribute('aria-label',label+' '+(i+1));b.title=label;b.disabled=busy||!!off;return b;},img=el('img');img.src=p.url;img.alt=T('Страница ','Бет ')+(i+1);
    const move=d=>()=>{[pages[i],pages[i+d]]=[pages[i+d],pages[i]];draw();};
    list.append(el('figure','',img,el('figcaption','',String(i+1)),el('div','kit-row',act('arrow-left',T('Раньше','Алға'),move(-1),!i),act('redo',T('Повернуть','Бұру'),()=>all(async()=>{p.turn=(p.turn+1)%4;await render(p);})),act('arrow-right',T('Позже','Артқа'),move(1),i===pages.length-1),act('trash-alt',T('Удалить','Өшіру'),()=>{URL.revokeObjectURL(p.url);p.bmp.close();pages.splice(i,1);draw();}))));
  });
  const n=input(name,{maxLength:60,placeholder:'skan-'+today()});n.oninput=()=>{name=n.value;};
  const file=async()=>{const ready=[];for(const p of pages) ready.push({w:p.w,h:p.h,jpeg:new Uint8Array(await p.blob.arrayBuffer())});return new Blob(pdf(ready),{type:'application/pdf'});},title=()=>(name.replace(/[\\/:*?"<>|]/g,' ').trim()||'skan-'+today())+'.pdf';
  const get=btn(T('Скачать PDF','PDF жүктеу'),'download',async()=>download(await file(),title()),'main big'),row=el('div','kit-row',get);get.disabled=busy;
  if(navigator.canShare?.({files:[new File([''],'a.pdf',{type:'application/pdf'})]})){const s=btn(T('Отправить','Жіберу'),'share-alt',async()=>{const f=new File([await file()],title(),{type:'application/pdf'});try{await navigator.share({files:[f]});}catch(e){if(e.name!=='AbortError') download(f,f.name);}},'big');s.disabled=busy;row.append(s);}
  out.replaceChildren(el('h2','',T('Страниц: ','Бет саны: ')+pages.length),list,field(T('Имя файла','Файл атауы'),n),row,el('p','kit-note',T('После закрытия страницы фото исчезнут, сначала скачайте файл.','Бет жабылғанда фото жоғалады, алдымен файлды жүктеңіз.')));
}
draw();
