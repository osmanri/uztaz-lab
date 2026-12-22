// Paper answer cards. Each card carries a square code with the pupil's number; the side held up is the answer.
// Everything runs in the browser: a frame becomes black and white, dark squares are found, straightened and read.
export const letters='ABCD';
const N=4,CELLS=N+2;
const rot=code=>{let r=0;for(let y=0;y<N;y++)for(let x=0;x<N;x++) if(code>>(y*N+x)&1) r|=1<<(x*N+(N-1-y));return r;}; // a quarter turn clockwise
const bits=v=>{let n=0;for(;v;v&=v-1) n++;return n;};
// Codes differ from each other, and from their own turns, in at least four cells: one misread cell never gives another pupil.
export const codes=(()=>{
  const all=[];
  const taken=[];
  let seed=20261222;
  const rnd=()=>(seed=(Math.imul(seed,1103515245)+12345)>>>0)>>>8&65535;
  for(let tries=0;all.length<40&&tries<400000;tries++){
    const c=rnd(),n=bits(c);
    if(n<5||n>11) continue;
    const turns=[c];for(let i=0;i<3;i++) turns.push(rot(turns[i]));
    if(turns.slice(1).some(t=>bits(t^c)<4) || taken.some(o=>bits(o^c)<4)) continue;
    all.push(c);taken.push(...turns);
  }
  return all;
})();
const lookup=new Map();
// `turn` quarter turns clockwise bring side number `turn` of the card... down from the top, so the opposite count names the letter on top
codes.forEach((c,id)=>{let t=c;for(let k=0;k<4;k++){lookup.set(t,{id:id+1,answer:letters[(4-k)%4]});t=rot(t);}});

export function markerSvg(id,size=300){
  const u=size/CELLS,c=codes[id-1];let s=`<rect width="${size}" height="${size}" fill="#000"/>`;
  for(let y=0;y<N;y++)for(let x=0;x<N;x++) if(!(c>>(y*N+x)&1)) s+=`<rect x="${(x+1)*u}" y="${(y+1)*u}" width="${u+.4}" height="${u+.4}" fill="#fff"/>`;
  return s;
}
// One card: letters stand upright when their side is on top
export function cardSvg(id){
  const at=[[200,34,0],[366,200,90],[200,366,180],[34,200,270]];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#fff"/><g transform="translate(70 70)" shape-rendering="crispEdges">${markerSvg(id,260)}</g>`+
    at.map(([x,y,a],i)=>`<g transform="translate(${x} ${y}) rotate(${a})" font-family="Arial" text-anchor="middle"><text y="13" font-size="38" font-weight="bold">${letters[i]}</text><text x="120" y="9" font-size="17">№ ${id}</text></g>`).join('')+'</svg>';
}

