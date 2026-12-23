// What to do when there is no internet. One big step on the screen at a time, with a picture and one main button.
import {T,el,icon,button} from './drop-ui.js?v=1';

const blue='#1d54cf',dark='#14294b',pale='#e4edff',sun='#ffd84d';
const phone=(x,y,inside='')=>`<g transform="translate(${x} ${y})"><rect width="92" height="164" rx="16" fill="${dark}"/><rect x="7" y="12" width="78" height="140" rx="8" fill="#fff"/>${inside}</g>`;
const laptop=(x,y,inside='')=>`<g transform="translate(${x} ${y})"><rect width="190" height="122" rx="12" fill="${dark}"/><rect x="9" y="9" width="172" height="104" rx="5" fill="#fff"/>${inside}<path d="M-16 126h222l-10 14H-6z" fill="#7088ad"/></g>`;
const label=(x,y,text,size=13,fill=dark,anchor='middle')=>`<text x="${x}" y="${y}" font-size="${size}" font-weight="700" text-anchor="${anchor}" fill="${fill}">${text}</text>`;
const hand=(x,y)=>`<g transform="translate(${x} ${y})"><circle r="17" fill="${sun}" opacity=".55"/><path d="M-4 -8a4 4 0 0 1 8 0v9l9 3c3 1 4 3 3 6l-2 9H-3l-9-10c-2-3 1-6 4-4l4 3z" fill="#fff" stroke="${dark}" stroke-width="2.5" stroke-linejoin="round"/></g>`;
const picture=inside=>{const box=el('div','drop-art');box.innerHTML=`<svg viewBox="0 0 400 190" aria-hidden="true">${inside}</svg>`;return box;};
const waves=(x,y)=>`<g transform="translate(${x} ${y})" fill="none" stroke="${blue}" stroke-width="6" stroke-linecap="round"><path d="M-10 -8a14 14 0 0 1 20 0M-20 -19a29 29 0 0 1 40 0"/><circle r="3" fill="${blue}"/></g>`;

const art={
  wire:()=>laptop(28,24)+phone(286,12)+`<path d="M218 92c40 0 24 84 64 84h50v-12" fill="none" stroke="${blue}" stroke-width="7" stroke-linecap="round"/><rect x="206" y="83" width="22" height="18" rx="4" fill="${blue}"/><rect x="321" y="160" width="22" height="18" rx="4" fill="${blue}"/>`,
  allow:()=>`<rect x="90" y="8" width="220" height="174" rx="24" fill="${dark}"/><rect x="100" y="22" width="200" height="148" rx="12" fill="#fff"/>`+label(200,48,'USB',16)+
    `<rect x="112" y="60" width="176" height="38" rx="10" fill="#eef2f8"/>`+label(200,84,T('Зарядка','Зарядтау'),14,'#5c6b85')+
    `<rect x="112" y="108" width="176" height="46" rx="10" fill="${blue}"/>`+label(200,136,T('Передача файлов','Файл тасымалдау'),15,'#fff')+hand(290,160),
  keys:()=>`<g><rect x="62" y="34" width="112" height="112" rx="20" fill="#fff" stroke="${dark}" stroke-width="5"/><g fill="${blue}"><path d="M92 66h24v22H92zM120 66h24v22h-24zM92 92h24v22H92zM120 92h24v22h-24z"/></g></g>`+label(200,104,'+',44)+
    `<rect x="226" y="34" width="112" height="112" rx="20" fill="#fff" stroke="${dark}" stroke-width="5"/>`+label(282,112,'E',62),
  folder:()=>`<rect x="24" y="10" width="352" height="170" rx="14" fill="#fff" stroke="${dark}" stroke-width="5"/><path d="M24 40h352" stroke="${dark}" stroke-width="4"/><rect x="38" y="54" width="118" height="34" rx="8" fill="#eef2f8"/>`+label(97,76,T('Компьютер','Компьютер'),13,'#5c6b85')+
    `<rect x="38" y="96" width="118" height="40" rx="8" fill="${blue}"/>`+label(97,121,T('Мой телефон','Телефоным'),13,'#fff')+hand(148,142)+
    [['DCIM',190],['Camera',282]].map(([t,x])=>`<path d="M${x} 74h26l8 9h38v46h-72z" fill="${sun}" stroke="${dark}" stroke-width="3" stroke-linejoin="round"/>`+label(x+36,150,t,14)).join('')+label(272,112,'›',30),
  drag:()=>`<rect x="24" y="14" width="160" height="150" rx="14" fill="#fff" stroke="${dark}" stroke-width="5"/>`+[[42,36],[108,36],[42,96]].map(([x,y])=>`<rect x="${x}" y="${y}" width="56" height="48" rx="6" fill="${pale}"/><path d="M${x+6} ${y+42}l14-18 10 11 8-8 12 15z" fill="${blue}"/>`).join('')+
    `<path d="M150 124c40 40 90 34 118 0" fill="none" stroke="${blue}" stroke-width="6" stroke-dasharray="4 12" stroke-linecap="round"/><path d="M262 140l10-20 12 18z" fill="${blue}"/>`+`<g transform="translate(238 30) scale(.76)">`+laptop(0,0,`<rect x="24" y="34" width="56" height="48" rx="6" fill="${pale}"/><path d="M30 76l14-18 10 11 8-8 12 15z" fill="${blue}"/>`)+'</g>'+hand(140,120),
  share:()=>phone(154,12,`<rect x="14" y="58" width="64" height="30" rx="15" fill="#1f9d61"/><circle cx="63" cy="73" r="11" fill="#fff"/>`+label(46,112,T('Точка','Кіру'),12)+label(46,128,T('доступа','нүктесі'),12))+waves(104,100)+waves(296,100),
  net:()=>laptop(105,14,`<rect x="86" y="22" width="86" height="70" rx="8" fill="#eef2f8"/><rect x="92" y="30" width="74" height="24" rx="6" fill="${blue}"/>`+label(129,47,T('Мой телефон','Телефоным'),10,'#fff')+`<rect x="9" y="98" width="172" height="15" fill="#c9d6ec"/>`+`<g transform="translate(150 110) scale(.36)">${waves(0,0)}</g>`)+hand(262,130)
};

