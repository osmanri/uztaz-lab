import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {encode,decode} from '../assets/js/local-link.js';
import {pack,unpack} from '../assets/js/offline-folder.js';
const sdp=['v=0','m=application 9 UDP/DTLS/SCTP webrtc-datachannel','a=fingerprint:sha-256 AA','a=candidate:0 1 udp 1 example.local 6000 typ host',''].join('\r\n');
test('Two QR codes preserve data-channel offers and answers, reject media or wrong direction',()=>{
  for(const type of ['offer','answer']){
    const code=encode({sdp,type});
    assert.deepEqual(decode(code,type),{sdp,type});
    assert.throws(()=>decode(code,type==='offer'?'answer':'offer'));
    assert.throws(()=>decode(encode({sdp:sdp+'m=audio 1\r\n',type}),type));
  }
});
test('Only the offline login and password used to create the package unlock it',async()=>{
  const blob=new Blob(['ABC']);
  const key=JSON.stringify(['test','example-password']);
  const packet=await pack([{name:'Сынып.txt',date:123,size:3}],key,()=>blob);
  await assert.rejects(unpack(packet,JSON.stringify(['other','example-password'])));
  await assert.rejects(unpack(packet,JSON.stringify(['test','wrong-password'])));
  assert.equal(await (await unpack(packet,key))[0].blob.text(),'ABC');
});
test('QR generation, camera decoder and transport are local offline assets',()=>{
  const files=JSON.parse(/const FILES = (.*);/.exec(readFileSync('sw.js','utf8'))[1]);
  for(const [name,v] of Object.entries({nearby:6,'local-link':2,'transfer-vendor':1}))assert.ok(files.includes('/assets/js/'+name+'.js?v='+v));
});

test('the file viewer, guide and board require only one cached lesson-files module',()=>{
  const files=JSON.parse(/const FILES = (.*);/.exec(readFileSync('sw.js','utf8'))[1]);
  for(const name of ['lesson-files','lesson-board','lesson-guide','nearby','teacher-files']){
    const keys=files.filter(x=>x.split('?')[0]==='/assets/js/'+name+'.js');
    assert.equal(keys.length,1,name+' must have exactly one cache key');
  }
});
