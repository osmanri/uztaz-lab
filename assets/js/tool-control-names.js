// These particular icon controls already maintain a localized tooltip. Give assistive
// technology the same words (rather than an emoji); do not inspect or alter authored text.
(function(){
  const slug=location.pathname.split('/').pop().replace(/\.html$/,'');
  const selectors={
    'board-game':'.btn-icon[title]','detective-game':'.btn-icon[title]','quiz-battle':'.btn-icon[title]',
    'escape-room':'.icon-ctrl-btn[title]','grammar-trainer':'.icon-ctrl-btn[title]','history-timeline':'.icon-ctrl-btn[title]',
    'kazakhstan-map':'.icon-ctrl-btn[title],.hud-btn[title],#btnToggleFavorite','molecule-constructor':'#btnUndo,#btnRedo',
    'sentence-builder':'#btnRestartSession','word-match':'#btnRestartGame'
  };
  const query=selectors[slug];if(!query)return;
  document.querySelectorAll(query).forEach(el=>{
    if(el.hasAttribute('aria-label')||el.hasAttribute('aria-labelledby')||/[\p{L}\p{N}]/u.test(el.textContent))return;
    const sync=()=>{if(el.title&&el.getAttribute('aria-label')!==el.title)el.setAttribute('aria-label',el.title);};
    sync();new MutationObserver(sync).observe(el,{attributes:true,attributeFilter:['title']});
  });
})();
