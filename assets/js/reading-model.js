export const split=text=>String(text).split(/\s+/).filter(w=>/[\p{L}\p{N}]/u.test(w));
// Words read correctly in one minute
export function score(words,errors,seconds){
  const right=Math.max(0,words-errors);
  return {wpm:seconds>0?Math.round(right*60/seconds):0,errors,accuracy:words?Math.round(right*100/words):0};
}
export function trend(results){
  const by=new Map();
  for(const r of results){const old=by.get(r.name);by.set(r.name,{...r,before:old?old.wpm:null});}
  return [...by.values()].sort((a,b)=>a.name.localeCompare(b.name,'kk'));
}
