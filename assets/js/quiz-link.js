// The historic fragment is plain UTF-8 JSON in URL-safe base64. This is not encryption.
(function(){
  const createMax=16000,readMax=160000;
  const line=(v,max)=>typeof v==='string'&&!!v.trim()&&v.length<=max;
  function data(x){
    if(!x||!Array.isArray(x.q)||!x.q.length||x.q.length>40||x.t!=null&&(typeof x.t!=='string'||x.t.length>320))return null;
    const rows=[];
    for(const r of x.q){
      if(!r||!line(r.q,800)||!Array.isArray(r.o)||r.o.length<2||r.o.length>4||
         !r.o.every(v=>line(v,480))||!Number.isInteger(r.c)||r.c<0||r.c>=r.o.length)return null;
      rows.push({q:r.q,o:r.o.slice(),c:r.c});
    }
    return {t:x.t||'',q:rows,p:x.p===1||x.p===true?1:0};
  }
  function encode(x){
    const valid=data(x);if(!valid)return null;
    const bytes=new TextEncoder().encode(JSON.stringify(valid));
    if(bytes.length>Math.ceil(createMax*3/4))return null;
    const s=btoa(Array.from(bytes,b=>String.fromCharCode(b)).join('')).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    return s.length<=createMax?s:null;
  }
  function decode(hash){
    if(typeof hash!=='string'||hash.length>readMax+512)return null;
    const m=/(?:^#|&)d=([A-Za-z0-9_+\/-]+={0,2})(?:&|$)/.exec(hash);
    if(!m||m[1].length>readMax)return null;
    try{
      const s=atob(m[1].replace(/-/g,'+').replace(/_/g,'/'));
      const bytes=Uint8Array.from(s,c=>c.charCodeAt(0));
      return data(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
    }catch{return null;}
  }
  window.ULQuizLink=Object.freeze({encode,decode,createMax,readMax});
})();
