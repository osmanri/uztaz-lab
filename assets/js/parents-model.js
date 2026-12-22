// The text for one family. It names what works, one thing to repeat and one simple step at home; it never compares children.
const pct=x=>Math.round(x+1e-9);
const T={
  ru:{hi:'Здравствуйте!',of:' из ',good:'Уже получается: ',repeat:'Стоит повторить: ',all:'Все задания выполнены уверенно.',begin:'Тема пока даётся трудно, я помогу на уроках.',
    home:g=>`Как помочь дома: пусть 5–10 минут объяснит вам эту тему вслух: ${g}.`,homeAll:'Как помочь дома: похвалите за работу и попросите научить вас тому, что получилось лучше всего.',homeAny:'Как помочь дома: 10 минут в день разбирайте вместе одно задание из тетради.',
    teacher:'Учитель: ',mark:'оценка за четверть',half:'оценка за полугодие',score:'результат',ahead:{final:'Впереди СОЧ',works:'Впереди работа'},max:'максимум',for:'для',need:'нужно',points:'балл.'},
  kk:{hi:'Сәлеметсіз бе!',of:' / ',good:'Қазір жақсы шығады: ',repeat:'Қайталау керек: ',all:'Барлық тапсырма сенімді орындалды.',begin:'Тақырып әзірге қиын, сабақта көмектесемін.',
    home:g=>`Үйде қалай көмектесуге болады: 5–10 минут осы тақырыпты сізге ауызша түсіндіріп берсін: ${g}.`,homeAll:'Үйде қалай көмектесуге болады: еңбегі үшін мақтап, ең жақсы шыққан тапсырманы сізге үйретуін сұраңыз.',homeAny:'Үйде қалай көмектесуге болады: күніне 10 минут дәптердегі бір тапсырманы бірге талдаңыз.',
    teacher:'Мұғалім: ',mark:'тоқсандық баға',half:'жартыжылдық баға',score:'нәтиже',ahead:{final:'Алда ТЖБ',works:'Алда жұмыс бар'},max:'ең жоғарысы',for:'үшін',need:'керек',points:'балл'}
};
export const doneFrom=65;
export function message(p,{lang='ru',subject='',work='',teacher='',tasks=[],quarter=null}){
  if(lang==='both'){
    const a=message(p,{lang:'kk',subject,work,teacher,tasks,quarter}),b=message(p,{lang:'ru',subject,work,teacher,tasks,quarter});
    return a.text?{text:a.text+'\n\n'+b.text}:a;
  }
  const t=T[lang],head=[subject.trim(),work.trim()].filter(Boolean).join(', '),lines=[t.hi+(head?' '+head+'.':'')];
  if(quarter){
    if(p.mark) lines.push(`${p.name}: ${quarter.kind==='half'?t.half:t.mark} «${p.mark}» (${p.percent}%).`);
    else{
      const need=[5,4,3].filter(m=>p.need?.[m]).slice(0,2).map(m=>lang==='kk'?`«${m}» ${t.for} ${p.need[m]} ${t.points}`:`${t.for} «${m}» ${t.need} ${p.need[m]} ${t.points}`);
      lines.push(`${p.name}. ${t.ahead[p.open]||t.ahead.works}`+(need.length?`: ${need.join(', ')} (${t.max} ${p.top}).`:'.'));
    }
    lines.push(p.mark===5?t.homeAll:t.homeAny);
  }else{
    const v=p.values.map((x,i)=>/^\d{1,3}([.,]\d{1,2})?$/.test(x)&&+x.replace(',','.')<=tasks[i].max?+x.replace(',','.'):NaN);
    if(!v.length||v.some(Number.isNaN)) return {error:true};
    const got=v.reduce((a,b)=>a+b,0),max=tasks.reduce((a,b)=>a+ +b.max,0),part=v.map((x,i)=>x*100/tasks[i].max);
    lines.push(`${p.name}: ${t.score} ${String(Math.round(got*100)/100).replace('.',',')}${t.of}${max} (${pct(got*100/max)}%).`);
    // «складывать дроби / бөлшектерді қосу»: each language takes its own half
    const goal=i=>{const g=tasks[i].goal.split(/\s+\/\s+/);return (g.length===2?g[lang==='kk'?1:0]:tasks[i].goal).trim().replace(/[.;,]+$/,'');},good=v.map((_,i)=>i).filter(i=>part[i]>=doneFrom&&goal(i)),weak=v.map((_,i)=>i).filter(i=>part[i]<doneFrom).sort((a,b)=>part[a]-part[b]),named=weak.filter(goal);
    if(!weak.length) lines.push(t.all);
    else if(good.length) lines.push(t.good+good.map(goal).join('; ')+'.');
    else if(got*100/max<40) lines.push(t.begin);
    if(named.length) lines.push(t.repeat+named.slice(0,2).map(goal).join('; ')+'.');
    lines.push(!weak.length?t.homeAll:named.length?t.home(goal(named[0])):t.homeAny);
  }
  if(teacher.trim()) lines.push(t.teacher+teacher.trim());
  return {text:lines.join('\n')};
}
