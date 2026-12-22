// Desks are numbered row by row from the board; a desk has two places. Rules: front rows, not together, together.
export const deskOf=i=>i>>1;
export function broken(plan,{cols,front=[],apart=[],near=[]},rowsFront=2){
  const at=new Map(plan.map((n,i)=>[n,i])),out=[];
  for(const n of front) if(at.has(n)&&Math.floor(deskOf(at.get(n))/cols)>=rowsFront) out.push({kind:'front',a:n});
  for(const [a,b] of apart) if(at.has(a)&&at.has(b)){
    const p=deskOf(at.get(a)),q=deskOf(at.get(b)),dr=Math.abs(Math.floor(p/cols)-Math.floor(q/cols)),dc=Math.abs(p%cols-q%cols);
    if(dr+dc<=1) out.push({kind:'apart',a,b});
  }
  for(const [a,b] of near) if(at.has(a)&&at.has(b)&&deskOf(at.get(a))!==deskOf(at.get(b))) out.push({kind:'near',a,b});
  return out;
}
// Random start, then swaps that never make it worse. Enough for a class, runs in a blink.
export function arrange(names,rules,seats,rnd=Math.random){
  let best=null,least=1e9;
  for(let go=0;go<12&&least>0;go++){
    const p=[...names,...Array(Math.max(0,seats-names.length)).fill('')];
    // Empty places go to the back
    for(let i=names.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[p[i],p[j]]=[p[j],p[i]];}
    let n=broken(p,rules).length;
    // Pupils stay at the front desks; free places are used only when the rules cannot be kept otherwise
    const range=go<9?names.length:p.length;
    for(let k=0;k<2500&&n>0;k++){
      const i=Math.floor(rnd()*range),j=Math.floor(rnd()*range);
      if(p[i]===p[j]) continue;
      [p[i],p[j]]=[p[j],p[i]];const m=broken(p,rules).length;
      if(m<=n) n=m;else [p[i],p[j]]=[p[j],p[i]];
    }
    if(n<least){least=n;best=p;}
  }
  return best;
}
