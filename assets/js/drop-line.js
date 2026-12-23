// A direct line between the phone and the computer. Files travel over the local network at its full speed.
// The two devices introduce themselves through the server, or without any internet by showing each other a QR code.
const servers=[{urls:['stun:stun.cloudflare.com:3478','stun:stun.l.google.com:19302']}];
const HIGH=1024*1024,LOW=256*1024;
export const canLine=()=>typeof RTCPeerConnection==='function';

export function line({offline,patience=20000,onOpen,onText,onBytes,onDead}){
  const pc=new RTCPeerConnection({iceServers:offline?[]:servers});
  let ch,dead=false,timer;
  function stop(){
    if(dead) return;
    dead=true;clearTimeout(timer);
    try{ch?.close();}catch{/* already closed */}
    pc.close();onDead?.();
  }
  const wait=ms=>{clearTimeout(timer);timer=setTimeout(stop,ms);};
  wait(patience);
  pc.onconnectionstatechange=()=>{
    const s=pc.connectionState;
    if(s==='failed'||s==='closed') stop();
    // Wi-Fi often blinks: the line gets a few seconds to come back before the files take another way
    else if(s==='disconnected') wait(6000);
    else if(s==='connected' && ch?.readyState==='open') clearTimeout(timer);
  };
  function use(c){
    ch=c;ch.binaryType='arraybuffer';ch.bufferedAmountLowThreshold=LOW;
    ch.onopen=()=>{if(dead) return;clearTimeout(timer);onOpen?.();};
    ch.onmessage=e=>{if(!dead) typeof e.data==='string'?onText(e.data):onBytes?.(e.data);};
    ch.onclose=ch.onerror=stop;
    if(ch.readyState==='open') ch.onopen();
  }
  // Addresses are collected for a moment only: a blocked address server must not hold the line back
  async function gather(ms){
    if(pc.iceGatheringState!=='complete') await new Promise(done=>{
      const t=setTimeout(end,ms);
      function end(){clearTimeout(t);pc.removeEventListener('icegatheringstatechange',look);done();}
      function look(){if(pc.iceGatheringState==='complete') end();}
      pc.addEventListener('icegatheringstatechange',look);
    });
    const sdp=pc.localDescription?.sdp||'';
    if(!/^a=candidate:/m.test(sdp)) throw Error('network');
    return sdp;
  }
  const limit=offline?4000:1500;
  return {
    stop,
    get open(){return !dead&&ch?.readyState==='open';},
    async call(){use(pc.createDataChannel('drop'));await pc.setLocalDescription(await pc.createOffer());return gather(limit);},
    async answer(sdp){
      pc.ondatachannel=e=>use(e.channel);
      await pc.setRemoteDescription({type:'offer',sdp});
      await pc.setLocalDescription(await pc.createAnswer());
      return gather(limit);
    },
    accept:sdp=>pc.setRemoteDescription({type:'answer',sdp}),
    send(x){
      try{ch.send(x);return true;}catch{stop();return false;}
    },
    // Waits until the line has room for more
    async space(){
      while(!dead && ch.bufferedAmount>HIGH) await new Promise(done=>{
        const t=setTimeout(end,100);
        function end(){clearTimeout(t);ch.onbufferedamountlow=null;done();}
        ch.onbufferedamountlow=end;
      });
      return !dead;
    }
  };
}

// ---- The introduction as a short text for a QR code: only what differs between devices, about 110 letters.
const to64=bytes=>btoa(String.fromCharCode(...bytes)).split('+').join('-').split('/').join('_').replace(/=+$/,'');
const from64=text=>Uint8Array.from(atob(text.split('-').join('+').split('_').join('/')),c=>c.charCodeAt(0));
const hex=text=>text.match(/../g).map(x=>parseInt(x,16));
export function shrink(sdp){
  const get=r=>sdp.match(r)?.[1]||'',ufrag=get(/^a=ice-ufrag:(\S+)/m),pwd=get(/^a=ice-pwd:(\S+)/m),print=get(/^a=fingerprint:sha-256 (\S+)/mi);
  const out=[ufrag.length,...ufrag,pwd.length,...pwd].map(x=>typeof x==='string'?x.charCodeAt(0):x);
  out.push(...print.split(':').map(x=>parseInt(x,16)));
  let n=0;
  for(const [,address,port] of sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host/gmi)){
    const v4=/^\d+\.\d+\.\d+\.\d+$/.test(address),name=/^([0-9a-f-]{36})\.local$/i.exec(address);
    if(n===3||!(v4||name)) continue;
    out.push(v4?4:16,...(v4?address.split('.').map(Number):hex(name[1].split('-').join(''))),port>>8,port&255);n++;
  }
  if(!n||print.length!==95||ufrag.length>60||pwd.length>120) throw Error('network');
  return to64(out);
}
export function grow(text,type){
  const b=from64(text);let at=0;
  const take=n=>{if(at+n>b.length) throw Error('code');return b.subarray(at,at+=n);};
  const word=()=>{const s=String.fromCharCode(...take(take(1)[0]));if(!/^[\w+/-]{4,120}$/.test(s)) throw Error('code');return s;};
  const two=x=>x.toString(16).padStart(2,'0'),ufrag=word(),pwd=word(),print=Array.from(take(32),two).join(':').toUpperCase(),found=[];
  while(at<b.length&&found.length<3){
    const kind=take(1)[0];
    if(kind!==4&&kind!==16) throw Error('code');
    const a=take(kind),p=take(2),port=p[0]<<8|p[1];
    const address=kind===4?a.join('.'):Array.from(a,two).join('').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5')+'.local';
    found.push(`a=candidate:${found.length+1} 1 udp ${2122260223-found.length} ${address} ${port} typ host`);
  }
  if(!found.length) throw Error('code');
  return ['v=0','o=- 1 2 IN IP4 127.0.0.1','s=-','t=0 0','a=group:BUNDLE 0','m=application 9 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 0.0.0.0',
    ...found,'a=ice-ufrag:'+ufrag,'a=ice-pwd:'+pwd,'a=fingerprint:sha-256 '+print,'a=setup:'+(type==='offer'?'actpass':'active'),'a=mid:0',
    'a=sctp-port:5000','a=max-message-size:262144',''].join('\r\n');
}
