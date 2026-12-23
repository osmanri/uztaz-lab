import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';
// Every script the phone needs after scanning the QR must be readable by phones of 2020: newer syntax would leave a blank page.
test('the transfer page has no syntax newer than ES2020',()=>{
  for(const f of ['private-storage','send','drop','drop-room','drop-line','drop-ui','drop-offline','local-link','offline-folder','files-store','files-config','device','animata-plus','transfer-vendor','files-vendor']){
    const s=readFileSync(new URL(`../assets/js/${f}.js`,import.meta.url),'utf8');
    const say=target=>transformSync(s,{target,loader:'js'}).code;
    assert.equal(say('es2020'),say('esnext'),f);
    assert.doesNotMatch(s,/\(\?<[=!]/,f+': iOS before 16.4 cannot read lookbehind');
  }
});
