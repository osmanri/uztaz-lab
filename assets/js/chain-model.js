// "Question = answer", one pair in a line
export function pairs(text){
  const rows=[],bad=[];
  String(text).split(/\r?\n/).forEach((l,i)=>{
    if(!l.trim()) return;
    const m=l.includes('\t')?l.split('\t'):l.split(/\s+[=–—-]\s+|\s*\|\s*/);
    // "7 × 8 = 56" and "a + b = c = 5": the answer is after the last sign
    if(m.length>=2&&m[0].trim()&&m.at(-1).trim()) rows.push({q:(m.length>2?l.slice(0,l.lastIndexOf(m.at(-1))).replace(/\s*[=–—|-]\s*$/,''):m[0]).trim(),a:m.at(-1).trim()});
    else bad.push(i+1);
  });
  return {rows:rows.slice(0,40),bad};
}
// Card i says answer i and asks question i+1, so the round comes back to the first pupil
export const chain=rows=>rows.map((r,i)=>({have:r.a,ask:rows[(i+1)%rows.length].q}));
export function repeated(rows){const n=new Map();for(const r of rows) n.set(r.a.toLowerCase(),(n.get(r.a.toLowerCase())||0)+1);return [...n].filter(([,c])=>c>1).map(([a])=>a);}
