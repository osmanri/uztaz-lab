/* Every button gets the Animata button that matches what it does (see an-buttons.css).
   Site pages are mapped by their own classes and ids; the tools by class names and words in the label.
   Buttons drawn later (results, dialogs, new rows) are mapped as they appear.
   The effects (AI particles, ripple dot, icon ripple) follow Animata (animata.design, MIT License, (c) Animata). */
(function () {
  'use strict';
  if (window.ULAnButtons) return;
  var KINDS = ['start', 'slide', 'status', 'ai', 'blue', 'white', 'duo', 'shine', 'work', 'ripple', 'follow'];
  var IS_APP = /^\/app\//.test(location.pathname);

  // Not buttons in the design sense: page chrome, tabs, switches, menu rows, map controls, small marks.
  var SKIP = [
    '.hdr-icon', '.lang-switch', '.lang-btn', '.tabbar *', '.scroll-to-top', '#scrollToTopBtn', '[role=tab]', '[role=menuitem]',
    '[role=switch]', '[role=option]', '.ui-switch', '.ui-row', '.profile-close', '.catalog-chip', '.fav-filter', 'summary',
    '.my-card', '.td-act', '.sb-x', '.entry-del', '[class*=leaflet]', '.app-guide-close', '.catalog-search-clear', '[data-open]',
    '.view-tabs *', '.lesson-tabs *', '.nav-link', '.navbar *', '.breadcrumb *', '.footer-legal-menu *', '.luxury-social-squircle',
    '.ul-brand', '.ul-confirm *', '.ul-skip', '.mobile-menu-toggle', '.navbar-toggler', '.close', '.btn-close', '.modal-close',
    '[data-bs-dismiss]', '[aria-label="Закрыть"]', '.pl-mark', 'svg *', '.an-skip', '[data-an=none]'
  ].join(',');

  // Site: explicit purposes, first match wins. Text checks run between the selector groups (see kindOf).
  var FIRST = [
    ['ai', '.ui-ai-ready,[data-ai],.ai-go,.ai-revise button'],
    ['blue', '.hero-search button,.td-search button,.catalog-search-btn,[data-an=blue]'],
    ['duo', '.pl-go,#plStart,#timer,#quizMode,#flashMode,#sprintMode,#pairMode,[data-an=duo]'],
    ['ripple', '.pl-opt,[data-an=ripple]'],
    ['follow', '.fav-btn,[data-an=follow]']
  ];
  // Contacting us: a request form, our order page, our phone or our chats (share links are not contact)
  var CONTACT = '.ajax-lead-form [type=submit],.ajax-lead-form button.btn-primary,a[href^="/order"],a[href^="tel:"],a[href^="/contacts"].btn,' +
    'a[href*="wa.me/7"],a[href*="api.whatsapp.com/send?phone"],a[href*="t.me/"]:not([href*="t.me/share"]),[data-an=work]';
  var REST = [
    ['shine', 'a[href*="/pricing"]:not(.nav-link),a[href*="/home/pay"],[data-an=shine]'],
    ['white', '.ui-file,.ui-outline,.sb-a,.sg-btn,.small,.btn-how-it-works,.catalog-reset-btn,[data-ui=delete],.qz-del,.my-del,.ui-cancel,a[href*="wa.me/?"],a[href*="t.me/share"],[data-an=white]'],
    ['status', '.ui-main,button.primary,button.btn-primary,.qz-make,.send,#quick,#confirmScan,[data-an=status]'],
    ['start', 'a.btn-primary,#recallOpen,#runquiz,#sendQuiz,#analyze,#continue,#plNext,.ui-next,[data-an=start]'],
    ['slide', 'a.btn-secondary,.btn-slide,.luxury-map-btn,a.ai-btn,a.btn-telegram,a.btn-whatsapp,[data-an=slide]']
  ];
  var RULES = FIRST.concat([['work', CONTACT]], REST);
  var PRO = /(^|[\s«"])Pro([\s»".,!]|$)/;
  var ORDER = /заказ|запросить|заявк|консультац|записаться|участвовать|забронир|связаться|написать в (whatsapp|telegram)|тапсырыс|өтінім|жазылу|байланыс/i;

  // Tools: words in the label (RU, KK, EN) and class names, in this order.
  var WORDS = [
    ['follow', /избранн|таңдаулы|favou?rite/i, /fav|follow/],
    ['ripple', null, /(^|[\s_-])(opt|option|options|choice|choices|variant|variants|answer-(btn|option|choice|card)|quiz-option|quiz-answer)([\s_-]|$)/],
    ['ai', /^(ии|ai)(\s|-|$)|(\s)(ии|ai)$|жасанды интеллект/i, null],
    ['blue', /^(найти|поиск|іздеу|search)/i, /(^|[\s_-])search/],
    ['slide', /^(в главное меню|главная страница|на главную|к списку|назад|меню$|в каталог|каталог|каталогқа|catalog|back|артқа|мәзір|басты бет)/i, null],
    ['duo', /^(старт|начать|бастау|играть|сыграть|ойна|start|play|запуск|запустить|быстрый старт|новая игра|жаңа ойын)|^(вращать|крутить|айналдыру)!?$/i, null],
    ['shine', /^pro$|премиум|premium/i, /premium/],
    ['work', /заказ|тапсырыс|связаться|байланысу|order now|contact us/i, null],
    ['status', /провер|тексер|сохран|сақта|отправ|жібер|рассчит|есепте|вычисл|создать|құру|сгенерир|сформир|генерац|построить|салу|применить|подтверд|раста|check|submit|save|generate|create|calculate|build|apply|confirm/i, /(^|[\s_-])(submit|check|save|generate|calc|calculate|create|build|confirm)([\s_-]|$)/],
    ['start', /^(далее|дальше|следующ|след\.|келесі|продолж|жалғас|next|continue|перейти|к заданию|вперёд|новое задание|новый вопрос|new task|new question)/i, /(^|[\s_-])(next|continue)/]
  ];
  var LANG = /^(қаз|қазақша|рус|русский|eng|english|kz|ru|en|kk)$/i;
  // Tabs, view and mode switches, filters and categories: these are not buttons, they stay as the tool made them.
  var TABLIKE = /(^|[\s_-])(tab|tabs|tab-btn|nav|nav-btn|navigation|mode|modes|mode-btn|segment|segmented|switcher|filter|filters|chip|chips|pill|pills|category|categories|cat-btn|menu-item|sidebar|level-btn|view-btn|sub-tab|subtab)([\s_-]|$)/i;
  function clean(t) { return t.replace(/^[^0-9A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]+/, '').trim(); }

  function letters(el) {
    var t = (el.innerText || el.value || el.textContent || '').replace(/\s+/g, ' ').trim();
    return { text: t, n: (t.match(/[A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]/g) || []).length };
  }
  function candidate(el) {
    return el.matches('button,input[type=submit],input[type=button],a.btn,a[class*=btn],a.ai-btn,a.ui-act,a[role=button],a.luxury-map-btn,[role=button]');
  }
  function kindOf(el) {
    var i, l = letters(el), text = clean(l.text);
    for (i = 0; i < FIRST.length; i++) if (el.matches(FIRST[i][1])) return FIRST[i][0];
    if (PRO.test(l.text)) return 'shine';
    if (el.matches(CONTACT) || ORDER.test(l.text)) return 'work';
    if (!IS_APP) for (i = 0; i < REST.length; i++) if (el.matches(REST[i][1])) return REST[i][0];
    var cls = ((typeof el.className === 'string' ? el.className : '') + ' ' + (el.id || '')).toLowerCase();
    if (/^(пауза|кідіріс|pause|стоп|stop|тоқтату|остановить)/i.test(text)) return 'white';
    for (var j = 0; j < WORDS.length; j++) {
      var w = WORDS[j];
      if ((w[1] && w[1].test(text)) || (w[2] && w[2].test(cls))) return w[0];
    }
    if (/btn-primary|primary|cta/i.test(cls) && el.matches('a')) return 'start';
    return 'white';
  }
  // A row of 3+ buttons where one is marked as chosen is a tab bar or a mode switch.
  function chooser(el) {
    if (TABLIKE.test(typeof el.className === 'string' ? el.className : '')) return true;
    var p = el.parentElement;
    if (!p) return false;
    if (p.matches('[role=tablist],nav') || TABLIKE.test(typeof p.className === 'string' ? p.className : '')) return true;
    var sibs = p.querySelectorAll(':scope > button,:scope > a');
    if (sibs.length < 3) return false;
    for (var i = 0; i < sibs.length; i++) {
      var s = sibs[i];
      if (s.classList.contains('active') || s.classList.contains('selected') || s.getAttribute('aria-pressed') === 'true' ||
          s.getAttribute('aria-selected') === 'true' || s.getAttribute('aria-current')) return true;
    }
    return false;
  }
  // A grid of many same buttons is a game board, a keypad or a palette, not a row of actions.
  function boardPiece(el) {
    var p = el.parentElement;
    if (!p || p.children.length < 9) return false;
    var base = function (x) { return String(x.className || '').replace(/(^|\s)an(-[a-z]+)?(?=\s|$)/g, '').trim(); };
    var cls = base(el), same = 0;
    for (var i = 0; i < p.children.length; i++) if (base(p.children[i]) === cls) same++;
    return same >= 9;
  }
  function apply(el) {
    if (el.__an || !candidate(el) || el.closest(SKIP) || el.matches(SKIP)) return;
    if (el.type === 'hidden' || el.closest('svg')) return;
    var l = letters(el);
    var forced = FIRST.some(function (r) { return el.matches(r[1]); });
    if (!forced) {
      if (l.n < 2 && !/\d/.test(l.text)) return;   // ×, ←, ✓, +, Н, emoji: marks and steppers stay as they are
      if (LANG.test(clean(l.text))) return;          // language switches
      if (IS_APP && (boardPiece(el) || chooser(el))) return;
      if (IS_APP && el.closest('[role=group],[role=radiogroup],[role=tablist],.segmented,.btn-group,.mode-switch,.toggle-group')) return;
      if (IS_APP && el.querySelector('div,p,h1,h2,h3,h4,h5,h6,img,ul')) return;   // a card or a tile, not a button
    }
    var k = kindOf(el);
    // Slide Arrow needs a visible label to slide over; a back link that shows only an icon on a phone stays a plain button.
    if (k === 'slide' && el.getClientRects().length && (String(el.innerText).match(/[A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]/g) || []).length < 2) k = 'white';
    el.__an = k;
    el.classList.add('an', 'an-' + k);
    if (k === 'white' && (/удал|өшір|delete|remove/i.test(l.text) || el.matches('[data-ui=delete],.sb-danger,.my-del,.qz-del,.btn-danger'))) el.classList.add('an-danger');
    if (k === 'white' && el.matches('.sb-a,.sg-btn,.small,.btn-sm')) el.classList.add('an-sm');
    if (k === 'ai') aiSky(el);
  }
  // Labels drawn as buttons inside a card link: they get the same look, and the card's hover drives it.
  var LOOKS = [['start', '.td-go']];
  function looks(root) {
    LOOKS.forEach(function (r) {
      var list = root.matches(r[1]) ? [root] : root.querySelectorAll(r[1]);
      Array.prototype.forEach.call(list, function (el) { el.classList.add('an', 'an-' + r[0], 'an-look'); });
    });
  }
  function scan(root) {
    if (!root || root.nodeType !== 1) return;
    looks(root);
    if (candidate(root)) apply(root);
    var list = root.querySelectorAll('button,input[type=submit],input[type=button],a[class],[role=button]');
    for (var i = 0; i < list.length; i++) apply(list[i]);
  }

  // ---- AI Button: four-pointed stars drawn toward the centre while the pointer is over it ----
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var COLORS = ['#7c3aed', '#bae6fd', '#a78bfa', '#93c5fd', '#0284c7', '#fafafa', '#38bdf8'];
  function aiSky(b) {
    if (reduce || b.querySelector('.an-ai-sky') || b.matches('input')) return;
    var c = document.createElement('canvas'), ctx = c.getContext && c.getContext('2d'), raf = 0, parts = [], last = 0;
    if (!ctx) return;
    c.className = 'an-ai-sky'; c.setAttribute('aria-hidden', 'true');
    b.appendChild(c);
    function star(x, y, r, a) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.beginPath();
      for (var i = 0; i < 8; i++) { var rr = i % 2 ? r * 0.38 : r, t = i * Math.PI / 4; ctx.lineTo(Math.cos(t) * rr, Math.sin(t) * rr); }
      ctx.closePath(); ctx.fill(); ctx.restore();
    }
    function frame(ts) {
      var w = c.width, h = c.height, cx = w / 2, cy = h / 2;
      if (ts - last > 500 || !last) {          // 5 new stars every half second, from a band around the button
        last = ts;
        for (var i = 0; i < 5 && parts.length < 20; i++) {
          var ang = Math.random() * Math.PI * 2;
          parts.push({ x: cx + Math.cos(ang) * w * 0.48, y: cy + Math.sin(ang) * h * 0.46, r: (1 + Math.random() * 3) * devicePixelRatio,
            a: Math.random() * 6.3, s: (Math.random() * 0.5 + 0.2) * devicePixelRatio, col: COLORS[(Math.random() * COLORS.length) | 0] });
        }
      }
      ctx.clearRect(0, 0, w, h);
      parts = parts.filter(function (p) {
        var dx = cx - p.x, dy = cy - p.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d < 5 * devicePixelRatio) return false;   // the centre swallows them
        p.x += dx / d * p.s; p.y += dy / d * p.s; p.a += 0.17;
        ctx.globalAlpha = 0.8; ctx.fillStyle = p.col; star(p.x, p.y, p.r, p.a);
        return true;
      });
      raf = requestAnimationFrame(frame);
    }
    b.addEventListener('mouseenter', function () {
      if (b.disabled) return;
      c.width = c.offsetWidth * devicePixelRatio; c.height = c.offsetHeight * devicePixelRatio;
      parts = []; last = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
    });
    b.addEventListener('mouseleave', function () { cancelAnimationFrame(raf); raf = 0; ctx.clearRect(0, 0, c.width, c.height); });
  }

  // ---- Ripple Button: one dark circle appears under the pointer, follows it, shrinks on leave ----
  function dotOf(b) {
    var d = b.querySelector(':scope > .an-ripple-dot');
    if (!d) { d = document.createElement('span'); d.className = 'an-ripple-dot'; d.setAttribute('aria-hidden', 'true'); b.appendChild(d); }
    return d;
  }
  function placeDot(b, d, e) {
    var r = b.getBoundingClientRect(), size = Math.max(r.width, r.height) * 2;
    d.style.width = d.style.height = size + 'px';
    d.style.left = (e.clientX - r.left - size / 2) + 'px';
    d.style.top = (e.clientY - r.top - size / 2) + 'px';
  }
  if (!reduce) {
    document.addEventListener('mouseover', function (e) {
      var b = e.target.closest && e.target.closest('.an-ripple');
      if (!b || b.disabled || (e.relatedTarget && b.contains(e.relatedTarget))) return;
      var d = dotOf(b); placeDot(b, d, e); d.classList.remove('out'); d.classList.add('in');
    });
    document.addEventListener('mousemove', function (e) {
      var b = e.target.closest && e.target.closest('.an-ripple');
      if (b && !b.disabled) { var d = b.querySelector(':scope > .an-ripple-dot'); if (d) placeDot(b, d, e); }
    });
    document.addEventListener('mouseout', function (e) {
      var b = e.target.closest && e.target.closest('.an-ripple');
      if (!b || (e.relatedTarget && b.contains(e.relatedTarget))) return;
      var d = b.querySelector(':scope > .an-ripple-dot');
      if (d) { placeDot(b, d, e); d.classList.remove('in'); d.classList.add('out'); }
    });
    // a pressed answer gets its result colour, so the dark circle goes away at once
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.an-ripple');
      var d = b && b.querySelector(':scope > .an-ripple-dot');
      if (d) setTimeout(function () { if (b.disabled) d.classList.remove('in', 'out'); }, 0);
    });
  }

  // ---- Icon Ripple: the listening microphone / sound sensor gets a pinging ring ----
  window.ULIconRipple = function (b, on) {
    var ic = b.querySelector('.an-iconripple-ring');
    if (on && !ic) {
      var first = b.querySelector('i,svg');
      if (!first) {   // a text-only button gets a microphone so the ring has something to pulse around
        b.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>');
        first = b.firstElementChild;
      }
      ic = document.createElement('span'); ic.className = 'an-iconripple-ring'; ic.setAttribute('aria-hidden', 'true');
      first.parentNode.insertBefore(ic, first); ic.appendChild(first);
      b.classList.add('an-iconripple');
    } else if (!on && ic) {
      ic.parentNode.insertBefore(ic.firstChild, ic); ic.remove(); b.classList.remove('an-iconripple');
    }
  };

  window.ULAnButtons = { scan: scan, kinds: KINDS };
  function start() {
    scan(document.body);
    new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        for (var j = 0; j < m.addedNodes.length; j++) scan(m.addedNodes[j]);
      }
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
