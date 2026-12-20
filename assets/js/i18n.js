/* Ұстаз Лаб — переключатель языка RU / KK.
   Подключается синхронно в начале блока скриптов в конце <body>.
   Русский текст остаётся в HTML; казахский словарь (/assets/js/kk.js)
   грузится только если выбран казахский. */
(function () {
  var KEY = 'ul_lang';
  var qs = /[?&]lang=(kk|ru)\b/.exec(location.search);
  if (qs) { try { window.ULPrivate.local.setItem(KEY, qs[1]); } catch (e) {} }
  var lang = qs ? qs[1] : 'ru';
  try { lang = window.ULPrivate.local.getItem(KEY) === 'kk' ? 'kk' : 'ru'; } catch (e) {}

  var INLINE = /^(A|B|STRONG|I|EM|SPAN|BR|SMALL|U|MARK|SUP|SUB|S|ABBR|TIME|IMG|LABEL)$/;
  var SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|PRE|CODE|TEMPLATE|IFRAME|CANVAS)$/;
  var CYR = /[А-Яа-яЁё]/;
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'data-label', 'label'];
  var norm = function (s) { return String(s).replace(/\s+/g, ' ').trim(); };

  function inlineOnly(el) {
    for (var n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 1) {
        if (!INLINE.test(n.tagName)) return false;
        if (!inlineOnly(n)) return false;
      }
    }
    return true;
  }
  function skipped(el) {
    return SKIP.test(el.tagName) || el.isContentEditable || el.hasAttribute('data-noi18n');
  }

  // Обход: вызывает onUnit(el,key) для цельных строчных блоков,
  // onText(node,key) для отдельных текстовых узлов, onAttr(el,attr,key).
  function walk(root, onUnit, onText, onAttr) {
    if (!root || root.nodeType !== 1 || (skipped(root) && root.tagName !== 'TEXTAREA')) return;
    if (root.closest && root.closest('[data-noi18n]')) return;
    (function visit(el) {
      if (el.tagName !== 'TEXTAREA' && skipped(el)) return;
      for (var i = 0; i < ATTRS.length; i++) {
        var v = el.getAttribute(ATTRS[i]);
        if (v && CYR.test(v)) onAttr(el, ATTRS[i], norm(v));
      }
      if ((el.tagName === 'INPUT') && /^(button|submit)$/.test(el.type) && CYR.test(el.value)) onAttr(el, 'value', norm(el.value));
      if (el.tagName === 'TEXTAREA') return;
      if (el.firstChild && inlineOnly(el) && CYR.test(el.textContent)) {
        if (onUnit(el, norm(el.innerHTML))) return;
      }
      for (var n = el.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3) { if (CYR.test(n.nodeValue)) onText(n, norm(n.nodeValue)); }
        else if (n.nodeType === 1) visit(n);
      }
    })(root);
  }

  var IS_APP = location.pathname.indexOf('/app/') === 0;
  var api = window.UL_I18N = { lang: lang, walk: walk, norm: norm };
  // Shared tool chrome belongs in the layout, never on top of the worksheet.
  var css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = '/assets/css/material-chrome.css?v=2';
  document.head.appendChild(css);
  if (IS_APP && new URLSearchParams(location.search).get('embed') !== '1') {
    var surface = document.createElement('link'); surface.rel='stylesheet'; surface.href='/assets/css/tool-surface.css?v=2';
    document.head.appendChild(surface);
    var surfaceScript = document.createElement('script'); surfaceScript.src='/assets/js/tool-surface.js?v=1'; surfaceScript.defer=true;
    document.head.appendChild(surfaceScript);
  }

  var toolChrome = [], chromeObserver;
  function toolHost(node, headerAction) {
    var economicScreens = ['main-menu','game-screen','achievements-screen'].map(function (id) { return document.getElementById(id); });
    var scope = economicScreens.every(Boolean) && economicScreens.find(function (el) { return el.classList.contains('active'); });
    if (scope) {
      var area = scope.querySelector('.welcome-container,.top-panel,.achievements-container') || scope;
      var slot = area.querySelector(':scope > .ul-inline-chrome');
      if (!slot) { slot = document.createElement('div'); slot.className = 'ul-inline-chrome'; area.prepend(slot); }
      return slot;
    }
    var h = document.querySelector('header.app-header,body > header,.header-container');
    var wing = headerAction && h && h.querySelector('.header-actions,.header-controls,.header-right,.quiz-header-actions');
    if (wing && !wing.closest('[hidden]')) { wing.classList.add('ul-chrome-wing'); return wing; }
    var holder = document.getElementById('ulInlineChrome');
    if (!holder) {
      holder = document.createElement('div'); holder.id = 'ulInlineChrome'; holder.className = 'ul-inline-chrome';
      if (h) h.insertAdjacentElement('afterend', holder); else document.body.prepend(holder);
    }
    return holder;
  }
  api.mountToolChrome = function (node, headerAction) {
    var target = toolHost(node, headerAction);
    if (node.parentElement !== target) target.appendChild(node);
    if (!toolChrome.some(function (entry) { return entry.node === node; })) toolChrome.push({node:node, headerAction:headerAction});
    var screens = ['main-menu','game-screen','achievements-screen'].map(function (id) { return document.getElementById(id); });
    if (!chromeObserver && screens.every(Boolean)) {
      chromeObserver = new MutationObserver(function () {
        toolChrome = toolChrome.filter(function (entry) { return entry.node.isConnected; });
        toolChrome.forEach(function (entry) {
          var target = toolHost(entry.node, entry.headerAction);
          if (entry.node.parentElement !== target) target.appendChild(entry.node);
        });
      });
      screens.forEach(function (screen) { chromeObserver.observe(screen,{attributes:true,attributeFilter:['class']}); });
    }
  };


  // Перевод по словарю window.UL_KK = {u:{ru:kk}, re:[[regexpSource, replacement]]}
  function lookup(key) {
    var D = window.UL_KK; if (!D) return null;
    if (Object.prototype.hasOwnProperty.call(D.u, key)) return D.u[key];
    if (!D._re) D._re = (D.re || []).map(function (p) { return [new RegExp('^' + p[0] + '$'), p[1]]; });
    for (var i = 0; i < D._re.length; i++) if (D._re[i][0].test(key)) return key.replace(D._re[i][0], D._re[i][1]);
    return null;
  }
  api.t = function (s) { var v = lookup(norm(s)); return v == null ? s : v; };
  var busy = false;
  function translate(root) {
    busy = true;
    walk(root,
      function (el, key) { var v = lookup(key); if (v == null) return false; if (norm(v) !== key) el.innerHTML = v; return true; },
      function (node, key) {
        var v = lookup(key); if (v == null) return;
        var m = /^(\s*)[\s\S]*?(\s*)$/.exec(node.nodeValue);
        if (norm(v) !== key) node.nodeValue = m[1] + v + m[2];
      },
      function (el, attr, key) {
        var v = lookup(key); if (v == null) return;
        if (norm(v) === key) return;
        if (attr === 'value') el.value = v; else el.setAttribute(attr, v);
      });
    busy = false;
  }
  api.run = function () {
    var t = lookup(norm(document.title)); if (t) document.title = t;
    [].forEach.call(document.querySelectorAll('[data-words]'), function (el) {
      el.setAttribute('data-words', el.getAttribute('data-words').split('|').map(function (w) { var v = lookup(norm(w)); return v == null ? w : v; }).join('|'));
    });
    [].forEach.call(document.querySelectorAll('#aiLangSel, #anLang'), function (s) { s.value = 'kk'; });
    translate(document.body);
    var runs = 0, t0 = Date.now();
    var mo = new MutationObserver(function (list) {
      if (busy) return;
      if (Date.now() - t0 > 1000) { t0 = Date.now(); runs = 0; }
      if (++runs > 400) { mo.disconnect(); return; }
      var seen = [];
      var add = function (el) { if (el && el.nodeType === 1 && seen.indexOf(el) < 0) seen.push(el); };
      list.forEach(function (m) {
        if (m.type === 'characterData') return add(m.target.parentNode);
        if (m.type === 'attributes') return add(m.target);
        var textAdded = false;
        for (var i = 0; i < m.addedNodes.length; i++) {
          var n = m.addedNodes[i];
          if (n.nodeType === 3) textAdded = true; else add(n);
        }
        if (textAdded || (m.target.nodeType === 1 && m.target.firstChild && inlineOnly(m.target))) add(m.target);
      });
      seen.forEach(function (el) { if (document.contains(el)) translate(el); });
    });
    mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    document.addEventListener('readystatechange', function () {
      if (document.readyState === 'interactive') translate(document.body);
    });
  };

  // A one-use snapshot for this tab only. Never copy Pro codes, passwords or files.
  const draftKey = 'ul_switch_draft';
  const pageId = location.pathname + location.hash;
  const fields = () => Array.from(document.querySelectorAll(
    '.ajax-lead-form [name], #aiForm [name], #qzTitle, #qzSubj, #qzTopic, #qzGrade, #qzN, #schN, #catalogSearchInput, #game #questions, #memory #note, #bundle #wishes'
  )).filter(el => !['hidden','password','file','submit'].includes(el.type) &&
    !['lang','code','hp_field','website_hp'].includes(el.name) && el.matches('input,textarea,select'));
  let saved = {};
  function recover() {try {
    const raw = window.ULPrivate.session.getItem(draftKey);
    if (raw) {
      window.ULPrivate.session.removeItem(draftKey);
      const d = JSON.parse(raw);
      if (d.page === pageId && d.lang === lang && d.until > Date.now()) saved = d;
    }
  } catch {}
  api.restoring=!!saved.fields;}
  recover();if(window.ULPrivate.mode==='pending')window.ULPrivate.ready.then(recover);
  const collectors = new Map();
  api.draft = function (name, collect) {
    collectors.set(name, collect);
    const value = saved[name];
    delete saved[name];
    return value;
  };
  document.addEventListener('DOMContentLoaded', async () => {
    await window.ULPrivate.ready;
    if (!saved.fields) return;
    for (const el of fields()) {
      const item = saved.fields[el.name || el.id];
      if (!item) continue;
      if (el.tagName === 'SELECT') el.selectedIndex = item.index;
      else el.value = item.value;
      el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', {bubbles:true}));
    }
    // Deferred modules consume their snapshots independently of form restoration.
    delete saved.fields;
  });
  api.set = function (l) {
    if (l === lang) return;
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => api.set(l), {once:true});
      return;
    }
    const url = new URL(location.href);
    const d = {page:pageId, lang:l, until:Date.now()+60000, fields:{}};
    try {
      for (const el of fields()) {
        d.fields[el.name || el.id] = el.tagName === 'SELECT' ? {index:el.selectedIndex} : {value:el.value};
      }
      collectors.forEach((fn, name) => { d[name] = fn(); });
      if (collectors.size || Object.keys(d.fields).length) window.ULPrivate.session.setItem(draftKey, JSON.stringify(d));
    } catch {
      alert(lang === 'kk' ? 'Жоба сақталмады. Деректерді жоғалтпау үшін тіл өзгермеді.' :
        'Не удалось сохранить черновик. Язык не изменён, чтобы сохранить введённые данные.');
      return;
    }
    try { window.ULPrivate.local.setItem(KEY, l); url.searchParams.delete('lang'); }
    catch { url.searchParams.set('lang', l); }
    // Assigning an identical hash URL only scrolls to the anchor.
    history.replaceState(history.state, '', url);
    location.reload();
  };

  // Переключатель в шапке и в мобильном меню
  function addSwitch() {
    var label = lang === 'kk' ? 'РУС' : 'ҚАЗ';
    var title = lang === 'kk' ? 'Орыс тіліне ауысу' : 'Перейти на казахский язык';
    var mk = function (cls) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'lang-switch ' + cls; b.textContent = label;
      b.setAttribute('title', title); b.setAttribute('data-noi18n', '');
      b.setAttribute('lang', lang === 'kk' ? 'ru' : 'kk');
      b.addEventListener('click', function () { api.set(lang === 'kk' ? 'ru' : 'kk'); });
      return b;
    };
    var ha = document.querySelector('.header-actions');
    if (IS_APP) {
      if (!document.querySelector('[data-site-languages]')) {
        var ab = mk('lang-switch-app ul-inline-action');
        ab.setAttribute('aria-label', title);
        api.mountToolChrome(ab,true);
      }
    } else if (ha) ha.insertBefore(mk('lang-switch-top'), ha.firstChild);
    var df = document.querySelector('.drawer-footer');
    if (df) df.insertBefore(mk('lang-switch-mob'), df.firstChild);
  }
  addSwitch();

  if (lang !== 'kk') return;
  document.documentElement.lang = 'kk';
  // Словарь подгружается синхронно, чтобы перевод прошёл до остальных скриптов
  document.write('<script src="/assets/js/' + (IS_APP ? 'kk-app' : 'kk') + '.js?v=49"><\/script>');
})();
