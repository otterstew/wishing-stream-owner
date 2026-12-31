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
/* Opened inside Sea Glass (its More screen), which has its own way back: the link home
   is left out. Here rather than in the page, because the CSP allows no inline script. */
(function () {
  var framed = true;
  try { framed = window.self !== window.top; } catch (_) { /* another site's frame */ }
  if (framed) document.documentElement.classList.add('in-frame');
})();
