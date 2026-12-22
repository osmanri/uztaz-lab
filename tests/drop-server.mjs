// Static files plus the real /api/drop handler, for browser tests. COPIES>1 imitates a host that answers each
// request from a random server process, each with its own memory. Usage: node tests/drop-server.mjs [port]
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,join,normalize} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {mkdtemp,cp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
const root=fileURLToPath(new URL('..',import.meta.url));
const copies=[];
for(let i=0;i<Number(process.env.COPIES||1);i++){
  const dir=await mkdtemp(join(tmpdir(),'drop-api-'));
  await writeFile(join(dir,'package.json'),'{"type":"module"}');
  for(const f of ['drop.js','_store.js']) await cp(join(root,'api',f),join(dir,f));
  copies.push(await import(pathToFileURL(join(dir,'drop.js'))));
}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
let calls=0;
createServer(async(req,res)=>{
  const url=new URL(req.url,'http://x');
  try{
    if(url.pathname==='/__calls'){res.end(String(calls));return;}
    if(url.pathname==='/api/drop' && !process.env.NO_API){
      calls++;
      const parts=[];for await(const p of req) parts.push(p);
      const r=await copies[Math.floor(Math.random()*copies.length)].POST(new Request('http://x/api/drop',{method:'POST',headers:req.headers,body:Buffer.concat(parts)}));
      res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));return;
    }
    let path=normalize(decodeURIComponent(url.pathname)).replace(/\\/g,'/');
    if(path.includes('..') || path.startsWith('/api/')) throw 0;
    if(path.endsWith('/')) path+='index.html';else if(!extname(path)) path+='/index.html';
    const body=await readFile(join(root,path));
    res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream'});res.end(body);
  }catch{res.writeHead(404);res.end('not found');}
}).listen(Number(process.argv[2]||0),'127.0.0.1',function(){console.log(this.address().port);});
