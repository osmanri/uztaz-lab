// Small pieces shared by the screens of the quick transfer
import {jsQR} from './transfer-vendor.js?v=1';
export const T=(ru,kk)=>document.documentElement.lang==='kk'?kk:ru;
export function el(tag,cls,text){
  const e=document.createElement(tag);
  if(cls) e.className=cls;
  if(text) e.textContent=text;
  return e;
}
export function icon(name,cls=''){
  const i=el('i','fa fa-'+name+(cls&&' '+cls));
  i.setAttribute('aria-hidden','true');
  return i;
}
export function button(text,sign,run,cls='drop-btn'){
  const b=el('button',cls);
  b.type='button';
  if(sign) b.append(icon(sign));
  b.append(text);
  b.onclick=run;
  return b;
}
// Shows the camera in `view` and calls `found` with the first text that `wanted` accepts. Returns a function that stops the camera.
export async function readCamera({view,facing,wanted,found}){
  const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:facing},width:{ideal:1280},height:{ideal:720}},audio:false});
  let on=true;
  const stop=()=>{on=false;media.getTracks().forEach(t=>t.stop());view.remove();};
  try{
    const video=el('video');
    view.append(video);
    video.muted=true;video.playsInline=true;video.srcObject=media;
    await video.play();
    const canvas=el('canvas'),g=canvas.getContext('2d',{willReadFrequently:true});
    // The phone's own reader is the best one. The spare one takes a small picture, then a large one: grain of a dim room is lost in the small.
    const own=await window.BarcodeDetector?.getSupportedFormats?.().then(f=>f.includes('qr_code')?new BarcodeDetector({formats:['qr_code']}):null).catch(()=>null);
    let turn=0;
    const read=async()=>{
      const text=(await own?.detect(video).catch(()=>[]))?.[0]?.rawValue;
      if(text) return text;
      const k=Math.min(1,[420,900,600][turn++%3]/Math.max(video.videoWidth,video.videoHeight));
      canvas.width=video.videoWidth*k;canvas.height=video.videoHeight*k;
      g.drawImage(video,0,0,canvas.width,canvas.height);
      const frame=g.getImageData(0,0,canvas.width,canvas.height);
      return jsQR(frame.data,frame.width,frame.height,{inversionAttempts:'dontInvert'})?.data;
    };
    const look=async()=>{
      if(!on) return;
      if(video.videoWidth){
        const text=await read().catch(()=>''),good=text&&wanted(text);
        if(!on) return;
        if(good){stop();found(good);return;}
      }
      setTimeout(look,120);
    };
    look();
  }catch(e){stop();throw e;}
  return stop;
}
