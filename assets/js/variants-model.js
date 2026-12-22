// One ordinary task with numbers becomes a different task for every pupil. No formulas in the text: numbers are found by themselves.
export const NAMES='ABCDEFGH';
const NUMBER=/\d+(?:[.,]\d+)?/g;
export function numbers(text){
  return [...String(text).matchAll(NUMBER)].slice(0,8).map(m=>{
    const v=+m[0].replace(',','.'),dec=(m[0].split(/[.,]/)[1]||'').length,step=10**-dec*(dec===0&&v>=100&&v%10===0?10:1);
    const spread=Math.max(step*3,v*.5);
    const snap=x=>+(Math.round(x/step)*step).toFixed(dec);
    return {at:m.index,len:m[0].length,v,dec,step,from:Math.max(step,snap(v-spread)),to:snap(v+spread)};
  });
}
// A tiny calculator instead of eval: + - * / ( ) and the letters
export function calc(text,values){
  const s=String(text).toUpperCase().replace(/[×·]/g,'*').replace(/[÷:]/g,'/').replace(/[−–]/g,'-').replace(/,/g,'.').replace(/\s/g,'').replace(/[АВСЕН]/g,c=>'ABCEH'['АВСЕН'.indexOf(c)]);
  let i=0;
  const sum=()=>{let a=mul();while(s[i]==='+'||s[i]==='-'){const o=s[i++],b=mul();a=o==='+'?a+b:a-b;}return a;};
  const mul=()=>{let a=one();while(s[i]==='*'||s[i]==='/'){const o=s[i++],b=one();a=o==='*'?a*b:a/b;}return a;};
  const one=()=>{
    if(s[i]==='-'){i++;return -one();}
    if(s[i]==='('){i++;const v=sum();if(s[i++]!==')') throw 0;return v;}
    const n=/^\d+(\.\d+)?/.exec(s.slice(i));if(n){i+=n[0].length;return +n[0];}
    const k=NAMES.indexOf(s[i]);if(s[i]===undefined||k<0||values[k]===undefined) throw 0;i++;return values[k];
  };
  try{if(!s) return null;const v=sum();return i===s.length&&Number.isFinite(v)?v:null;}catch{return null;}
}
const show=(v,dec)=>v.toFixed(dec).replace('.',',');
export const pretty=v=>String(+v.toFixed(4)).replace('.',',');
export function fill(task,values){
  let out='',from=0;
  task.nums.forEach((n,i)=>{out+=task.text.slice(from,n.at)+show(values[i],n.dec);from=n.at+n.len;});
  return out+task.text.slice(from);
}
// Every variant is different; the answer is kept whole when the teacher's own example is whole, and never negative unless it was
export function make(task,count,rnd=Math.random){
  const own=calc(task.formula,task.nums.map(n=>n.v)),whole=own!==null&&Number.isInteger(+own.toFixed(6)),seen=new Set(),list=[];
  const pick=n=>{if(n.fixed) return n.v;const k=Math.round((n.to-n.from)/n.step);return +(n.from+Math.floor(rnd()*(k+1))*n.step).toFixed(n.dec);};
  for(let tries=0;list.length<count&&tries<count*400;tries++){
    const v=task.nums.map(pick),a=calc(task.formula,v),key=v.join('|');
    if(task.formula&&a===null) continue;
    if(a!==null&&(whole&&!Number.isInteger(+a.toFixed(6))||own>=0&&a<0)) continue;
    // After the honest attempts run out, a repeat is better than an empty sheet
    if(seen.has(key)&&tries<count*300) continue;
    seen.add(key);list.push({text:fill(task,v),answer:a===null?'':pretty(a)});
  }
  return {list,unique:seen.size>=list.length&&list.length===count};
}
