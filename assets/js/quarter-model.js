// Quarter mark by the order No. 125 as amended by No. 257-НҚ of 16 September 2026 (in force since 1 September 2026).
// https://adilet.zan.kz/rus/docs/V080005191_  items 2-14, 2-15, 28 and appendix 1.
export const primaryMax={2:12,3:14,4:16};
const round=x=>Math.round(x+1e-9);
export const markOf=p=>round(p)>=85?5:round(p)>=65?4:round(p)>=40?3:2;
const from={3:40,4:65,5:85};
// "8 9 7" is a list of lesson points, "8,5" is a ready average. Returns {avg} | {empty} | {error}
export function formative(raw){
  const text=String(raw??'').trim();
  if(!text) return {empty:true};
  const parts=text.split(/[\s;/]+/).filter(Boolean);
  if(parts.some(p=>!/^\d{1,2}([.,]\d{1,2})?$/.test(p))) return {error:true};
  const v=parts.map(p=>+p.replace(',','.'));
  if(v.some(x=>x>10||x<1)) return {error:true};
  return {avg:v.reduce((a,b)=>a+b,0)/v.length,n:v.length};
}
export function points(raw,max){
  const text=String(raw??'').trim();
  if(!text) return {empty:true};
  if(!/^\d{1,3}([.,]\d)?$/.test(text)) return {error:true};
  const v=+text.replace(',','.');
  return v>max?{error:true}:{v};
}
// works: [{raw,max}] section works of the quarter; final: {raw,max} or null; kind: 'primary' | 'senior' | 'half'
export function quarter({kind,fo,works,final}){
  const f=formative(fo),w=works.map(x=>({...points(x.raw,x.max),max:x.max})),c=final?points(final.raw,final.max):{empty:true};
  const bad=[f,...w,c].findIndex(x=>x.error);
  if(bad>=0) return {error:bad};
  if(f.empty&&w.every(x=>x.empty)&&c.empty) return {empty:true};
  if(f.empty) return {wait:'fo'};
  const share=kind==='senior'?[25,25,50]:[50,50,0],F=f.avg*10;
  const done=w.filter(x=>!x.empty),left=w.filter(x=>x.empty);
  const got=done.reduce((s,x)=>s+x.v,0),max=w.reduce((s,x)=>s+x.max,0);
  // What is still ahead: the final work when section works are in, otherwise the section works themselves
  const open=kind==='senior'?(c.empty&&!left.length?'final':left.length?'works':''):left.length?'works':'';
  const total=(add,fin)=>F*share[0]/100+(max?(got+add)/max:0)*share[1]+(share[2]?(fin/final.max)*share[2]:0);
  if(!open) return {percent:round(total(0,c.v)),exact:total(0,c.v),mark:markOf(total(0,c.v))};
  if(open==='works'&&(kind==='senior'&&c.empty)) return {wait:'works'};
  const top=open==='final'?final.max:left.reduce((s,x)=>s+x.max,0),need={};
  for(const m of [3,4,5]){
    need[m]=null;
    for(let x=0;x<=top;x++) if(round(open==='final'?total(0,x):total(x,c.v))>=from[m]){need[m]=x;break;}
  }
  return {need,top,open,left:left.length};
}
export function summary(rows){
  const marks=rows.filter(r=>r.mark).map(r=>r.mark),n=marks.length;
  if(!n) return null;
  const c=m=>marks.filter(x=>x===m).length;
  return {n,5:c(5),4:c(4),3:c(3),2:c(2),quality:Math.round((c(5)+c(4))*100/n),passed:Math.round((n-c(2))*100/n)};
}
