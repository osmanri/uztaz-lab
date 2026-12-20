import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const root=process.env.Q07_ROOT || fileURLToPath(new URL('..',import.meta.url));
const read=name=>readFileSync(join(root,name),'utf8');
const sorted=names=>[...names].sort();
const attr=(tag,name)=>tag.match(new RegExp('(?:^|\\s)'+name+'="([^"]*)"'))?.[1];
function unique(label,names) {
  const duplicates=names.filter((name,i)=>names.indexOf(name)!==i);
  assert.deepEqual([...new Set(duplicates)],[], label+' repeats tools');
}

test('Q07: all 47 routes have one catalog card, guide, cached URL and audit row',()=>{
  const apps=sorted(readdirSync(join(root,'app'),{withFileTypes:true})
    .filter(e=>e.isFile() && e.name.endsWith('.html')).map(e=>e.name.slice(0,-5)));
  assert.equal(apps.length,47,'intentional tool additions require updating the release inventory');
  const html=read('for-teachers/app/index.html');
  const grid=html.indexOf('id="catalogGrid"'),end=html.indexOf('id="catalogEmptyState"',grid);
  assert.ok(grid>=0 && end>grid,'catalog grid and end boundary present');
  const cardHtml=html.slice(grid,end);
  const tags=[...cardHtml.matchAll(/<div\b[^>]*>/g)]
    .filter(m=>attr(m[0],'class')?.split(/\s+/).includes('catalog-card'));
  const ids=tags.map(m=>attr(m[0],'data-id'));
  assert.ok(ids.every(id=>typeof id==='string' && /^[a-z0-9-]+$/.test(id)));
  unique('catalog cards',ids);
  tags.forEach((m,i)=>{
    const entry=cardHtml.slice(m.index,tags[i+1]?.index??cardHtml.length);
    const links=[...entry.matchAll(/<a\b[^>]*\bhref="(\/app\/[^"?]+\.html)"/g)].map(a=>a[1]);
    assert.deepEqual(links,[`/app/${ids[i]}.html`],ids[i]+' launch target');
  });
  const jsonMap=name=>{
    const content=html.match(new RegExp('const '+name+' = (.*);'))?.[1];
    assert.ok(content,name+' catalog data');
    const parsed=JSON.parse(content);
    // JSON.parse silently keeps only the last of two identical keys. Check the
    // literal top-level IDs too; skip quoted strings as complete escaped tokens.
    const keys=[];let depth=0;
    for (const token of content.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]]/g)) {
      const t=token[0];
      if(t==='{'||t==='[')depth++;
      else if(t==='}'||t===']')depth--;
      else if(depth===1 && /^\s*:/.test(content.slice(token.index+t.length)))keys.push(JSON.parse(t));
    }
    unique(name+' literal keys',keys);
    assert.deepEqual(sorted(keys),sorted(Object.keys(parsed)));
    return parsed;
  };
  const appInfo=jsonMap('appsCatalogMap'),guides=jsonMap('appsGuideMap');
  for(const [id,info] of Object.entries(appInfo)) {
    assert.equal(info.id,id);
    assert.equal(info.url,`/app/${id}.html`);
  }
  for(const [id,guide] of Object.entries(guides)) assert.ok(guide.capabilities?.length,id+' guide capabilities');
  const sw=read('sw.js'),cache=JSON.parse(sw.match(/^const TOOLS = (.*);$/m)?.[1]);
  unique('service worker',cache);
  assert.deepEqual(sorted(cache),apps.map(id=>`/app/${id}.html`),'SW built inventory');
  const audit=read('docs/ui-audit.md').match(/^## Инструменты \(47,[^\n]+\n([\s\S]*?)(?=^## )/m)?.[1];
  assert.ok(audit,'historical 47-tool inventory table');
  const rows=[...audit.matchAll(/^\|\s*([a-z][a-z0-9-]*)\s*\|/gm)].map(m=>m[1]);
  unique('audit rows',rows);
  assert.deepEqual(sorted(ids),apps,'catalog cards');
  assert.deepEqual(sorted(Object.keys(appInfo)),apps,'catalog app metadata');
  assert.deepEqual(sorted(Object.keys(guides)),apps,'catalog help');
  assert.deepEqual(sorted(rows),apps,'historical audit names (not release outcome)');
});
