// Match only this page's static title. Never read a pupil's name, a draft, the
// editor, the lesson heading, the URL payload, or a custom document name.
(function(){
  const config=document.currentScript.dataset,ru=config.ru,kk=config.kk+' | Ұстаз Лаб';
  if(!ru||!config.kk)return;
  function sync(){
    if(document.title!==ru&&document.title!==kk)return;
    const lang=document.documentElement.lang;
    document.title=lang==='kk'||lang==='kz'?kk:ru;
  }
  sync();new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
})();
