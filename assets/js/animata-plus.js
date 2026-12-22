// Livelier motion for the whole site; the drawing part is in animata-plus.css. Adapted from Animata (animata.design,
// MIT License, (c) Animata): backgrounds, Glowing Card, Staggered Card, Scroll Reveal, Ripple Button, Typing Text.
// Decoration only: it never delays a click, hides content or changes a label.
(() => {
  'use strict';
  if (new URLSearchParams(location.search).get('embed') === '1') return;
  const root=document.documentElement,KEY='ul_motion',kk=()=>root.lang==='kk';
  const calm=matchMedia('(prefers-reduced-motion:reduce),(forced-colors:active)');
  const tool=/^\/app\//.test(location.pathname);
  const off=()=>calm.matches||root.dataset.ax==='off'||root.hasAttribute('data-projector')||!!document.fullscreenElement;
  const store=()=>window.ULPrivate?.local;
  function read(){try{return store()?.getItem(KEY)==='off';}catch{return false;}}
  function apply(){if(read()) root.dataset.ax='off';else delete root.dataset.ax;}

  // ---------- backgrounds ----------
  const KINDS={'':'blob','/send':'beam','/poll':'dot','/quarter':'grid','/parents':'blob','/two-classes':'lines','/homework':'zigzag','/variants':'grid','/chain':'dot','/seating':'lines','/photo-pdf':'blob','/recall':'star','/ask':'beam','/pace':'lines','/captions':'dot','/noise':'beam','/reading':'blob','/notebooks':'grid','/missed':'zigzag','/awards':'star','/kit':'blob','/ai':'star',
    '/lesson':'grid','/my':'dot','/sor-analysis':'grid','/sor-builder':'dot','/constructor':'zigzag','/for-teachers/app':'dot','/help':'blob','/play':'star'};
  function background(){
    if(tool||!document.body.matches('.calm,.send-page')) return;
    const kind=KINDS[location.pathname.replace(/\/(index\.html)?$/,'')]||'blob',box=document.createElement('div');
    box.className='ax-bg';box.dataset.kind=kind;box.setAttribute('aria-hidden','true');
    const count={blob:3,beam:14,star:7}[kind]||1;
    for(let i=0;i<count;i++){
      const n=document.createElement('i'),r=k=>((Math.sin((i+1)*k)*43758.5453)%1+1)%1;
      if(kind==='beam') n.style.cssText=`--l:${(i+.5)*100/count}%;--h:${40+r(3)*70}px;--d:${5+r(7)*7}s;--w:${r(11)*6}s`;
      if(kind==='star') n.style.cssText=`--l:${r(5)*60}%;--t:${20+r(9)*260}px;--d:${6+r(7)*6}s;--w:${i*1.3}s`;
      box.append(n);
    }
    if(count===1){
      const light=document.createElement('i');light.className='ax-light';box.append(light);
      let waiting=false;
      addEventListener('pointermove',e=>{
        if(waiting||e.pointerType==='touch'||scrollY>620) return;
        waiting=true;requestAnimationFrame(()=>{waiting=false;light.style.setProperty('--ax-mx',e.clientX+'px');light.style.setProperty('--ax-my',e.clientY+scrollY+'px');});
      },{passive:true});
    }
    document.body.prepend(box);
    // Nobody sees it: nothing moves
    new IntersectionObserver(([e])=>box.toggleAttribute('data-rest',!e.isIntersecting)).observe(box);
  }

  // ---------- cards ----------
  const GLOW='.td-new a,.td-files a,.td-more a,.my-card,.hw-item,.catalog-card,.showcase-card,.course-card';
  addEventListener('pointermove',e=>{
    if(e.pointerType==='touch'||!(e.target instanceof Element)) return;
    const card=e.target.closest(GLOW);
    if(!card||off()) return;
    const r=card.getBoundingClientRect();
    card.classList.add('ax-glow');
    card.style.setProperty('--ax-x',e.clientX-r.left+'px');card.style.setProperty('--ax-y',e.clientY-r.top+'px');
  },{passive:true});

  // Staggered Card + Scroll Reveal. The resting state is the normal page, so a failure or a printout never leaves a gap.
  const RISE='.td-new a,.td-files a,.td-more a,.td-tool,.td-continue,.kit-card,.drop-card,.showcase-card,.course-card,.sor-pick,.support-grid>details,.site-footer .footer-col,.feature-box';
  function reveal(){
    if(tool||!('IntersectionObserver' in window)) return;
    const eye=new IntersectionObserver(rows=>{
      let i=0;
      for(const {target,isIntersecting} of rows){
        if(!isIntersecting) continue;
        eye.unobserve(target);
        if(!off()) target.animate([{opacity:0,translate:'0 26px'},{opacity:1,translate:'0 0'}],{duration:520,delay:Math.min(i++,8)*70,easing:'cubic-bezier(.2,.75,.2,1)',fill:'backwards'});
      }
    });
    document.querySelectorAll(RISE).forEach(x=>eye.observe(x));
  }

  // ---------- buttons ----------
  // Ripple: one soft wave leaves the pressed button. No extra element, so the label and the size stay as they are.
  addEventListener('click',e=>{
    if(!(e.target instanceof Element)||off()) return;
    const b=e.target.closest('button,a.btn,a.kit-btn,a.drop-btn,a.an,.td-send,.td-act,.td-new a,.td-files a,.td-more a,.tabbar a');
    if(!b||b.disabled||b.closest('[data-an=none],.lesson-board,.leaflet-container')) return;
    b.animate([{outline:'2px solid rgba(37,99,235,.55)',outlineOffset:'0px'},{outline:'2px solid rgba(37,99,235,0)',outlineOffset:'12px'}],{duration:480,easing:'ease-out'});
  },{capture:true,passive:true});

  // ---------- Typing Text: ideas in the search field, until the teacher touches it ----------
  function typing(){
    const input=document.querySelector('.td-search input');
    if(!input) return;
    const rest=input.placeholder,words=kk()?['Таймер','БЖБ талдауы','Топтарға бөлу','Кроссворд','Сабақ жоспары']:['Таймер','Анализ СОР','Разделить на группы','Кроссворд','План урока'];
    let on=true,w=0,n=0,back=false,shown=true;
    const stop=()=>{on=false;input.placeholder=rest;};
    input.addEventListener('focus',stop,{once:true});input.addEventListener('input',stop,{once:true});
    new IntersectionObserver(([e])=>{shown=e.isIntersecting;}).observe(input);
    (function step(){
      if(!on) return;
      if(off()){input.placeholder=rest;return setTimeout(step,1500);}
      if(document.hidden||!shown) return setTimeout(step,800);
      const word=words[w];
      n+=back?-1:1;input.placeholder=(kk()?'Іздеу: ':'Найти: ')+word.slice(0,n);
      if(n===word.length&&!back){back=true;return setTimeout(step,1700);}
      if(n<=0){back=false;if(++w===words.length){input.placeholder=rest;return;}}
      setTimeout(step,back?35:85);
    })();
  }

  // ---------- the switch in the profile ----------
  function label(b){b.setAttribute('aria-pressed',String(root.dataset.ax!=='off'));b.textContent=root.dataset.ax==='off'?(kk()?'Анимацияны қосу':'Включить анимации'):(kk()?'Анимацияны өшіру':'Выключить анимации');}
  addEventListener('click',e=>{
    const b=e.target instanceof Element&&e.target.closest('[data-motion-toggle]');
    if(!b) return;
    try{if(root.dataset.ax==='off') store().removeItem(KEY);else store().setItem(KEY,'off');}catch{/* lasts for this page */}
    if(root.dataset.ax==='off') delete root.dataset.ax;else root.dataset.ax='off';
    label(b);
  });
  function start(){
    apply();root.classList.add('ax-on');
    // Old school computers get the same picture, but the background stands still
    if((navigator.deviceMemory||8)<=2||(navigator.hardwareConcurrency||8)<=2) root.dataset.axLow='';
    background();reveal();typing();
    new MutationObserver(()=>document.querySelectorAll('[data-motion-toggle]:not([aria-pressed])').forEach(label)).observe(document.body,{childList:true});
  }
  (window.ULPrivate?.ready||Promise.resolve()).then(()=>document.readyState==='loading'?addEventListener('DOMContentLoaded',start,{once:true}):start());
})();
