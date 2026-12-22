// marks: {pupil:{mistake:count}}
export function common(marks,kinds){
  return kinds.map(k=>({k,who:Object.keys(marks).filter(n=>marks[n]?.[k]>0),n:Object.values(marks).reduce((s,m)=>s+(m[k]||0),0)})).filter(x=>x.n).sort((a,b)=>b.who.length-a.who.length||b.n-a.n);
}
