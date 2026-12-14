import {deflateSync,inflateSync} from './transfer-vendor.js?v=1';

const limit=101*1024*1024;
const chunk=16384;

// One QR per direction. Signalling contains only a data channel, no media tracks.
export function encode(description){
  const bytes=new TextEncoder().encode(description.sdp);
  const token=btoa(String.fromCharCode(...deflateSync(bytes)));
  return (description.type==='offer'?'UL1O':'UL1A')+token;
}
export function decode(token,type){
  token=token.trim();
  if(token.length>2800 || !token.startsWith(type==='offer'?'UL1O':'UL1A')) throw Error('code');
  const bytes=Uint8Array.from(atob(token.slice(4)),c=>c.charCodeAt(0));
  const sdp=new TextDecoder().decode(inflateSync(bytes,{out:new Uint8Array(16384)}));
  const channels=sdp.match(/^m=.*/gm);
  if(channels?.length!==1 || !channels[0].startsWith('m=application ') ||
    !/^a=fingerprint:sha-256 /mi.test(sdp) || !/^a=candidate:/m.test(sdp)) throw Error('code');
  return {type,sdp};
}

async function gather(pc){
  await pc.setLocalDescription();
  if(pc.iceGatheringState!=='complete') await new Promise(resolve=>{
    const finish=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',check);resolve();};
    const check=()=>{if(pc.iceGatheringState==='complete') finish();};
    const timer=setTimeout(finish,6000);
    pc.addEventListener('icegatheringstatechange',check);
    check();
  });
  if(!pc.localDescription?.sdp.includes('a=candidate:')) throw Error('network');
  return encode(pc.localDescription);
}

// Only encrypted lesson packages cross the connection. The password stays on each device.
export function link({blob,remote,onCode,onProgress,onDone,onError}){
  const pc=new RTCPeerConnection({iceServers:[]});
  let stopped=false, channel, timer;
  function stop(){
    stopped=true;
    clearTimeout(timer);
    channel?.close();
    pc.close();
  }
  function fail(){
    if(stopped) return;
    stop();
    onError();
  }
  function deadline(ms=120000){
    clearTimeout(timer);
    timer=setTimeout(fail,ms);
  }
  deadline();
  pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed') fail();};
  const parts=[];
  let received=0, total=0, completed=false;
  function configure(ch){
    if(stopped || channel || ch.label!==(remote?'ustaz-board':'ustaz-1')) return ch.close();
    channel=ch;
    ch.binaryType='arraybuffer';
    ch.onerror=fail;
    ch.onclose=()=>{if(!completed) fail();else stop();};
    if(remote){
      ch.onopen=()=>{deadline(3600000);remote.connected();};
      ch.onmessage=e=>{
        if(!blob && !stopped && ['next','prev','timer','pick'].includes(e.data))remote.command(e.data);
      };
      return;
    }
    ch.onmessage=e=>{
      if(stopped || completed) return;
      deadline(30000);
      if(blob){
        if(e.data!=='ok') return fail();
        completed=true;
        stop();
        onDone();
        return;
      }
      if(!total){
        if(typeof e.data!=='string'||!/^\d{1,9}$/.test(e.data)) return fail();
        total=Number(e.data);
        if(total<50 || total>limit) fail();
        return;
      }
      if(!(e.data instanceof ArrayBuffer) || !e.data.byteLength || e.data.byteLength>chunk) return fail();
      received+=e.data.byteLength;
      if(received>total || parts.length>Math.ceil(limit/chunk)) return fail();
      parts.push(e.data);
      onProgress(received,total);
      if(received===total){
        completed=true;
        ch.send('ok');
        onDone(new Blob(parts));
        parts.length=0;
        clearTimeout(timer);
        timer=setTimeout(stop,3000);
      }
    };
    if(blob) ch.onopen=async()=>{
      try{
        ch.bufferedAmountLowThreshold=128*1024;
        ch.send(String(blob.size));
        for(let i=0;i<blob.size;i+=chunk){
          if(stopped) return;
          if(ch.bufferedAmount>512*1024) await new Promise(resolve=>{
            const resume=()=>{
              ch.removeEventListener('close',resume);
              ch.onbufferedamountlow=null;
              resolve();
            };
            ch.addEventListener('close',resume,{once:true});
            ch.onbufferedamountlow=resume;
            if(ch.bufferedAmount<=ch.bufferedAmountLowThreshold || stopped) resume();
          });
          if(stopped) return;
          deadline(30000);
          const data=await blob.slice(i,i+chunk).arrayBuffer();
          ch.send(data);
          onProgress(i+data.byteLength,blob.size);
        }
      } catch {fail();}
    };
  }
  if(blob) pc.ondatachannel=e=>configure(e.channel);
  else configure(pc.createDataChannel(remote?'ustaz-board':'ustaz-1'));
  return {
    stop,
    send(command){
      if(remote && blob && channel?.readyState==='open')channel.send(command);
    },
    async start(token){
      if(blob) await pc.setRemoteDescription(decode(token,'offer'));
      const code=await gather(pc);
      if(!stopped) onCode(code);
    },
    async accept(token){
      await pc.setRemoteDescription(decode(token,'answer'));
      deadline(30000);
    }
  };
}
