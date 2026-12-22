// A lesson for two or three grades at once. The teacher can be with one grade only, so every step names one, or all together.
const colors=3;
export function plan(classes,minutes){
  const n=Math.min(colors,Math.max(2,classes)),start=3,end=minutes>=35?5:3;
  // Explanation for each grade, then a shorter round of checking and help
  const rounds=n===2&&minutes>=30?[.58,.42]:[1],free=minutes-start-end,steps=[{min:start,who:'all',stage:'start'}];
  let used=0;
  rounds.forEach((share,r)=>{for(let i=0;i<n;i++){
    const last=r===rounds.length-1&&i===n-1,min=last?free-used:Math.max(1,Math.round(free*share/n));
    used+=min;steps.push({min,who:i,stage:r||rounds.length===1&&false?'check':'teach'});
  }});
  steps.push({min:end,who:'all',stage:'end'});
  return steps;
}
export const total=steps=>steps.reduce((s,x)=>s+x.min,0);
// What pupils of grade `c` do at step `i`: with the teacher, alone before the teacher comes, or alone after it
export function role(steps,i,c){
  if(steps[i].who==='all') return 'all';
  if(steps[i].who===c) return 'teacher';
  return steps.slice(0,i).some(s=>s.who===c)?'after':'before';
}
export function at(steps,seconds){
  let left=Math.max(0,seconds);
  for(let i=0;i<steps.length;i++){const s=steps[i].min*60;if(left<s) return {i,left:s-left,part:left/s};left-=s;}
  return {i:steps.length,left:0,part:1};
}
