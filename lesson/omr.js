// The four printed squares define the corners of a 360 × 460 reference frame.
export const letters = 'ABCD';
// An asymmetric printed format/orientation marker, not an authenticity or pupil identifier.
const marker=['10110','11001'];
const markX=180,markY=36,pitch=8;

export function form() {
  return `<svg viewBox="0 0 400 500" width="400" xmlns="http://www.w3.org/2000/svg" style="display:block;max-width:100%;margin:auto" font-family="Arial" text-anchor="middle" font-size="16">
    <rect width="400" height="500" fill="white"/>
    ${[10, 370].flatMap((x) => [10, 470].map((y) => `<rect x="${x}" y="${y}" width="20" height="20"/>`)).join('')}
    ${marker.flatMap((row,i)=>[...row].map((bit,j)=>bit==='1'?`<rect x="${markX+j*pitch}" y="${markY+i*pitch}" width="5" height="5"/>`:'')).join('')}
    <text x="200" y="28" font-weight="bold">ҰСТАЗ ЛАБ · ↑</text>
    ${[...letters].map((a, i) => `<text x="${110 + i * 75}" y="65">${a}</text>`).join('')}
    ${Array.from(
      { length: 10 },
      (_, i) => `<g transform="translate(0 ${90 + i * 39})"><text x="47" y="6">${i + 1}</text>
      ${[0, 1, 2, 3].map((j) => `<circle cx="${110 + j * 75}" cy="0" r="12" fill="none" stroke="#333" stroke-width="1.3"/>`).join('')}</g>`,
    ).join('')}
    </svg>`;
}
export function gray({ width: w, height: h, data }) {
  const g = new Uint8Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = (data[4 * i] + 2 * data[4 * i + 1] + data[4 * i + 2]) / 4;
  return { w, h, g };
}
// Locate solid, roughly square connected components, one in each quadrant.
export function locate({ w, h, g }) {
  const seen = new Uint8Array(g.length),
    q = new Int32Array(g.length);
  const candidates = [[], [], [], []];
  const limit = Math.min(w, h);
  for (let i = 0; i < g.length; i++) {
    if (seen[i] || g[i] > 105) continue;
    let l = w,
      r = 0,
      t = h,
      b = 0,
      n = 1;
    seen[i] = 1;
    q[0] = i;
    for (let j = 0; j < n; j++) {
      const p = q[j],
        x = p % w,
        y = Math.floor(p / w);
      l = Math.min(l, x);
      r = Math.max(r, x);
      t = Math.min(t, y);
      b = Math.max(b, y);
      for (const a of [p - 1, p + 1, p - w, p + w]) {
        if (g[a] <= 105 && !seen[a]) {
          seen[a] = 1;
          q[n++] = a;
        }
      }
    }
    const dx = r - l + 1,
      dy = b - t + 1;
    if (dx < limit * 0.012 || dx > limit * 0.1 || dx / dy < 0.65 || dx / dy > 1.45 || n / (dx * dy) < 0.65)
      continue;
    const x = (r + l) / 2,
      y = (b + t) / 2;
    if (Math.abs(x - w / 2) < w * 0.17 || Math.abs(y - h / 2) < h * 0.17) continue;
    candidates[(x > w / 2 ? 1 : 0) + (y > h / 2 ? 2 : 0)].push({
      x,
      y,
      n,
      // Filled answers can be larger than a square. Prefer the outermost marks.
      distance: Math.hypot(Math.min(x, w - x) / w, Math.min(y, h - y) / h),
    });
  }
  const pts = candidates.map((a) => a.sort((a, b) => a.distance - b.distance)[0]);
  if (pts.some((p) => !p)) return [];
  const areas = pts.map((p) => p.n);
  if (Math.max(...areas) > 3 * Math.min(...areas)) return [];
  return pts;
}
// Project the unit square onto the (possibly skewed) paper.
export function projector([a, b, c, d]) {
  const dx = b.x - d.x,
    ex = c.x - d.x,
    dy = b.y - d.y,
    ey = c.y - d.y;
  const sx = a.x - b.x - c.x + d.x,
    sy = a.y - b.y - c.y + d.y;
  const det = dx * ey - ex * dy;
  if (Math.abs(det) < 100 || a.x >= b.x || c.x >= d.x || a.y >= c.y || b.y >= d.y) throw Error('corners');
  const u = (sx * ey - ex * sy) / det,
    v = (dx * sy - sx * dy) / det;
  return (x, y) => {
    x = (x - 20) / 360;
    y = (y - 20) / 460;
    const map = (k) => (a[k] * (1 - x - y) + b[k] * (1 + u) * x + c[k] * (1 + v) * y) / (1 + u * x + v * y);
    return { x: map('x'), y: map('y') };
  };
}
// Four corners alone do not identify this form. Check the printed rings in all
// four columns and all four solid anchors. This rejects dubious geometry rather
// than assigning confidence to arbitrary documents with four squares.
export function inspectForm({w,h,g},pts) {
  const project=projector(pts);
  function light(x,y){
    const p=project(x,y),cx=Math.round(p.x),cy=Math.round(p.y);
    return cx>=0&&cy>=0&&cx<w&&cy<h?g[cy*w+cx]:NaN;
  }
  for(const x of [20,380])for(const y of [20,480]){
    const paper=light(x+(x===20?16:-16),y+(y===20?16:-16));
    let dark=0;
    for(const a of [-5,0,5])for(const b of [-5,0,5])if(light(x+a,y+b)<paper*.68)dark++;
    if(!(paper>70)||dark<8)return false;
  }
  const cols=[0,0,0,0],rows=[];
  for(let i=0;i<10;i++){
    let rings=0;
    for(let j=0;j<4;j++){
      const x=110+j*75,y=90+i*39;let hits=0;
      for(let k=0;k<16;k++){
        const a=k*Math.PI/8,cs=Math.cos(a),sn=Math.sin(a),paper=light(x+17*cs,y+17*sn);
        if(paper>70&&[10.5,11.5,12.5,13.5].some(r=>light(x+r*cs,y+r*sn)<paper*.8))hits++;
      }
      if(hits>=10){cols[j]++;rings++;}
    }
    rows.push(rings===4);
  }
  if(cols.some(count=>count<7))return false;
  // Reference the white paper next to the marker; sample the interiors, not their edges.
  const paper=light(markX-5,markY+5);
  const signed=paper>70&&marker.every((row,i)=>[...row].every((bit,j)=>{
    const x=markX+j*pitch+2,y=markY+i*pitch+2;
    const sample=[light(x-1,y),light(x,y),light(x+1,y)].sort((a,b)=>a-b)[1];
    return bit==='1'?sample<paper*.55:sample>paper*.8;
  }));
  return {signed,rows};
}
// Deskew one row of the local photograph. No new picture is encoded or saved.
export function lineFragment({w,h,g},pts,row){
  const project=projector(pts),width=365,height=35,data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const p=project(x+25,y+90+39*row-17),cx=Math.round(p.x),cy=Math.round(p.y);
    const v=cx>=0&&cy>=0&&cx<w&&cy<h?g[cy*w+cx]:255,i=4*(y*width+x);
    data[i]=data[i+1]=data[i+2]=v;data[i+3]=255;
  }
  return {width,height,data};
}
export function detect({ w, g }, pts, count) {
  const project = projector(pts);
  function light(x, y) {
    const p = project(x, y);
    return g[Math.round(p.y) * w + Math.round(p.x)];
  }
  return Array.from({ length: count }, (_, i) => {
    const y = 90 + i * 39;
    const options = Array.from({ length: 4 }, (_, j) => {
      const x = 110 + 75 * j;
      let dark = 0;
      const paper = (light(x - 20, y) + light(x + 20, y)) / 2;
      if (!(paper > 95)) return 0.3;
      for (let a = -5; a <= 5; a++)
        for (let b = -5; b <= 5; b++) {
          if (light(x + a, y + b) < paper * 0.65) dark++;
        }
      return dark / 121;
    });
    const selected = options.findIndex((v) => v > 0.6);
    return selected >= 0 && options.filter((v) => v > 0.14).length === 1 ? letters[selected] : '?';
  });
}
export function grade(key, answers) {
  if (
    !/^[A-D]{1,10}$/.test(key) ||
    key.length !== answers.length ||
    answers.some((a) => !/^([A-D]|-)$/.test(a))
  )
    return null;
  return answers.map((a, i) => Number(a === key[i]));
}
