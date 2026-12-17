/* One catalog-to-tool trip. No persistent search history and no query/identity in the tool URL. */
(() => {
  'use strict';
  const key='catalog.return.pending.v1', catalog='/for-teachers/app/', toolPath=/^\/app\/[a-z0-9-]+\.html$/;
  function owner() {
    try {
      const raw=localStorage.getItem('teacher-session') || sessionStorage.getItem('teacher-session');
      if (!raw) return 'guest';
      const uid=JSON.parse(raw)?.user?.id;
      return typeof uid==='string' && uid ? 'account:'+uid : null;
    } catch { return null; }
  }
  function take() {
    try { const raw=sessionStorage.getItem(key); sessionStorage.removeItem(key); return raw ? JSON.parse(raw) : null; }
    catch { return null; }
  }
  function put(value) { try { sessionStorage.setItem(key,JSON.stringify(value)); } catch {} }
  function save(state) { try { history.replaceState({...history.state,...state},''); } catch {} }
  function refPath() {
    try {const u=new URL(document.referrer);return u.origin===location.origin ? u.pathname.replace(/\/$/,'') : '';} catch{return '';}
  }
  function matches(value) {return value && value.owner!==null && value.owner===owner();}
  function ordinary(e) {return !e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button===0;}
  function start(path, anchor, state) {
    if(!owner() || !toolPath.test(path))return;
    const entryKey=window.navigation?.currentEntry?.key;
    // Modern browsers already keep the filters on the real origin entry; do not duplicate them in the tool.
    const trip=entryKey ? {owner:owner(),path,key:entryKey} : {owner:owner(),path,anchor,state};
    save({ulCatalogAnchor:anchor});put({type:'open',...trip});
  }
  // Only trust a one-time message paired with a real same-origin navigation from that tool.
  function catalogEntry() {
    const pending=take();
    if(matches(pending) && pending.type==='return' && pending.path===refPath() &&
       performance.getEntriesByType('navigation')[0]?.type==='navigate'){
      save({ulCatalog:pending.state,ulCatalogAnchor:pending.anchor});
    }
  }
  window.ULCatalogReturn={owner,start,catalogEntry,ordinary};
  if (!toolPath.test(location.pathname)) return;
  const pending=take();
  if(matches(pending) && pending.type==='open' && pending.path===location.pathname && refPath()===catalog.slice(0,-1) &&
     performance.getEntriesByType('navigation')[0]?.type==='navigate') save({ulCatalogTrip:pending});
  // The normal href is also the standalone/new-tab fallback; never navigate to an external referrer.
  function follow() {
    const t=history.state?.ulCatalogTrip;
    const fallback=()=>{
      if(matches(t) && t.path===location.pathname && t.state && t.anchor)put({...t,type:'return'});
      location.replace(catalog+'?lang='+(document.documentElement.lang==='kk'?'kk':'ru'));
    };
    if(matches(t) && t.path===location.pathname && t.key && window.navigation?.entries().some(entry=>entry.key===t.key)){
      // Traverse to the actual originating entry, even with multiple in-tool hash entries.
      window.navigation.traverseTo(t.key).finished.catch(fallback);
    }else fallback();
  }
  window.ULCatalogReturn.follow=follow;
  document.addEventListener('click',e=>{
    const a=e.target.closest?.('a[href]');
    if(!a || !ordinary(e) || (a.target && a.target!=='_self'))return;
    const url=new URL(a.href);
    if(url.origin!==location.origin || url.pathname.replace(/\/$/,'')!==catalog.slice(0,-1) || url.hash)return;
    e.preventDefault();follow();
  });
})();
