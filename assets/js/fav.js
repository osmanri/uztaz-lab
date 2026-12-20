/* Catalog: a star on every tool card ("Мои инструменты"), a "favourites only" filter, and a list of recently opened tools.
   The lists live in this browser and are shown on /my. */
(function () {
  var cards = Array.prototype.slice.call(document.querySelectorAll('.catalog-card'));
  if (!cards.length) return;
  function read(k) { try { var a = JSON.parse(window.ULPrivate.local.getItem(k) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function write(k, v) { try { window.ULPrivate.local.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var favs = read('ul_fav');
  var tt = function (x) { return window.UL_I18N && UL_I18N.t ? UL_I18N.t(x) : x; };
  var BM = '<svg class="ui-ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round"><path d="M6 3h12v18l-6-4.5L6 21z"/></svg>';

  function info(card) {
    var t = card.querySelector('.catalog-card-title'), a = card.querySelector('.catalog-card-actions a');
    return { id: card.getAttribute('data-id'), title: card.getAttribute('data-title') || (t ? t.textContent.replace(/\s+/g, ' ').trim() : card.getAttribute('data-id')), href: a ? a.getAttribute('href') : '/for-teachers/app' };
  }
  function isFav(id) { return favs.some(function (f) { return f.id === id; }); }

  var onlyFav = false;
  var filterBtn = document.createElement('button');
  filterBtn.type = 'button'; filterBtn.className = 'fav-filter';
  function sync() {
    cards.forEach(function (c) {
      var id = c.getAttribute('data-id'), b = c.querySelector('.fav-btn'), on = isFav(id);
      // Follow-style toggle: the bookmark fills and the words change; a second tap undoes it
      if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.querySelector('.ui-lbl').textContent = tt(on ? 'В избранном' : 'В избранное'); b.removeAttribute('title'); }
      c.classList.toggle('fav-hide', onlyFav && !on);
    });
    filterBtn.classList.toggle('on', onlyFav);
    filterBtn.setAttribute('aria-pressed', onlyFav ? 'true' : 'false');
    filterBtn.innerHTML = BM + '<span>' + tt('Избранное') + (favs.length ? ' (' + favs.length + ')' : '') + '</span>';
  }

  cards.forEach(function (c) {
    var wrap = c.querySelector('.catalog-card-image-wrap') || c;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'fav-btn';
    b.setAttribute('data-action', 'favorite'); b.setAttribute('data-noi18n', '');
    b.innerHTML = BM + '<span class="ui-lbl"></span>';
    b.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      favs=read('ul_fav');
      var it = info(c), id = it.id;
      // Before removing the focused card from a filtered view, remember its
      // neighbours in displayed order (the grid is sorted with CSS order).
      var neighbour = null;
      if (onlyFav && isFav(id) && document.activeElement === b) {
        var shown = cards.filter(function (item) { return item.getClientRects().length; })
          .sort(function (a, z) { return a.offsetTop - z.offsetTop || a.offsetLeft - z.offsetLeft; });
        var pos = shown.indexOf(c);
        neighbour = shown[pos + 1] || shown[pos - 1] || filterBtn;
      }
      favs = isFav(id) ? favs.filter(function (f) { return f.id !== id; }) : favs.concat([it]);
      write('ul_fav', favs);
      const changed=onlyFav;
      if (onlyFav && !favs.length) onlyFav = false;
      sync();
      // An action-only confirmation. Restoring saved cards must remain still.
      if (b.getAttribute('aria-pressed') === 'true' && window.matchMedia('screen and (prefers-reduced-motion:no-preference)').matches) {
        var ring = document.createElement('span');
        ring.className = 'catalog-save-ring'; ring.setAttribute('aria-hidden', 'true');
        function clearRing() { ring.remove(); }
        ring.addEventListener('animationend', clearRing, {once:true});
        ring.addEventListener('animationcancel', clearRing, {once:true});
        b.querySelector('.ui-lbl').appendChild(ring);
      }
      if(changed)document.dispatchEvent(new Event('catalog-favorites'));
      if (neighbour && !b.getClientRects().length) {
        var target = neighbour.getClientRects().length && neighbour.querySelector('.fav-btn');
        (target || filterBtn).focus();
      }
    });
    wrap.appendChild(b);
    // remember the tools that were opened last
    c.querySelectorAll('.catalog-card-actions a').forEach(function (a) {
      a.addEventListener('click', function () {
        var it = info(c), rec = read('ul_recent').filter(function (r) { return r.id !== it.id; });
        rec.unshift(it); write('ul_recent', rec.slice(0, 12));
      });
    });
  });

  filterBtn.addEventListener('click', function () {
    if (!favs.length) { alert(tt('Нажмите «В избранное» на карточке инструмента, чтобы он появился здесь.')); return; }
    onlyFav = !onlyFav; sync();document.dispatchEvent(new Event('catalog-favorites'));
  });
  document.addEventListener('catalog-reset',()=>{onlyFav=false;sync();});
  function refresh(){
    const fresh=read('ul_fav');
    if(JSON.stringify(fresh)===JSON.stringify(favs))return;
    favs=fresh;sync();document.dispatchEvent(new Event('catalog-favorites'));
  }
  document.addEventListener('catalog-fav-restore',e=>{onlyFav=e.detail===true;sync();});
  document.addEventListener('catalog-fav-refresh',refresh);
  window.addEventListener('storage',e=>{if(e.key==='ul_fav'||e.key===null)refresh();});
  var reset = document.getElementById('catalogResetBtn');
  if (reset && reset.parentNode) reset.parentNode.insertBefore(filterBtn, reset);
  sync();
})();
