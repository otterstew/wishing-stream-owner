// Loaded before the styles paint. The page's CSP allows no inline script, so this is a file.
/* Colours follow Sea Glass (More → Colours), not the phone. Sea Glass keeps the choice
   in a cookie on thewishingstream.com, which every app here can read. No cookie, or
   "auto": follow this device. Re-read whenever the page comes back into view. */
(function () {
  function apply() {
    var m = document.cookie.match(/(?:^|;\s*)sg-colours=(light|dark)\b/);
    var t = m ? m[1] : null, root = document.documentElement;
    if (t) root.dataset.theme = t; else delete root.dataset.theme;
    var metas = document.querySelectorAll('meta[name="theme-color"][media]');
    metas.forEach(function (el) {
      if (!el.dataset.c) el.dataset.c = el.content;
      var pick = el;
      if (t) metas.forEach(function (o) { if (o.media.indexOf(t) > -1) pick = o; });
      el.content = pick.dataset.c || pick.content;
    });
  }
  apply();
  document.addEventListener('DOMContentLoaded', apply);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) apply(); });
})();
/* Opened inside Sea Glass (31 Dec 2026), whose bar already says the name and has
   the Close: this page leaves out its own name and its links home. It also tells
   Sea Glass, yes or no and never the words, when something typed here is not
   saved, so Close can ask first. Opened on its own, nothing here runs. */
(function () {
  var framed = true;
  try { framed = window.self !== window.top; } catch (_) { /* another site's frame */ }
  if (!framed) return;
  document.documentElement.classList.add('in-frame');
  var typed = new WeakSet(), was = false, due = 0;
  function half(el) {
    return typed.has(el) && el.value.trim() !== el.defaultValue.trim()
      && el.getClientRects().length > 0 && !el.closest('[data-open="false"]');
  }
  function look() {
    due = 0;
    var now = [].some.call(document.querySelectorAll('input, textarea'), half) || !!(window.sgUnsaved && window.sgUnsaved());
    if (now !== was) { was = now; window.parent.postMessage({ seaGlass: 'unsaved', unsaved: now }, '*'); }
  }
  function soon() { if (!due) due = setTimeout(look, 60); }
  document.addEventListener('input', function (e) {
    if (e.target.matches('textarea, input:not([type=search]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=password])')) typed.add(e.target);
    soon();
  }, true);
  new MutationObserver(soon).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'data-open', 'open'] });
})();
