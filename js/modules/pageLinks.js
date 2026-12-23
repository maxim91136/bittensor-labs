// ===== Page Links (ES6) =====
// Links to the pages beside the dashboard follow the language switch: /race/ or /de/race/.

export function localPath(path, lang = document.documentElement.lang) {
  return lang === 'de' ? `/de${path}` : path;
}

/** The address is set when a link is touched, so rows drawn before a language switch are right too. */
export function initPageLinks(root = document) {
  const set = event => {
    const link = event.target?.closest?.('a[data-page]');
    if (link) link.href = localPath(link.dataset.page);
  };
  ['pointerdown', 'focusin', 'click'].forEach(type => root.addEventListener(type, set, true));
}