export function gray({data,width:w,height:h}){
  const g=new Uint8Array(w*h);
  for(let i=0,j=0;i<g.length;i++,j+=4) g[i]=(data[j]+2*data[j+1]+data[j+2])>>2;
  return {g,w,h};
}
// Dark compared with the neighbourhood, so a window or a lamp in the frame does not matter
function threshold({g,w,h}){
  const sum=new Uint32Array((w+1)*(h+1));
  for(let y=0;y<h;y++){let row=0;for(let x=0;x<w;x++){row+=g[y*w+x];sum[(y+1)*(w+1)+x+1]=sum[y*(w+1)+x+1]+row;}}
  const out=new Uint8Array(w*h),r=Math.max(12,Math.round(Math.max(w,h)/18));
  for(let y=0;y<h;y++){
    const a=Math.max(0,y-r),b=Math.min(h,y+r+1);
    for(let x=0;x<w;x++){
      const l=Math.max(0,x-r),k=Math.min(w,x+r+1),n=(b-a)*(k-l);
      const s=sum[b*(w+1)+k]-sum[a*(w+1)+k]-sum[b*(w+1)+l]+sum[a*(w+1)+l];
      out[y*w+x]=g[y*w+x]*n<s*.86-n*3?1:0;
    }
  }
  return out;
}
function homography(p){
  const [a,b,c,d]=p,dx=b.x-c.x,ex=d.x-c.x,dy=b.y-c.y,ey=d.y-c.y,sx=a.x-b.x+c.x-d.x,sy=a.y-b.y+c.y-d.y,det=dx*ey-ex*dy;
  if(Math.abs(det)<1) return null;
  const u=(sx*ey-ex*sy)/det,v=(dx*sy-sx*dy)/det;
  const A=b.x-a.x+u*b.x,B=d.x-a.x+v*d.x,D=b.y-a.y+u*b.y,E=d.y-a.y+v*d.y;
  return (x,y)=>{const z=u*x+v*y+1;return [(A*x+B*y+a.x)/z,(D*x+E*y+a.y)/z];};
}
export function find(frame,max=40){
  const {g,w,h}=frame,dark=threshold(frame),stack=new Int32Array(w*h),found=[],least=Math.max(14,Math.min(w,h)*.014);
  for(let i=0;i<dark.length;i++){
    if(dark[i]!==1) continue;
    let n=1,l=w,r=0,t=h,b=0;
    stack[0]=i;dark[i]=2;
    for(let j=0;j<n;j++){
      const p=stack[j],x=p%w,y=(p-x)/w;
      if(x<l)l=x;if(x>r)r=x;if(y<t)t=y;if(y>b)b=y;
      if(x&&dark[p-1]===1){dark[p-1]=2;stack[n++]=p-1;}
      if(x<w-1&&dark[p+1]===1){dark[p+1]=2;stack[n++]=p+1;}
      if(y&&dark[p-w]===1){dark[p-w]=2;stack[n++]=p-w;}
      if(y<h-1&&dark[p+w]===1){dark[p+w]=2;stack[n++]=p+w;}
    }
    const W=r-l+1,H=b-t+1;
    if(W<least||H<least||W>w*.9||H>h*.9||W/H>2.6||H/W>2.6||n<W*H*.2||!l||!t||r===w-1||b===h-1) continue;
    const hit=read(g,w,h,stack,n);
    if(hit&&hit.id<=max) found.push(hit);
  }
  return found;
}
function read(g,w,h,stack,n){
  // Corners: the farthest point, the farthest from it, then the farthest on both sides of that diagonal
  let cx=0,cy=0;
  for(let j=0;j<n;j++){const p=stack[j],x=p%w;cx+=x;cy+=(p-x)/w;}
  cx/=n;cy/=n;
  const far=f=>{let best=-1,q=0;for(let j=0;j<n;j++){const p=stack[j],x=p%w,d=f(x,(p-x)/w);if(d>best){best=d;q=p;}}return {x:q%w,y:(q-q%w)/w,d:best};};
  const a=far((x,y)=>(x-cx)**2+(y-cy)**2),c=far((x,y)=>(x-a.x)**2+(y-a.y)**2);
  const side=(x,y)=>(c.x-a.x)*(y-a.y)-(c.y-a.y)*(x-a.x);
  const b=far((x,y)=>side(x,y)),d=far((x,y)=>-side(x,y)),len=Math.hypot(c.x-a.x,c.y-a.y);
  if(b.d<len*len*.22||d.d<len*len*.22) return;
  // Clockwise on the screen, from the corner nearest to the top left
  let p=[a,b,c,d];
  const mx=p.reduce((s,q)=>s+q.x,0)/4,my=p.reduce((s,q)=>s+q.y,0)/4;
  p=p.map(q=>({x:q.x+(q.x>mx?1:0),y:q.y+(q.y>my?1:0)})).sort((q,s)=>Math.atan2(q.y-my,q.x-mx)-Math.atan2(s.y-my,s.x-mx));
  const first=p.reduce((m,q,i)=>q.x+q.y<p[m].x+p[m].y?i:m,0);
  p=[...p.slice(first),...p.slice(0,first)];
  const top=Math.abs(Math.atan2(p[1].y-p[0].y,p[1].x-p[0].x));
  if(top>.62) return; // held too slanted: better no answer than a wrong one
  const map=homography(p);
  if(!map) return;
  const v=[];let lo=255,hi=0;
  for(let y=0;y<CELLS;y++)for(let x=0;x<CELLS;x++){
    let s=0;
    for(const dx of [.32,.5,.68])for(const dy of [.32,.5,.68]){
      const [X,Y]=map((x+dx)/CELLS,(y+dy)/CELLS),q=Math.round(Y-.5)*w+Math.round(X-.5);
      s+=g[q]??255;
    }
    s/=9;v.push(s);if(s<lo)lo=s;if(s>hi)hi=s;
  }
  if(hi-lo<45) return;
  const mid=(lo+hi)/2;let code=0;
  for(let y=0;y<CELLS;y++)for(let x=0;x<CELLS;x++){
    const black=v[y*CELLS+x]<mid;
    if(!x||!y||x===CELLS-1||y===CELLS-1){if(!black) return;}
    else if(black) code|=1<<((y-1)*N+x-1);
  }
  const hit=lookup.get(code);
  return hit&&{...hit,corners:p};
}
