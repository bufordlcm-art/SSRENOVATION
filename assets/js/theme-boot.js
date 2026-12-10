/* Applies the saved site colors and fonts before the page paints, from the
   copy live.js keeps after each visit (so there is no flash of old colors). */
(function () {
  try {
    var t = JSON.parse(localStorage.getItem("ss-theme") || "null");
    if (!t) return;
    if (t.css) {
      var s = document.createElement("style");
      s.id = "ss-theme";
      s.textContent = t.css;
      document.head.appendChild(s);
    }
    if (t.fonts && /^https:\/\/fonts\.googleapis\.com\//.test(t.fonts)) {
      var l = document.createElement("link");
      l.id = "ss-theme-fonts";
      l.rel = "stylesheet";
      l.href = t.fonts;
      document.head.appendChild(l);
    }
  } catch (e) { /* storage blocked */ }
})();
