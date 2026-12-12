(function(){
  var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine=window.matchMedia&&window.matchMedia('(pointer: fine)').matches;
  function rnd(a,b){return a+Math.random()*(b-a)}
  function el(tag,cls,html){var e=document.createElement(tag);e.className=cls;if(html)e.innerHTML=html;return e}

  /* scroll progress */
  var bar=el('div','az-progress');document.body.appendChild(bar);
  function prog(){var h=document.documentElement,m=h.scrollHeight-h.clientHeight;bar.style.transform='scaleX('+(m>0?h.scrollTop/m:0)+')'}
  addEventListener('scroll',prog,{passive:true});prog();

  /* ---------- school decorations ---------- */
  var ink={
    formula:'<svg class="hide-m" width="190" height="60" viewBox="0 0 190 60"><text class="hand" x="4" y="40">a² + b² = c²</text></svg>',
    plane:'<svg width="120" height="90" viewBox="0 0 120 90"><path d="M8 50 L110 10 L70 80 L58 56 Z M58 56 L110 10"/><path d="M8 50 C-10 70 20 88 40 84" stroke-dasharray="4 7"/></svg>',
    star:'<svg class="red" width="54" height="54" viewBox="0 0 54 54"><path d="M27 4 L33 21 L50 21 L36 32 L42 49 L27 38 L12 49 L18 32 L4 21 L21 21 Z"/></svg>',
    tri:'<svg class="hide-m" width="110" height="100" viewBox="0 0 110 100"><path d="M8 92 L8 8 L100 92 Z"/><path d="M24 76 L24 46 L56 76 Z"/><path d="M8 20 h8 M8 32 h6 M8 44 h8 M8 56 h6 M8 68 h8 M8 80 h6"/></svg>',
    atom:'<svg class="hide-m" width="96" height="96" viewBox="0 0 96 96"><ellipse cx="48" cy="48" rx="42" ry="15"/><ellipse cx="48" cy="48" rx="42" ry="15" transform="rotate(60 48 48)"/><ellipse cx="48" cy="48" rx="42" ry="15" transform="rotate(-60 48 48)"/><circle cx="48" cy="48" r="4"/></svg>',
    grade:'<svg class="red" width="80" height="80" viewBox="0 0 80 80"><circle cx="40" cy="40" r="30" stroke-dasharray="170 30"/><text class="hand red" x="27" y="52" style="font-size:38px">5</text></svg>',
    apple:'<svg class="hide-m red" width="64" height="70" viewBox="0 0 64 70"><path d="M32 22 C18 10 2 20 6 40 C10 60 24 68 32 62 C40 68 54 60 58 40 C62 20 46 10 32 22 Z"/><path d="M32 22 C32 14 36 8 42 6"/><path d="M36 12 C44 6 52 10 50 16 C44 18 38 16 36 12 Z"/></svg>'
  };
  function place(host,html,css){var d=document.createElement('div');d.innerHTML=html;var n=d.firstChild;n.style.cssText+=css;host.appendChild(n)}
  var first=document.querySelector('.hero-section,.page-hero')||document.querySelector('main > section');
  if(first){
    first.classList.add('nb');
    var holes=el('div','nb-holes');first.insertBefore(holes,first.firstChild);
    var dc=el('div','deco');dc.setAttribute('aria-hidden','true');first.insertBefore(dc,first.firstChild);
    place(dc,ink.formula,'left:6%;top:22%;transform:rotate(-8deg)');
    place(dc,ink.plane,'right:7%;top:16%;transform:rotate(6deg)');
    place(dc,ink.star,'left:13%;bottom:18%;transform:rotate(-12deg)');
    place(dc,ink.tri,'right:10%;bottom:14%;transform:rotate(8deg)');
    place(dc,ink.atom,'left:3%;top:52%;');
    place(dc,ink.grade,'right:4%;top:48%;transform:rotate(10deg)');
    place(dc,ink.apple,'left:26%;top:9%;transform:rotate(-10deg)');
  }
  var chalkWords=['π ≈ 3,14','x + 5 = 12','H₂O','√49 = 7','Сабақ ✓','2 × 3 = 6','S = a · b'];
  document.querySelectorAll('.board,.lead-section').forEach(function(b,bi){
    var dc=el('div','deco');dc.setAttribute('aria-hidden','true');
    [[4,8,-8],[82,12,6],[6,78,4],[86,74,-6]].forEach(function(p,i){
      var c=el('span','chalk hide-m');c.textContent=chalkWords[(bi*4+i)%chalkWords.length];
      c.style.cssText='left:'+p[0]+'%;top:'+p[1]+'%;transform:rotate('+p[2]+'deg)';dc.appendChild(c)});
    b.insertBefore(dc,b.firstChild);
  });

  /* ---------- buttons: sparkles + ripple + magnetic ---------- */
  document.querySelectorAll('.btn-primary:not(.btn-sm)').forEach(function(b){
    for(var i=0;i<6;i++){var s=el('i','az-sp','✦');s.style.cssText='--l:'+(8+i*16)+'%;--fs:'+(9+(i%3)*4)+'px;--dl:'+(i*.13)+'s';b.appendChild(s)}
    if(fine&&!reduce){
      b.addEventListener('pointermove',function(e){var r=b.getBoundingClientRect();b.style.translate=((e.clientX-r.left-r.width/2)*.12)+'px '+((e.clientY-r.top-r.height/2)*.22)+'px'});
      b.addEventListener('pointerleave',function(){b.style.translate=''});
    }
  });
  document.addEventListener('pointerdown',function(e){
    var b=e.target.closest&&e.target.closest('.btn');if(!b||reduce)return;
    var r=b.getBoundingClientRect(),d=Math.max(r.width,r.height)*2.2,s=el('span','az-ripple');
    s.style.cssText='width:'+d+'px;height:'+d+'px;left:'+(e.clientX-r.left-d/2)+'px;top:'+(e.clientY-r.top-d/2)+'px';
    b.appendChild(s);setTimeout(function(){s.remove()},750);
  });

  /* ---------- cards: spotlight, glow border, 3D tilt ---------- */
  document.querySelectorAll('.showcase-card,.course-card,.feature-box').forEach(function(c){
    c.insertBefore(el('span','az-glowb'),c.firstChild);c.insertBefore(el('span','az-spot'),c.firstChild);
    if(!fine||reduce)return;
    c.addEventListener('pointermove',function(e){
      var r=c.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
      c.style.setProperty('--mx',x+'px');c.style.setProperty('--my',y+'px');
      
    });
    
  });

  /* ---------- text: wave reveal on hero h1 ---------- */
  function wave(root){
    var n=0;
    (function walk(node){
      [].slice.call(node.childNodes).forEach(function(ch){
        if(ch.nodeType===3){
          var frag=document.createDocumentFragment();
          ch.textContent.split(/(\s+)/).forEach(function(w){
            if(!w)return;
            if(/^\s+$/.test(w)){frag.appendChild(document.createTextNode(' '));return}
            var ws=el('span','az-w');
            w.split('').forEach(function(l){var c=el('span','az-ch');c.style.setProperty('--i',n++);c.textContent=l;ws.appendChild(c)});
            frag.appendChild(ws);
          });
          node.replaceChild(frag,ch);
        }else if(ch.nodeType===1&&!ch.classList.contains('az-cycle')){walk(ch)}
      });
    })(root);
  }
  var h1=document.querySelector('.hero-section h1');
  

  /* headline slot: two layers cross-fade, nothing else moves */
  document.querySelectorAll('.az-slot').forEach(function(slot){
    var words=(slot.getAttribute('data-words')||'').split('|'),i=0;
    var A=el('span','','<b>'+words[0]+'</b>'),B=el('span','below','');slot.appendChild(A);slot.appendChild(B);
    if(words.length<2||reduce)return;
    setInterval(function(){
      i=(i+1)%words.length;B.innerHTML='<b>'+words[i]+'</b>';B.className='below';void B.offsetWidth;
      A.className='hide';B.className='';var t=A;A=B;B=t;
    },2800);
  });

  /* counters */
  var cnt=document.querySelectorAll('[data-count]');
  if(cnt.length&&'IntersectionObserver' in window){
    var co=new IntersectionObserver(function(en){en.forEach(function(x){
      if(!x.isIntersecting)return;co.unobserve(x.target);
      var t=x.target,end=+t.getAttribute('data-count'),suf=t.getAttribute('data-suffix')||'',t0=null;
      if(reduce){t.textContent=end+suf;return}
      (function step(ts){t0=t0||ts;var p=Math.min((ts-t0)/1600,1),e=1-Math.pow(1-p,4);t.textContent=Math.round(end*e)+suf;if(p<1)requestAnimationFrame(step)})(performance.now());
    })},{threshold:.4});
    cnt.forEach(function(c){co.observe(c)});
  }

  /* blur-in headings on scroll */
  var els=document.querySelectorAll('.page-hero h1,.section-header h2,.section-header p,.lead-info h2');
  if('IntersectionObserver' in window&&!reduce){
    var io=new IntersectionObserver(function(en){en.forEach(function(x){if(x.isIntersecting){x.target.classList.add('in');io.unobserve(x.target)}})},{threshold:.15});
    els.forEach(function(e){e.classList.add('az-blur');if(e.tagName==='P')e.style.transitionDelay='.12s';io.observe(e)});
  }

  /* ticker loop */
  document.querySelectorAll('.az-ticker-track').forEach(function(t){t.innerHTML+=t.innerHTML});
})();
