// Small shared pieces of the teacher's newer pages: /poll, /quarter, /parents, /two-classes, /homework.
await globalThis.window?.ULPrivate?.ready;
export const KK=globalThis.document?.documentElement.lang==='kk';
export const T=(ru,kk)=>KK?kk:ru;
export function el(tag,cls='',...kids){
  const e=document.createElement(tag);
  if(cls) e.className=cls;
  e.append(...kids.filter(k=>k!==null&&k!==undefined&&k!==false));
  return e;
}
export function icon(name){const i=el('i','fa fa-'+name);i.setAttribute('aria-hidden','true');return i;}
export function btn(text,name,run,cls=''){
  const b=el('button','kit-btn '+cls,name&&icon(name),el('span','',text));
  b.type='button';if(run) b.onclick=run;
  return b;
}
export function field(label,input,hint){
  return el('label','kit-field',el('span','',label),input,hint&&el('small','',hint));
}
export function input(value='',opts={}){return Object.assign(el('input'),{value,autocomplete:'off',...opts});}
export function choice(options,value,run){
  const s=el('select');
  for(const [v,text] of options) s.append(new Option(text,v,false,String(v)===String(value)));
  s.onchange=()=>run(s.value);
  return s;
}
// The teacher's own choice decides how long this lives: one tab, or this device
export const load=(key,fallback)=>{try{return JSON.parse(window.ULPrivate.local.getItem(key))??fallback;}catch{return fallback;}};
export const save=(key,data)=>{try{window.ULPrivate.local.setItem(key,JSON.stringify(data));return true;}catch{return false;}};
export async function copy(text,button){
  let ok=true;
  try{await navigator.clipboard.writeText(text);}
  catch{const t=el('textarea');t.value=text;document.body.append(t);t.select();ok=document.execCommand('copy');t.remove();}
  const s=button?.querySelector('span'),old=s?.textContent;
  if(s){s.textContent=ok?T('Скопировано','Көшірілді'):T('Не удалось скопировать','Көшіру мүмкін болмады');setTimeout(()=>{s.textContent=old;},1600);}
}
export const whatsapp=text=>{const a=el('a','kit-btn kit-wa',icon('paper-plane'),el('span','','WhatsApp'));a.href='https://wa.me/?text='+encodeURIComponent(text);a.target='_blank';a.rel='noopener noreferrer';return a;};
// Only the given sheet is printed, whatever the page around it looks like
export function printSheet(html,css){
  document.getElementById('kitPrint')?.remove();
  const f=el('iframe');f.id='kitPrint';f.setAttribute('aria-hidden','true');f.tabIndex=-1;
  f.style.cssText='position:fixed;width:1px;height:1px;right:0;bottom:0;border:0;opacity:0';
  f.srcdoc=`<!doctype html><meta charset="utf-8"><title>Ustaz Lab</title><style>*{box-sizing:border-box}body{margin:0;font:12pt/1.4 Arial,sans-serif;color:#000}${css}</style>${html}`;
  f.onload=()=>{f.contentWindow.focus();f.contentWindow.print();};
  document.body.append(f);
}
export const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

// A table like in Excel: paste a block, Enter goes down, a new row appears by itself. rows: array of arrays of text.
export function sheet({cols,rows,onChange,output=[],minRows=6}){
  const box=el('div','kit-sheet'),table=el('table'),head=el('tr'),body=el('tbody');
  head.append(el('th','','№'));
  for(const c of [...cols,...output]) head.append(el('th',c.cls||'',c.head||c.label));
  table.append(el('thead','',head),body);box.append(table);
  const inputs=[],outs=[];
  function addRow(){
    const r=inputs.length,line=[],cells=[],tr=el('tr','',el('td','kit-n',String(r+1)));
    rows[r]??=[];
    cols.forEach((c,i)=>{
      const x=input(rows[r][i]||'',{className:c.cls||'',inputMode:c.text?'text':'decimal',maxLength:c.text?60:80});
      x.setAttribute('aria-label',c.label+', '+(r+1));
      x.oninput=()=>{rows[r][i]=x.value;grow();onChange();};
      x.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();inputs[r+(e.shiftKey?-1:1)]?.[i]?.focus();}};
      x.onpaste=e=>{
        const text=e.clipboardData.getData('text').replace(/\r\n?/g,'\n').replace(/\n$/,'');
        if(!/[\t\n]/.test(text)) return;
        e.preventDefault();
        text.split('\n').slice(0,60).forEach((l,a)=>{
          while(inputs.length<=r+a) addRow();
          l.split('\t').forEach((v,b)=>{if(cols[i+b]){rows[r+a][i+b]=v.trim();inputs[r+a][i+b].value=v.trim();}});
        });
        grow();onChange();
      };
      line.push(x);tr.append(el('td',c.cls||'',x));
    });
    for(const c of output){const td=el('td','kit-out '+(c.cls||''));cells.push(td);tr.append(td);}
    inputs.push(line);outs.push(cells);body.append(tr);
  }
  function grow(){while(inputs.length<60&&rows[inputs.length-1]?.some(v=>v?.trim())) addRow();}
  for(let i=0;i<Math.max(minRows,rows.length);i++) addRow();
  grow();
  return {box,set(r,c,node,kind=''){const td=outs[r]?.[c];if(td){td.replaceChildren(node??'');td.dataset.kind=kind;}},bad(r,c,on){inputs[r]?.[c]?.toggleAttribute('aria-invalid',!!on);}};
}
