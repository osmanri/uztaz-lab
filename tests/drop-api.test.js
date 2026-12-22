import test from 'node:test';
import assert from 'node:assert/strict';

const code='12345678',phone='0b8f4b8e-1111-4222-8333-444455556666',key='k'.repeat(24);
const call=async(POST,body)=>{const r=await POST(new Request('http://x/api/drop',{method:'POST',body:typeof body==='string'?body:JSON.stringify(body)}));return {status:r.status,...await r.json()};};

test('quick transfer mailbox: order, one reading, one owner, limits',async()=>{
  const {POST}=await import('../api/drop.js');
  assert.deepEqual((await call(POST,{box:code,m:{t:'hi',id:1}})).ok,true);
  await call(POST,{box:code,m:{t:'send'}});
  assert.deepEqual((await call(POST,{box:code,key})).items.map(m=>m.t),['hi','send']);
  assert.deepEqual((await call(POST,{box:code,key})).items,[]);
  assert.equal((await call(POST,{box:code,key:'z'.repeat(24)})).status,409,'a stranger who guessed the code cannot read');
  assert.equal((await call(POST,{box:phone,m:{t:'ok'}})).ok,true);
  for(const bad of ['{',{box:'../x',key},{box:code},{box:code,key:'short'},{box:code,m:'text'},null]) assert.equal((await call(POST,bad)).status,400);
  assert.equal((await call(POST,{box:code,m:{d:'x'.repeat(1000001)}})).status,413);
  let full=0;
  for(let i=0;i<9;i++) if((await call(POST,{box:phone,m:{t:'part',d:'x'.repeat(900000)}})).status===429) full++;
  assert.ok(full>=2,'an uncollected box does not grow without end');
  const first=await call(POST,{box:phone,key});
  assert.ok(JSON.stringify(first).length<4000000,'one answer stays below the platform limit');
});

test('quick transfer mailbox uses Redis when it is connected and memory when Redis fails',async()=>{
  const lists=new Map(),keys=new Map(),real=globalThis.fetch;let down=false,used=0;
  process.env.KV_REST_API_URL='http://redis.test';process.env.KV_REST_API_TOKEN='t';
  globalThis.fetch=async(u,o)=>{
    if(down) throw Error('down');
    used++;
    const [c,...a]=JSON.parse(o.body);let result=1;
    if(c==='RPUSH'){lists.set(a[0],[...(lists.get(a[0])||[]),a[1]]);result=lists.get(a[0]).length;}
    if(c==='EVAL'){
      const [,n,own,list,k]=a;assert.equal(n,2);
      if(keys.has(own)&&keys.get(own)!==k) result=null;
      else{keys.set(own,k);result=(lists.get(list)||[]).splice(0,3);}
    }
    return new Response(JSON.stringify({result}));
  };
  try{
    const {mailbox}=await import('../api/_store.js?redis');
    assert.equal(await mailbox.put(code,{m:'a'}),true);
    assert.deepEqual((await mailbox.take(code,key)).items,[{m:'a'}]);
    assert.equal(await mailbox.take(code,'other'),null);
    assert.ok(used>=4);
    down=true;
    assert.equal(await mailbox.put(code,{m:'b'}),true);
    assert.deepEqual((await mailbox.take(code,key)).items,[{m:'b'}]);
  }finally{globalThis.fetch=real;delete process.env.KV_REST_API_URL;delete process.env.KV_REST_API_TOKEN;}
});

test('copies of the server share letters through the common memory, each letter once and only for its owner',async()=>{
  const kept=new Map(),symbol=Symbol.for('@vercel/request-context');
  process.env.VERCEL='1';
  globalThis[symbol]={get:()=>({cache:{get:async k=>structuredClone(kept.get(k)??null),set:async(k,v)=>{kept.set(k,structuredClone(v));},delete:async k=>{kept.delete(k);}}})};
  try{
    const [a,b]=await Promise.all([import('../api/_store.js?copy=a'),import('../api/_store.js?copy=b')]);
    const box='87654321',w='writer-1';
    assert.deepEqual((await b.mailbox.take(box,key,[])).items,[]);
    for(let s=0;s<6;s++) assert.equal(await a.mailbox.put(box,{w,s,m:{t:'n'+s}}),true);
    const first=await b.mailbox.take(box,key,[]);
    assert.deepEqual(first.items.map(x=>x.m.t),['n0','n1','n2','n3']);
    assert.deepEqual((await b.mailbox.take(box,key,[[w,4]])).items.map(x=>x.m.t),['n4','n5']);
    assert.deepEqual((await b.mailbox.take(box,key,[[w,6]])).items,[]);
    assert.equal(await a.mailbox.take(box,'z'.repeat(24),[]),null,'a stranger is refused by a copy that never saw the owner');
    assert.equal([...kept.keys()].filter(k=>/writer/.test(k)).length,0);
    const big='x'.repeat(900000);
    for(let s=6;s<10;s++) await a.mailbox.put(box,{w,s,m:{t:'part',d:big}});
    const part=await b.mailbox.take(box,key,[[w,6]]);
    assert.ok(part.items.length>=2 && JSON.stringify(part).length<4000000,'one answer stays below the platform limit');
    assert.equal(part.items.length+(await b.mailbox.take(box,key,[[w,6]])).items.length,4,'the rest is not lost');
    // Pages saved before letters were numbered: they write bare letters and read without places, through any copy
    const old='11112222',c=await import('../api/_store.js?copy=c');
    for(const [copy,t] of [[a,'1'],[b,'2'],[a,'3'],[a,'4'],[a,'5'],[a,'6'],[a,'7']]) await copy.mailbox.put(old,{m:{t}});
    const got=[];
    for(let i=0;i<8;i++) got.push(...(await [c,a,b][i%3].mailbox.take(old,key,null)).items.map(x=>x.m.t));
    assert.deepEqual([...new Set(got)].sort(),['1','2','3','4','5','6','7'],'an old page misses nothing');
    await a.mailbox.put(old,{m:{t:'near'}},true);
    assert.deepEqual((await b.mailbox.take(old,key,[])).items.filter(x=>x.m.t==='near'),[],'a near letter stays in its copy');
  }finally{delete process.env.VERCEL;delete globalThis[symbol];}
});
