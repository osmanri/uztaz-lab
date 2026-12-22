// Pictures to a clean "scanned" page and a PDF made of JPEG pages. Everything happens on the device.
// The paper is brighter than the ink, so each pixel is compared with the brightest paper around it: shadows disappear.
export function clean(rgba,w,h,{gray=true}={}){
  const cell=Math.max(8,Math.round(Math.max(w,h)/48)),cw=Math.ceil(w/cell),ch=Math.ceil(h/cell),paper=new Float32Array(cw*ch),hist=new Uint16Array(256);
  const light=i=>(rgba[i]*77+rgba[i+1]*150+rgba[i+2]*29)>>8;
  for(let cy=0;cy<ch;cy++) for(let cx=0;cx<cw;cx++){
    hist.fill(0);let n=0;
    for(let y=cy*cell;y<Math.min(h,(cy+1)*cell);y+=2) for(let x=cx*cell;x<Math.min(w,(cx+1)*cell);x+=2){hist[light((y*w+x)*4)]++;n++;}
    let v=255,k=0;while(v>0&&(k+=hist[v])<n*.15) v--;
    paper[cy*cw+cx]=v;
  }
  // A cell full of ink takes the light of its neighbours
  const wide=new Float32Array(cw*ch);
  for(let y=0;y<ch;y++) for(let x=0;x<cw;x++){let m=0,s=0,n=0;for(let b=-1;b<=1;b++) for(let a=-1;a<=1;a++){const v=paper[Math.min(ch-1,Math.max(0,y+b))*cw+Math.min(cw-1,Math.max(0,x+a))];m=Math.max(m,v);s+=v;n++;}wide[y*cw+x]=Math.max(40,(m+s/n)/2);}
  for(let y=0;y<h;y++){
    const fy=Math.min(ch-1,Math.max(0,(y+.5)/cell-.5)),y0=Math.floor(fy),y1=Math.min(ch-1,y0+1),ty=fy-y0;
    for(let x=0;x<w;x++){
      const fx=Math.min(cw-1,Math.max(0,(x+.5)/cell-.5)),x0=Math.floor(fx),x1=Math.min(cw-1,x0+1),tx=fx-x0,i=(y*w+x)*4;
      const p=(wide[y0*cw+x0]*(1-tx)+wide[y0*cw+x1]*tx)*(1-ty)+(wide[y1*cw+x0]*(1-tx)+wide[y1*cw+x1]*tx)*ty;
      const f=v=>{const r=v/p;return r>=.88?255:Math.max(0,Math.round((r-.25)/.63*255));};
      if(gray) rgba[i]=rgba[i+1]=rgba[i+2]=f(light(i));
      else{rgba[i]=f(rgba[i]);rgba[i+1]=f(rgba[i+1]);rgba[i+2]=f(rgba[i+2]);}
    }
  }
  return rgba;
}
// pages: [{jpeg:Uint8Array,w,h}] on A4, turned sideways for wide pictures
export function pdf(pages){
  const enc=new TextEncoder(),parts=[],at=[];let size=0;
  const put=x=>{const b=typeof x==='string'?enc.encode(x):x;parts.push(b);size+=b.length;},obj=(n,run)=>{at[n]=size;put(n+' 0 obj\n');run();put('\nendobj\n');};
  put('%PDF-1.4\n');
  obj(1,()=>put('<</Type/Catalog/Pages 2 0 R>>'));
  obj(2,()=>put(`<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_,i)=>3+i*3+' 0 R').join(' ')}]>>`));
  pages.forEach((p,i)=>{
    const n=3+i*3,[W,H]=p.w>p.h?[842,595]:[595,842],m=14,k=Math.min((W-2*m)/p.w,(H-2*m)/p.h),w=p.w*k,h=p.h*k,draw=`q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${((W-w)/2).toFixed(2)} ${((H-h)/2).toFixed(2)} cm /I Do Q`;
    obj(n,()=>put(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</XObject<</I ${n+2} 0 R>>>>/Contents ${n+1} 0 R>>`));
    obj(n+1,()=>put(`<</Length ${draw.length}>>stream\n${draw}\nendstream`));
    obj(n+2,()=>{put(`<</Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.jpeg.length}>>stream\n`);put(p.jpeg);put('\nendstream');});
  });
  const start=size,n=3+pages.length*3;
  put(`xref\n0 ${n}\n0000000000 65535 f \n`+Array.from({length:n-1},(_,i)=>String(at[i+1]).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<</Size ${n}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`);
  return parts;
}
