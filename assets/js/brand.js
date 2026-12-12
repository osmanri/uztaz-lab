/* A quiet brand line at the end of every tool: the mark plus a link back to the catalog.
   It sits in the normal page flow, so it never covers the tool. Hidden in print and with ?embed=1. */
(function () {
  if (/[?&]embed=1/.test(location.search) || document.getElementById('ulBrand')) return;
  function add() {
    if (document.getElementById('ulBrand')) return;
    var a = document.createElement('a');
    a.id = 'ulBrand';
    a.href = '/for-teachers/app';
    a.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:8px;margin:18px auto 14px;padding:6px 12px;width:max-content;max-width:92%;border-radius:20px;font:600 13px/1.2 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1f5c4d;background:rgba(244,241,232,.9);text-decoration:none;box-shadow:0 1px 4px rgba(0,0,0,.18)';
    var i = document.createElement('img');
    i.src = '/images/favicon.svg?v=2'; i.alt = ''; i.width = 22; i.height = 22;
    i.style.cssText = 'display:block;width:22px;height:22px;border-radius:6px';
    var t = document.createElement('span');
    t.textContent = 'Ustaz Lab · все инструменты';
    a.appendChild(i); a.appendChild(t);
    var s = document.createElement('style');
    s.textContent = '@media print{#ulBrand{display:none!important}}';
    document.head.appendChild(s);
    document.body.appendChild(a);
  }
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
})();
