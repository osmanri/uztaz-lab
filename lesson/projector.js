// Present ONLY the teacher's explicitly published board text. Never read the editor, lesson or file DOM.
export function lessonProjection({host,area,panel,clock,text,lang,guard}){
  const L=(ru,kk)=>lang==='kk'?kk:ru;
  const el=(name,cls,txt='')=>{const x=document.createElement(name);x.className=cls;x.textContent=txt;return x;};
  const b=(id,label,run)=>{const n=el('button','',label);n.type='button';n.id=id;n.onclick=run;return n;};
  host.classList.add('p07-lesson');panel.id='d11Controls';
  const textArea=area.querySelector('pre')||el('pre',''),stage=el('div','d11-stage');
  const full=el('pre','d11-print-task',text);full.setAttribute('aria-hidden','true');
  textArea.className='d11-task';textArea.id='d11Task';
  const measure=el('pre','d11-task d11-measure');measure.setAttribute('aria-hidden','true');
  const status=el('p','d11-part');status.id='d11Part';status.setAttribute('role','status');
  const toggle=b('d11Toggle','',()=>{
    if(!guard())return;panel.hidden=!panel.hidden;updateToggle();
  });
  toggle.className='d11-toggle';toggle.setAttribute('aria-controls',panel.id);
  function updateToggle(){
    toggle.setAttribute('aria-expanded',String(!panel.hidden));
    toggle.textContent=panel.hidden?L('Показать управление','Басқару панелін ашу'):L('Скрыть управление','Басқару панелін жасыру');
  }
  updateToggle();
  let source=text||L('Экран урока','Сабақ экраны'),pages=[],index=0,frame=0,done=false;
  let chars=typeof Intl.Segmenter==='function'?Array.from(new Intl.Segmenter(lang,{granularity:'grapheme'}).segment(source),s=>s.segment):Array.from(source);
  function turn(by){if(!done&&guard()){const next=Math.max(0,Math.min(pages.length-1,index+by));if(next!==index){index=next;show();}}}
  const prev=b('d11Prev',L('Предыдущая часть','Алдыңғы бөлік'),()=>turn(-1));
  const next=b('d11Next',L('Следующая часть','Келесі бөлік'),()=>turn(1));
  panel.prepend(prev,next);host.insertBefore(toggle,panel);stage.append(textArea,measure);area.prepend(status,stage);area.append(full);
  function show(){
    textArea.textContent=pages[index]?.s||'';
    const msg=L('Часть','Бөлік')+' '+(index+1)+' / '+pages.length;
    if(status.textContent!==msg)status.textContent=msg;
    prev.hidden=next.hidden=pages.length<2;
    prev.setAttribute('aria-disabled',String(index===0));next.setAttribute('aria-disabled',String(index===pages.length-1));
  }
  function fit(){
    if(done||stage.clientWidth<=0||stage.clientHeight<=0)return;
    const anchor=pages[index]?.start||0;pages=[];
    for(let start=0;start<chars.length;){
      let lo=start+1,hi=chars.length;
      while(lo<hi){
        const end=Math.ceil((lo+hi)/2);measure.textContent=chars.slice(start,end).join('');
        if(measure.scrollHeight<=measure.clientHeight+1)lo=end;else hi=end-1;
      }
      let cut=lo;
      if(lo<chars.length&&!/\s/u.test(chars[lo-1])){
        // Prefer a nearby word boundary. Unbroken words split only between graphemes.
        for(let i=lo-1;i>start+(lo-start)*0.55;i--)if(/\s/u.test(chars[i-1])){cut=i;break;}
      }
      pages.push({start,s:chars.slice(start,cut).join('')});start=cut;
    }
    measure.textContent='';index=Math.max(0,pages.findIndex((v,i)=>v.start<=anchor&&(!pages[i+1]||pages[i+1].start>anchor)));show();
  }
  function schedule(){cancelAnimationFrame(frame);if(!done)frame=requestAnimationFrame(fit);}
  function keys(e){
    if(done||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target.matches?.('input,textarea,select')||!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();e.stopImmediatePropagation();turn(e.key==='ArrowRight'?1:-1);
  }
  document.addEventListener('keydown',keys,true);
  const observer=new ResizeObserver(schedule);observer.observe(stage);fit();document.fonts?.ready.then(schedule);
  return ()=>{
    done=true;observer.disconnect();cancelAnimationFrame(frame);document.removeEventListener('keydown',keys,true);
    chars=[];source='';text='';pages=[];toggle.remove();full.remove();measure.remove();panel.hidden=false;
    host.classList.remove('p07-lesson');panel.removeAttribute('id');
  };
}
