// Sets the chosen page style before first paint (no flash). External file because of the CSP.
(function () {
  var s = 'calm';
  try { s = localStorage.getItem('bl_style') || 'calm'; } catch (e) {}
  if (s !== 'calm' && s !== 'terminal' && s !== 'pro') s = 'calm';
  document.documentElement.setAttribute('data-style', s);
})();