const steps={
  wire:()=>[
    ['wire',T('Соедините телефон и компьютер проводом от зарядки.','Телефон мен компьютерді зарядтау сымымен қосыңыз.')],
    ['allow',T('На телефоне проведите пальцем сверху вниз. Нажмите на строку про USB и выберите «Передача файлов».','Телефонда саусақпен жоғарыдан төмен сырғытыңыз. USB туралы жолды басып, «Файл тасымалдау» дегенді таңдаңыз.'),T('На iPhone просто нажмите «Доверять».','iPhone-да «Сену» түймесін басыңыз.')],
    ['keys',T('На компьютере нажмите вместе две клавиши: со значком Windows и E (русская У).','Компьютерде екі пернені бірге басыңыз: Windows белгісі бар перне және E (орысша У).'),T('Откроется окно с папками.','Қалталар терезесі ашылады.')],
    ['folder',T('Слева нажмите на название телефона. Потом дважды нажимайте на папки: «Внутренняя память», «DCIM», «Camera».','Сол жақтан телефон атауын басыңыз. Содан кейін қалталарды екі рет басыңыз: «Ішкі жад», «DCIM», «Camera».'),T('Фото лежат в «Camera», скачанные файлы в папке «Download».','Фотолар «Camera», жүктелген файлдар «Download» қалтасында.')],
    ['drag',T('Нажмите на фото мышкой и, не отпуская, перетащите его на рабочий стол. Готово!','Фотоны тінтуірмен басып, жібермей жұмыс үстеліне сүйреңіз. Дайын!')]
  ],
  share:()=>[
    ['share',T('На телефоне откройте настройки и включите «Точку доступа». На iPhone она называется «Режим модема».','Телефонда баптауларды ашып, «Кіру нүктесін» қосыңыз. iPhone-да ол «Модем режимі» деп аталады.')],
    ['net',T('На компьютере справа внизу нажмите на значок Wi-Fi и выберите свой телефон.','Компьютерде оң жақ төменде Wi-Fi белгісін басып, өз телефоныңызды таңдаңыз.'),T('Пароль написан на телефоне, там же, где вы включили точку доступа.','Құпиясөз телефонда, кіру нүктесін қосқан жерде жазылған.')]
  ]
};
// A chain of steps. `end` is the last button: [text, action]
export function wizard(name,{back,end}){
  const box=el('section','drop-card drop-wizard'),list=steps[name]();
  box.dataset.way=name;
  let at=0;
  function draw(){
    const [pic,text,note]=list[at],last=at===list.length-1;
    const count=el('p','drop-count',T('Шаг ','Қадам ')+(at+1)+T(' из ',' / ')+list.length),lead=el('h2','drop-step',text);
    lead.tabIndex=-1;
    const row=el('div','drop-row');
    row.append(button(T('Назад','Артқа'),'arrow-left',()=>{if(at){at--;draw();}else back();},'drop-btn drop-big'));
    if(!last) row.append(button(T('Сделано, дальше','Дайын, әрі қарай'),'arrow-right',()=>{at++;draw();},'drop-btn drop-big drop-main'));
    else row.append(button(end[0],'check',end[1],'drop-btn drop-big drop-main'));
    box.replaceChildren(count,picture(art[pic]()),lead,...(note?[el('p','drop-note',note)]:[]),row);
    if(box.isConnected) lead.focus({preventScroll:true});
  }
  draw();
  return box;
}
// The first question: which way. Each way is one large button with a picture sign.
export function ways(list,title){
  const box=el('section','drop-card drop-ways');
  box.append(el('h2','',title||T('Нет интернета? Выберите, как удобнее','Интернет жоқ па? Қолайлы жолын таңдаңыз')));
  for(const [sign,name,text,run] of list){
    const b=el('button','drop-way'),words=el('span');
    b.type='button';b.onclick=run;
    words.append(el('b','',name),el('small','',text));
    b.append(icon(sign),words);box.append(b);
  }
  return box;
}
export const names={
  wire:()=>['plug',T('Проводом','Сыммен'),T('Подойдёт провод от зарядки','Зарядтау сымы жарайды')],
  camera:()=>['camera',T('Без провода','Сымсыз'),T('Телефон и компьютер посмотрят друг на друга','Телефон мен компьютер бір-біріне қарайды')],
  share:()=>['wifi',T('Взять интернет у телефона','Интернетті телефоннан алу'),T('Если на телефоне есть мобильный интернет','Телефонда мобильді интернет болса')]
};
