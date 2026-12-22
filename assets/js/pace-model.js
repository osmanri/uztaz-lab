// Stages in minutes. When a stage runs late, the rest is squeezed in proportion so that the lesson still ends on time.
export const total=s=>s.reduce((a,x)=>a+x.min,0);
export function left(stages,i,secondsLeft){
  const rest=stages.slice(i),sum=total(rest)||1;
  return rest.map(s=>({...s,sec:Math.max(0,Math.round(s.min*secondsLeft/sum))}));
}
