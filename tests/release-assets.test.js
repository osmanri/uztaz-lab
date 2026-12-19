import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {join, relative} from 'node:path';
const root=fileURLToPath(new URL('..',import.meta.url)),sw=readFileSync(join(root,'sw.js'),'utf8');
const value=n=>JSON.parse(new RegExp('^const '+n+' = (.+);$','m').exec(sw)[1]);
const hashes=value('RELEASE_HASHES'),pages=[...value('PAGES'),...value('TOOLS')],files=value('FILES');
const path=u=>new URL(u,'https://fixture.invalid').pathname;
test('release pinning covers published pages, executable files and static module imports',()=>{
  const aliases=new Map(),skip=new Set(['node_modules','.git','api','tests','scripts','docs']);
  for(const u of [...pages,...files]) {
    const p=path(u), disk=join(root,p.endsWith('/')?p+'index.html':p);
    const raw=readFileSync(disk),h=createHash('sha256');
    if(pages.includes(u)||/\.(?:html?|css|m?js|json|webmanifest|svg)$/i.test(p))h.update(raw.toString('latin1').replace(/\r/g,''),'latin1');else h.update(raw);
    const digest=h.digest('hex');
    assert.equal(hashes[u],digest,u);
    if(aliases.has(p))assert.equal(aliases.get(p),digest,'different bytes for two aliases of '+p);
    aliases.set(p,digest);
  }
  // Unlisted routes cannot silently introduce a JS file that never participates
  // in release checks. API functions, build scripts/tests and the SW are not page modules.
  function walk(dir){
    for(const d of readdirSync(dir,{withFileTypes:true})){
      if(d.name.startsWith('.')||skip.has(d.name))continue;
      const f=join(dir,d.name);
      if(d.isDirectory()){walk(f);continue;}
      if(!d.isFile()||!(/\.m?js$/.test(d.name))||d.name==='sw.js')continue;
      const u='/'+relative(root,f).replaceAll('\\','/');assert.ok(aliases.has(u),u);
      const src=readFileSync(f,'utf8'),base=new URL(u,'https://fixture.invalid');
      for(const m of src.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\bworkerSrc\s*=\s*)['"]((?:\.{1,2}\/|\/)[^'"\s]+\.m?js(?:\?[^'"\s]*)?)['"]/g)){
        const resolved=new URL(m[1],base);assert.ok(aliases.has(resolved.pathname),u+' imports '+resolved.pathname);
      }
    }
  }
  walk(root);
});
