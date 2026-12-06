/* Frisch halten, nur in der Home-Bildschirm-App (iOS/Android ohne Browserleiste).
   1. Kehrt man nach mindestens 30 Sekunden zurück, prüft die Seite leise per HEAD, ob es eine
      neue Fassung gibt (ETag/Last-Modified), und lädt dann neu.
   2. Ganz oben nach unten ziehen lädt neu, wie in einer normalen App. Eigene Gesten der Seite
      (Diagramme, Regler, Felder, scrollende Bereiche) haben Vorrang.
   Im normalen Browser tut die Datei nichts. Kein Tracking, nur Anfragen an die eigene Seite. */
(function () {
  "use strict";
  var SCHWELLE = 80, WEG_MS = 30000;

  function istApp(win) {
    return win.navigator.standalone === true ||
      !!(win.matchMedia && win.matchMedia("(display-mode: standalone)").matches);
  }
  function zugWeg(dy) { return dy * 0.55; }
  function bereit(px) { return px >= SCHWELLE; }
  function sperrig(el) {
    /* Diagramme, Felder und markierte Bereiche behalten ihre eigene Geste;
       ebenso jeder Bereich, der selbst scrollt oder scrollbar ist. */
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
      var tag = n.tagName;
      if (tag === "CANVAS" || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "IFRAME" || tag === "SVG" || tag === "svg") return true;
      if (n.hasAttribute && n.hasAttribute("data-keinzug")) return true;
      if (n.scrollTop > 0 || n.scrollLeft > 0) return true;
    }
    return false;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { istApp: istApp, zugWeg: zugWeg, bereit: bereit, sperrig: sperrig, SCHWELLE: SCHWELLE, WEG_MS: WEG_MS };
  }
  if (typeof window === "undefined" || !istApp(window)) return;

  var de = (document.documentElement.lang || "de").indexOf("de") === 0;
  var stand = null, weg = 0;
  var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function kennung() {
    return fetch(location.pathname, { method: "HEAD", cache: "no-store" }).then(function (r) {
      return r.ok ? (r.headers.get("etag") || r.headers.get("last-modified") || "") : null;
    }).catch(function () { return null; });
  }
  kennung().then(function (k) { stand = k; });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { weg = Date.now(); return; }
    if (!weg || Date.now() - weg < WEG_MS) return;
    kennung().then(function (k) {
      if (k && stand && k !== stand) location.reload();
      else if (k) stand = k;
    });
  });

  var y0 = null, zug = 0;
  var kreis = document.createElement("div");
  kreis.className = "frisch";
  kreis.setAttribute("role", "status");
  kreis.setAttribute("aria-live", "polite");
  kreis.innerHTML = '<span class="frisch-ring" aria-hidden="true"></span><span class="frisch-text"></span>';
  var text = kreis.querySelector(".frisch-text");
  var css = document.createElement("link");
  css.rel = "stylesheet"; css.href = "frisch.css";
  document.head.appendChild(css);
  document.body.appendChild(kreis);

  function zeigen(px) {
    kreis.style.setProperty("--zug", Math.min(px, SCHWELLE * 1.4) + "px");
    kreis.classList.toggle("bereit", bereit(px));
    text.textContent = bereit(px) ? (de ? "Loslassen zum Aktualisieren" : "Release to refresh")
                                  : (de ? "Zum Aktualisieren ziehen" : "Pull to refresh");
  }

  document.addEventListener("touchstart", function (e) {
    if (window.scrollY > 0 || e.touches.length !== 1 || sperrig(e.target)) { y0 = null; return; }
    y0 = e.touches[0].clientY; zug = 0;
  }, { passive: true });

  document.addEventListener("touchmove", function (e) {
    if (y0 === null) return;
    if (e.touches.length !== 1) { y0 = null; kreis.classList.remove("sichtbar", "bereit"); return; }
    zug = zugWeg(e.touches[0].clientY - y0);
    if (zug <= 4 || window.scrollY > 0) { kreis.classList.remove("sichtbar"); return; }
    kreis.classList.add("sichtbar");
    zeigen(zug);
  }, { passive: true });

  document.addEventListener("touchcancel", function () {
    y0 = null; zug = 0; kreis.classList.remove("sichtbar", "bereit");
  }, { passive: true });

  document.addEventListener("touchend", function () {
    if (y0 === null) return;
    y0 = null;
    if (bereit(zug)) {
      kreis.classList.add("laedt");
      text.textContent = de ? "Wird aktualisiert …" : "Refreshing …";
      setTimeout(function () { location.reload(); }, still ? 0 : 150);
    } else {
      kreis.classList.remove("sichtbar", "bereit");
    }
    zug = 0;
  }, { passive: true });
})();
