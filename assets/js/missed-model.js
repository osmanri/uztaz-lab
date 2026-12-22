// Everything a pupil has missed and has not been given yet
export const owed=(lessons,name)=>lessons.filter(l=>l.away.includes(name)&&!(l.given||[]).includes(name)).sort((a,b)=>a.day<b.day?-1:1);
export function people(lessons){return [...new Set(lessons.flatMap(l=>l.away.filter(n=>!(l.given||[]).includes(n))))].sort((a,b)=>a.localeCompare(b,'kk'));}
export function letter(name,list,kk,date=d=>d){
  const T=(a,b)=>kk?b:a;
  return [T('Здравствуйте! '+name+' пропустил(а) уроки. Вот что нужно догнать:','Сәлеметсіз бе! '+name+' сабақ жіберіп алды. Мынаны толықтыру керек:'),
    ...list.map(l=>'\n'+date(l.day)+(l.subject?', '+l.subject:'')+'\n'+T('Тема: ','Тақырып: ')+l.topic+(l.work?'\n'+T('В классе: ','Сыныпта: ')+l.work:'')+(l.home?'\n'+T('На дом: ','Үйге: ')+l.home:'')),
    '\n'+T('Если что-то непонятно, напишите мне.','Түсініксіз болса, маған жазыңыз.')].join('\n');
}
