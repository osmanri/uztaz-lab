// The next pupil is always one of those asked least, so nobody is forgotten and nobody is asked all the time
export const count=r=>r?r.yes+r.part+r.no:0;
export function next(names,log,{away=[],last=''}={},rnd=Math.random){
  const here=names.filter(n=>!away.includes(n));
  if(!here.length) return null;
  const pool=here.length>1?here.filter(n=>n!==last):here,least=Math.min(...pool.map(n=>count(log[n])));
  const few=pool.filter(n=>count(log[n])===least);
  return few[Math.floor(rnd()*few.length)];
}
export function mark(log,name,kind){const r=log[name]||{yes:0,part:0,no:0};return {...log,[name]:{...r,[kind]:r[kind]+1}};}
