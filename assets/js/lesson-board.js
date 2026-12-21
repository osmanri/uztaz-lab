import {projectStudent,studentCommand} from './student-screen.js?v=3';
import {T,el,action} from './lesson-files.js?v=10';
import {unzipSync,strFromU8} from './files-vendor.js?v=1';

// Read only slide text and embedded pictures. Ignore external links, scripts and OLE.
function slides(bytes){
  let size=0;
  const files=unzipSync(bytes,{filter:f=>{
    const take=/^ppt\/(presentation\.xml|_rels\/presentation.xml.rels|slides\/(?:_rels\/)?slide\d+\.xml(?:\.rels)?|media\/[\w.-]+\.(?:png|jpe?g|webp))$/i.test(f.name);
    if(take&&(size+=f.originalSize)>48*1048576)throw Error();
    return take;
  }});
  const xml=path=>{
    if(!files[path])return null;
    const src=strFromU8(files[path]);
    if(src.includes('<!DOCTYPE'))throw Error();
    return new DOMParser().parseFromString(src,'application/xml');
  };
  const all=(doc,n)=>Array.from(doc?.getElementsByTagNameNS('*',n)||[]);
  const first=(doc,n)=>all(doc,n)[0];
  const rels=path=>new Map(all(xml(path),'Relationship').map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]));
  const doc=xml('ppt/presentation.xml'),dims=first(doc,'sldSz'),links=rels('ppt/_rels/presentation.xml.rels');
  const width=Number(dims?.getAttribute('cx'))||12192000,height=Number(dims?.getAttribute('cy'))||6858000;
  const names=all(doc,'sldId').map(n=>'ppt/'+links.get(n.getAttribute('r:id'))).filter(n=>files[n]);
  if(!names.length)names.push(...Object.keys(files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true})));
  return {count:names.length,render(i,area){
    const slide=xml(names[i]),links=rels(names[i].replace('slides/','slides/_rels/')+'.rels');
    const pane=el('div',null,'lf-slide');
    pane.style.aspectRatio=width+'/'+height;
    pane.style.width='min(100%, '+(70*width/height)+'dvh)';
    area.append(pane);
    for(const pic of all(slide,'pic')){
      const path=links.get(first(pic,'blip')?.getAttribute('r:embed'));
      if(!path?.startsWith('../media/'))continue;
      const data=files['ppt/'+path.slice(3)];
      if(!data)continue;
      const img=el('img'),o=first(pic,'off'),s=first(pic,'ext');
      if(!o||!s)continue;
      Object.assign(img.style,{position:'absolute',left:o.getAttribute('x')/width*100+'%',top:o.getAttribute('y')/height*100+'%',width:s.getAttribute('cx')/width*100+'%',height:s.getAttribute('cy')/height*100+'%'});
      const src=URL.createObjectURL(new Blob([data],{type:'image/'+(/png$/i.test(path)?'png':/webp$/i.test(path)?'webp':'jpeg')}));
      img.onload=img.onerror=()=>URL.revokeObjectURL(src);
      img.src=src;pane.append(img);
    }
    const text=all(slide,'p').map(p=>all(p,'t').map(t=>t.textContent).join('')).filter(Boolean);
    if(text.length){
      const copy=el('div',null,'lf-copy');
      copy.append(el('strong',text[0]),el('div',text.slice(1).join('\n')));
      pane.append(copy);
    }
    if(!pane.children.length)pane.textContent=T('Нет текста и изображений. Откройте оригинал.','Мәтін мен сурет жоқ. Түпнұсқаны ашыңыз.');
  }};
}
async function approvedPage(area){
  const pre=area.querySelector('pre');if(pre)return {text:pre.textContent};
  const pdf=area.querySelector('canvas');if(pdf?.width&&pdf.height)return {imageData:pdf.toDataURL('image/png')};
  const slide=area.querySelector('.lf-slide'),pictures=[...area.querySelectorAll('img')],text=slide?.querySelector('.lf-copy')?.innerText||'';
  if(!pictures.length)return text?{text}:null;
  await Promise.all(pictures.map(img=>img.decode()));
  const w=slide?slide.clientWidth:pictures[0].naturalWidth,h=slide?slide.clientHeight:pictures[0].naturalHeight;
  if(!w||!h)throw Error('No page');
  const factor=Math.min(1,2000/Math.max(w,h)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(w*factor));canvas.height=Math.max(1,Math.round(h*factor));
  const c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);
  for(const img of pictures){
    if(slide){const rect=slide.getBoundingClientRect(),r=img.getBoundingClientRect();
      c.drawImage(img,(r.x-rect.x)*factor,(r.y-rect.y)*factor,r.width*factor,r.height*factor);}
    else c.drawImage(img,0,0,canvas.width,canvas.height);
  }
  return {text,imageData:canvas.toDataURL('image/png')};
}
let receive=()=>{},dismiss=()=>{};
export function command(key){if(!studentCommand(key))receive(key);}
export function closeBoard(){dismiss();}
export function offerBoard(dialog,blob,type,url,plain){
  if(!['pdf','pptx','jpg','jpeg','png','webp','txt','docx'].includes(type))return;
  const start=action(T('Выбрать страницу для показа','Көрсетілетін бетті таңдау'),()=>open(true),'tf-main');
  const preview=action(T('Что увидят ученики','Оқушылар не көреді'),()=>open(true),'lf-preview');
  const hint=el('p',T('Это просмотр учителя. Проверьте страницу перед показом: всё на выбранной странице, включая изображения, увидит класс. Другие страницы не передаются.','Бұл мұғалімнің қарау режимі. Таңдалған беттегі мәтін мен суретті сынып көреді. Басқа беттер берілмейді.'));
  if(type==='txt'||type==='docx')hint.append(' ',T('Для текста страница показа — фрагмент, а не страница оригинала.','Мәтін үшін көрсетілетін бет — түпнұсқа беті емес, бір үзінді.'));
  if(type==='pptx'||type==='docx')hint.append(' ',T('Упрощённый вид. Для точной вёрстки используйте PDF.','Жеңілдетілген көрініс. Пішімді сақтау үшін PDF қолданыңыз.'));
  hint.prepend(preview);
  dialog.querySelector('#tfBody').before(hint);
  dialog.querySelector('#tfClose').before(start);
  let task,timer,active=false,returnFocus=start;
  const board=el('div',null,'lf-board'),area=el('div',null,'lf-screen'),tools=el('div',null,'lf-row');
  const time=el('b'),winner=el('b'),size=el('input'),page=el('span');
  function exit(){
    if(!active)return;
    active=false;receive=()=>{};clearInterval(timer);task?.destroy();task=null;
    document.removeEventListener('keydown',keys);
    if(document.fullscreenElement===board)document.exitFullscreen().catch(()=>{});
    board.remove();dialog.classList.remove('lf-show','lf-previewing');returnFocus.focus();
  }
  dismiss=()=>{exit();start.remove();hint.remove();};
  function keys(e){
    if(e.target===size && e.key!=='Escape')return;
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();receive(e.key==='ArrowRight'?'next':'prev');}
    if(e.key==='Escape'){e.preventDefault();exit();}
  }
  async function open(previewing){
    if(active)return;
    active=true;
    dialog.append(board);dialog.classList.add('lf-show');
    returnFocus=previewing?preview:start;
    board.replaceChildren(area,tools);
    let approved=null;
    function present(){
      if(!active||!approved||project.disabled)return;
      const payload=approved;approved=null;exit();
      projectStudent(payload,()=>{if(!dialog.open)dialog.showModal();start.focus();});
    }
    const project=action(T('Разрешить и показать только эту страницу','Тек осы бетті көрсетуге рұқсат беру'),present,'tf-main lf-present');
    project.disabled=true;
    const back=action(T('Выйти с доски','Тақтадан шығу'),exit);
    tools.replaceChildren(back);
    document.addEventListener('keydown',keys);
    if(previewing){
      dialog.classList.add('lf-previewing');
      back.focus();
    }else present();
    area.textContent=T('Открываем…','Ашылуда…');
    try{
      let deck;
      if(type==='pdf'){
        const pdf=await import('../pdfjs/pdf.min.mjs?v=1');
        pdf.GlobalWorkerOptions.workerSrc='/assets/pdfjs/pdf.worker.min.mjs?v=1';
        const data=await blob.arrayBuffer();
        if(!active)return;
        task=pdf.getDocument({data,isEvalSupported:false,useWasm:false});
        const doc=await task.promise;
        deck={count:doc.numPages,async render(i,screen){
          const p=await doc.getPage(i+1),v=p.getViewport({scale:1});
          const viewport=p.getViewport({scale:Math.min(3,2400/Math.max(v.width,v.height))});
          const canvas=el('canvas');canvas.width=viewport.width;canvas.height=viewport.height;
          screen.append(canvas);
          await p.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
        }};
      }else if(type==='pptx')deck=slides(new Uint8Array(await blob.arrayBuffer()));
      else if(plain){
        const lines=plain.match(/[\s\S]{1,600}(?:\s|$)|[\s\S]{1,600}/g)||[];
        deck={count:lines.length,render(i,area){area.append(el('pre',lines[i]));}};
      }else if(['png','jpg','jpeg','webp'].includes(type)){
        deck={count:1,render(i,area){const img=el('img');img.src=url;area.append(img);}};
      }
      if(!active)return;
      if(!deck?.count)throw Error();
      let n=0,busy=false,end=0,pending=false;
      const prev=action('←',()=>receive('prev')),next=action('→',()=>receive('next'));
      prev.ariaLabel=T('Назад','Артқа');next.ariaLabel=T('Далее','Келесі');
      size.type='number';size.min=1;size.max=100;size.value=25;
      size.ariaLabel=T('Число учеников','Оқушы саны');
      winner.textContent=time.textContent='';
      tools.replaceChildren(prev,page,next,action(T('1 мин / Стоп','1 мин / Тоқтату'),()=>receive('timer')),time,el('span',T('Учеников','Оқушы')),size,action(T('Выбрать №','№ таңдау'),()=>receive('pick')),winner,back);
      if(type==='pptx')tools.append(el('span',T('Упрощённый вид · для точной верстки используйте PDF','Жеңілдетілген көрініс · дәл көрсету үшін PDF қолданыңыз')));
      async function render(){
        busy=true;approved=null;project.disabled=true;const pageIndex=n;
        page.textContent=(n+1)+' / '+deck.count;prev.disabled=!n;next.disabled=n===deck.count-1;
        area.replaceChildren();area.scrollTop=0;
        try{
          await deck.render(pageIndex,area);
          const copy=await approvedPage(area);
          if(active&&!pending&&n===pageIndex){approved=copy;project.disabled=!copy;}
        }catch{area.textContent=T('Страница недоступна. Откройте оригинал.','Бетті ашу мүмкін емес. Түпнұсқаны ашыңыз.');}
        finally{busy=false;if(pending&&active){pending=false;render();}}
      }
      receive=key=>{
        if(key==='pick'&&size.value&&size.checkValidity())winner.textContent='№ '+(1+Math.floor(Math.random()*Number(size.value)));
        if(key==='timer'){
          clearInterval(timer);
          if(end){end=0;time.textContent='';return;}
          end=Date.now()+60000;
          time.textContent='1:00';
          timer=setInterval(()=>{
            const s=Math.ceil((end-Date.now())/1000);
            time.textContent=s>0?'0:'+String(Math.min(s,59)).padStart(2,'0'):'0:00';
            if(s<=0){clearInterval(timer);end=0;}
          },250);
        }
        if((key==='prev'&&n>0)||(key==='next'&&n+1<deck.count)){
          n+=key==='next'?1:-1;
          if(busy)pending=true;else render();
        }
      };
      if(previewing)tools.prepend(project);
      render();
    }catch{area.textContent=T('Не удалось показать документ. Скачайте оригинал.','Құжат көрсетілмеді. Түпнұсқаны жүктеңіз.');}
  }
}
