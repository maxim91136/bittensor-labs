// Counts down to the projected halving; the server has already written the starting values.
(() => {
  'use strict';
  const box = document.querySelector('[data-until]');
  if (!box) return;
  const until = Number(box.dataset.until);
  const cells = [...box.querySelectorAll('b')];
  const locale = document.documentElement.lang === 'de' ? 'de-DE' : 'en-US';
  const tick = () => {
    const s = Math.max(0, Math.floor((until - Date.now()) / 1000));
    [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].forEach((v, i) => {
      const text = v.toLocaleString(locale);
      if (cells[i].textContent !== text) cells[i].textContent = text;
    });
  };
  tick();
  setInterval(tick, 1000);
})();
