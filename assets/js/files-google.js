import {createClient} from './files-vendor.js?v=1';
import {endpoint,anon} from './files-config.js?v=1';

const key='teacher-google-pkce';
const stateKey=key+'-start';
const verifier=key+'-code-verifier';
function auth(){
  // Keep only the PKCE verifier across the redirect. The main UI owns session persistence.
  return createClient(endpoint,anon,{auth:{
    flowType:'pkce',autoRefreshToken:false,detectSessionInUrl:false,storageKey:key,
    storage:{
      getItem:k=>k===verifier?sessionStorage.getItem(k):null,
      setItem:(k,v)=>{if(k===verifier) sessionStorage.setItem(k,v);},
      removeItem:k=>{if(k===verifier) sessionStorage.removeItem(k);}
    }
  }}).auth;
}
// false only when this device is online and the site answers, but the file service does not exist or is blocked
export async function reachable(){
  if(!navigator.onLine) return true;
  try{await fetch(endpoint+'/auth/v1/settings',{headers:{apikey:anon},cache:'no-store',signal:AbortSignal.timeout(9000)});return true;}
  catch{return !await fetch('/robots.txt',{cache:'no-store',signal:AbortSignal.timeout(5000)}).then(r=>r.ok,()=>false);}
}
export async function enabled(){
  if(!navigator.onLine) return false;
  try {
    const res=await fetch(endpoint+'/auth/v1/settings',{headers:{apikey:anon},cache:'no-store',signal:AbortSignal.timeout(7000)});
    return res.ok && (await res.json()).external?.google===true;
  } catch {return false;}
}
export async function startGoogle(trust){
  sessionStorage.setItem(stateKey,JSON.stringify({time:Date.now(),trust}));
  const {error}=await auth().signInWithOAuth({provider:'google',options:{
    redirectTo:location.origin+'/my',queryParams:{prompt:'select_account'}
  }});
  if(error) throw error;
}
export async function finishGoogle(){
  const params=new URLSearchParams(location.search);
  const start=sessionStorage.getItem(stateKey);
  if(!start || !(params.has('code')||params.has('error')||location.hash.includes('error='))) return null;
  history.replaceState(null,'',location.pathname+'#teacherFiles');
  sessionStorage.removeItem(stateKey);
  try {
    const {time,trust}=JSON.parse(start);
    if(!params.get('code') || Date.now()-time>900000 || !sessionStorage.getItem(verifier)) throw Error();
    const {data,error}=await auth().exchangeCodeForSession(params.get('code'));
    if(error || data.session?.user?.app_metadata?.provider!=='google') throw Error();
    const {provider_token,provider_refresh_token,...session}=data.session;
    return {session,trust};
  } finally {sessionStorage.removeItem(verifier);}
}
