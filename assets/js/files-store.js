// Each entry contains the complete Blob. A success is reported only after the transaction commits.
export const sessionKey = 'teacher-session';
export const exitKey = 'teacher-signout';
export const personal = () => window.ULPrivate.mode==='verified';
export function savedSession() {
  try { const s=JSON.parse(sessionStorage.getItem(sessionKey) || localStorage.getItem(sessionKey));return s && s.user?.id===window.ULPrivate.verifiedId ? s:null; }
  catch { return null; }
}
export function stored(mode, operation) {
  return new Promise((resolve,reject)=>{
    const id=window.ULPrivate.verifiedId;
    if(!id || window.ULPrivate.mode!=='verified'){reject(Error('Verified owner required'));return;}
    const open = indexedDB.open('ustaz-v2-files:'+encodeURIComponent(id),1);
    open.onupgradeneeded = () => open.result.createObjectStore('files',{keyPath:'path'});
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        if(window.ULPrivate.mode!=='verified' || window.ULPrivate.verifiedId!==id)throw Error('Session changed');
        const tx = db.transaction('files',mode);
        const req = operation(tx.objectStore('files'));
        tx.oncomplete = () => window.ULPrivate.mode==='verified' && window.ULPrivate.verifiedId===id ? resolve(req?.result):reject(Error('Session changed'));
        tx.onabort = () => reject(tx.error);
      } catch(e) { reject(e); }
      finally { db.close(); }
    };
  });
}
export function filePath(uid,name){
  const code = btoa(String.fromCharCode(...new TextEncoder().encode(name)))
    .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  if(code.length>700) throw new Error('name');
  return uid+'/'+crypto.randomUUID()+'_'+code;
}
export function fileName(key) {
  const raw = atob(key.slice(37).replaceAll('-','+').replaceAll('_','/'));
  return new TextDecoder().decode(Uint8Array.from(raw,c=>c.charCodeAt(0)));
}
export const types = {
  pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',
  txt:'text/plain',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  doc:'application/msword',ppt:'application/vnd.ms-powerpoint',xls:'application/vnd.ms-excel'
};
export const extension = name => name.split('.').pop().toLowerCase();
