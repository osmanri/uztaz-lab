// Questions come back after 1, 3, 7, 16 and 35 days; a forgotten one starts again. Days are plain 'YYYY-MM-DD' strings.
export const STEPS=[1,3,7,16,35];
export function plus(day,n){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
export const fresh=(q,a,group,day)=>({q,a,group,level:0,due:plus(day,STEPS[0])});
export function answer(card,knew,day){
  const level=knew?Math.min(card.level+1,STEPS.length):0;
  return {...card,level,due:level===STEPS.length?null:plus(day,STEPS[level])};
}
// The most overdue first, no more than fits in the first minutes of a lesson
export const due=(cards,group,day,max=5)=>cards.filter(c=>c.due&&c.due<=day&&(!group||c.group===group)).sort((a,b)=>a.due<b.due?-1:a.due>b.due?1:a.level-b.level).slice(0,max);
