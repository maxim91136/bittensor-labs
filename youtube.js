// Documentary card: the YouTube player is loaded only after the click (no connection before it).
(function () {
  'use strict';
  const button = document.getElementById('yt-load');
  if (!button) return;
  button.addEventListener('click', function () {
    const frame = document.createElement('iframe');
    frame.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(button.dataset.yt) + '?autoplay=1';
    frame.title = 'The Incentive Layer – Bittensor Documentary';
    frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.className = 'yt-frame';
    button.replaceWith(frame);
    frame.focus();
  });
})();
