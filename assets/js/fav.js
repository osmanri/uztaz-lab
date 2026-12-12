/* Catalog: a star on every tool card ("Мои инструменты"), a "favourites only" filter, and a list of recently opened tools.
   The lists live in this browser and are shown on /my. */
(function () {
  var cards = Array.prototype.slice.call(document.querySelectorAll('.catalog-card'));
  if (!cards.length) return;
  function read(k) { try { var a = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var favs = read('ul_fav');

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
      if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.firstChild.className = on ? 'fas fa-star' : 'far fa-star'; b.title = on ? 'Убрать из моих инструментов' : 'В мои инструменты'; b.setAttribute('aria-label', b.title); }
      c.classList.toggle('fav-hide', onlyFav && !on);
    });
    filterBtn.classList.toggle('on', onlyFav);
    filterBtn.setAttribute('aria-pressed', onlyFav ? 'true' : 'false');
    filterBtn.textContent = '★ Мои инструменты' + (favs.length ? ' (' + favs.length + ')' : '');
  }

  cards.forEach(function (c) {
    var wrap = c.querySelector('.catalog-card-image-wrap') || c;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'fav-btn';
    b.appendChild(document.createElement('i'));
    b.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var it = info(c), id = it.id;
      favs = isFav(id) ? favs.filter(function (f) { return f.id !== id; }) : favs.concat([it]);
      write('ul_fav', favs);
      if (onlyFav && !favs.length) onlyFav = false;
      sync();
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
    if (!favs.length) { alert((window.UL_I18N ? UL_I18N.t : function (x) { return x; })('Нажмите на звёздочку в углу карточки, чтобы добавить инструмент в «Мои инструменты».')); return; }
    onlyFav = !onlyFav; sync();
  });
  var reset = document.getElementById('catalogResetBtn');
  if (reset && reset.parentNode) reset.parentNode.insertBefore(filterBtn, reset);
  sync();
})();
