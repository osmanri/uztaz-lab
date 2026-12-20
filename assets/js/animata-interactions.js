/* Optional enhancement for the local Animata-inspired layer: no event blocking,
   persistence, text rewriting, request, destructive action, or opt-in mutation. */
(() => {
  'use strict';
  if (new URLSearchParams(location.search).get('embed') === '1') return;
  const motion = matchMedia('screen and (prefers-reduced-motion:no-preference) and (forced-colors:none)');
  const ripple = 'button.an.an-ripple';
  const toggles = '.an-follow,.fav-btn,.fav-filter,.catalog-chip,[role="tab"],.lesson-tabs button,.view-tabs button';
  const controls = ripple + ',' + toggles;
  const blocked = ':disabled,[aria-disabled="true"],[aria-busy="true"],[data-an="none"],[hidden],[inert]';
  const records = new WeakMap();

  function allowed(el) {
    return motion.matches && el.isConnected && !el.closest(blocked) &&
      !document.fullscreenElement && !document.documentElement.hasAttribute('data-projector') &&
      !document.body.classList.contains('zen-reading-mode') && !!el.getClientRects().length;
  }
  function state(el) {
    return el.getAttribute('aria-pressed') ?? el.getAttribute('aria-selected') ??
      (el.matches('.on,.active,.selected') ? 'true' : 'false');
  }
  function flash(el, attribute, lifetime, cleanup = () => {}) {
    const last = records.get(el);
    if (last) clearTimeout(last);
    // Alternating two equivalent keyframes restarts even rapid repeated clicks.
    el.setAttribute(attribute, el.getAttribute(attribute) === 'a' ? 'b' : 'a');
    records.set(el, setTimeout(() => {
      el.removeAttribute(attribute);
      cleanup();
      records.delete(el);
    }, lifetime));
  }

  document.addEventListener('click', event => {
    if (!(event.target instanceof Element) || event.button !== 0) return;
    const el = event.target.closest(controls);
    if (!el || !allowed(el)) return;

    if (el.matches(ripple)) {
      const rect = el.getBoundingClientRect();
      // Keyboard, switch-access and programmatic activation originate in the centre.
      const x = event.detail ? Math.min(rect.width, Math.max(0, event.clientX - rect.left)) : rect.width / 2;
      const y = event.detail ? Math.min(rect.height, Math.max(0, event.clientY - rect.top)) : rect.height / 2;
      const radius = Math.hypot(Math.max(x,rect.width - x),Math.max(y,rect.height - y));
      el.style.setProperty('--ul-az-click-x', x + 'px');
      el.style.setProperty('--ul-az-click-y', y + 'px');
      el.style.setProperty('--ul-az-wave', Math.ceil(radius * 2) + 'px');
      flash(el, 'data-ul-az-ripple', 425, () => {
        for (const property of ['--ul-az-click-x','--ul-az-click-y','--ul-az-wave']) el.style.removeProperty(property);
      });
    } else {
      const wasOn = state(el) === 'true';
      // Synchronous click listeners can stop bubbling at target. Wait a frame to
      // observe their result rather than guessing or changing application state.
      requestAnimationFrame(() => {
        if (!wasOn && state(el) === 'true' && allowed(el)) flash(el, 'data-ul-az-selected', 340);
      });
    }
  }, {capture:true,passive:true});
})();
