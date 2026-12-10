/* Live content from the admin dashboard (/admin).
 *
 * Loads /api/public once per page: published projects, edited page text,
 * Behind the Tile markers and the homepage before & after. The page's own
 * scripts wait for it through SS_LIVE.ready(fn), so they render the newest
 * content. If the site is opened from a folder, or the request fails or is
 * slow, the pages fall back to what is built into the site files.
 *
 * Editable text: any element with data-edit="<page>/<n>". Saved text may use
 * *word* for italics and line breaks; nothing else is turned into HTML.
 */
(function () {
  "use strict";
  var queue = [];
  var done = false;
  var live = (window.SS_LIVE = {
    data: null,
    preview: false,
    ready: function (fn) {
      if (done) run(fn);
      else queue.push(fn);
    },
  });

  function run(fn) {
    try {
      fn();
    } catch (err) {
      if (window.console) console.error(err);
    }
  }

  /* Text -> safe DOM: escape everything, then *italic* and line breaks. */
  function setRich(el, value) {
    while (el.firstChild) el.removeChild(el.firstChild);
    String(value).split("\n").forEach(function (line, i) {
      if (i) el.appendChild(document.createElement("br"));
      line.split(/(\*[^*\n]+\*)/).forEach(function (part) {
        if (!part) return;
        if (/^\*[^*]+\*$/.test(part)) {
          var em = document.createElement("em");
          em.textContent = part.slice(1, -1);
          el.appendChild(em);
        } else {
          el.appendChild(document.createTextNode(part));
        }
      });
    });
  }
  live.setRich = setRich;

  /* ---------- theme: colors, fonts, corner roundness ---------- */
  var FALLBACK = { serif: 'Georgia, "Times New Roman", serif', sans: 'Arial, sans-serif' };
  function themeCSS(theme) {
    if (!theme) return { css: "", fonts: "" };
    var vars = [];
    Object.keys(theme.colors || {}).forEach(function (k) {
      if (/^[a-z-]+$/.test(k) && /^#[0-9a-f]{6}$/i.test(theme.colors[k])) vars.push("--color-" + k + ":" + theme.colors[k]);
    });
    var fams = [];
    var safe = function (f) { return /^[A-Za-z0-9 ]+$/.test(f || "") ? f : ""; };
    if (safe(theme.headingFont)) { vars.push('--serif:"' + theme.headingFont + '",' + FALLBACK.serif); fams.push(theme.headingFont); }
    if (safe(theme.bodyFont)) { vars.push('--sans:"' + theme.bodyFont + '",' + FALLBACK.sans); fams.push(theme.bodyFont); }
    if (theme.radius != null && isFinite(theme.radius)) vars.push("--radius:" + Number(theme.radius) + "px");
    var fonts = fams.length
      ? "https://fonts.googleapis.com/css2?" + fams.filter(function (f, i) { return fams.indexOf(f) === i; }).map(function (f) {
          return "family=" + f.replace(/ /g, "+") + ":ital,wght@0,400;0,500;0,600;1,400";
        }).join("&") + "&display=swap"
      : "";
    return { css: vars.length ? ":root{" + vars.join(";") + "}" : "", fonts: fonts };
  }
  function applyTheme(theme, remember) {
    var t = themeCSS(theme);
    var style = document.getElementById("ss-theme");
    if (!style) { style = document.createElement("style"); style.id = "ss-theme"; document.head.appendChild(style); }
    style.textContent = t.css;
    var link = document.getElementById("ss-theme-fonts");
    if (t.fonts) {
      if (!link) { link = document.createElement("link"); link.id = "ss-theme-fonts"; link.rel = "stylesheet"; document.head.appendChild(link); }
      if (link.href !== t.fonts) link.href = t.fonts;
    } else if (link) link.parentNode.removeChild(link);
    if (remember) {
      try { localStorage.setItem("ss-theme", JSON.stringify(t)); } catch (e) { /* private mode */ }
    }
  }
  live.applyTheme = applyTheme;
  live.themeCSS = themeCSS;

  /* ---------- page photos swapped in the editor ---------- */
  function applyImage(el, v) {
    if (!v) return;
    if (v.src) {
      el.removeAttribute("srcset");
      el.src = v.src;
    }
    if (v.alt) el.alt = v.alt;
    el.style.objectPosition = (v.fx == null ? 50 : v.fx) + "% " + (v.fy == null ? 50 : v.fy) + "%";
    if (v.zoom && v.zoom !== 1) {
      el.style.transform = "scale(" + v.zoom + ")";
      el.style.transformOrigin = (v.fx == null ? 50 : v.fx) + "% " + (v.fy == null ? 50 : v.fy) + "%";
      if (el.parentNode) el.parentNode.style.overflow = "hidden";
    } else {
      el.style.transform = "";
    }
  }
  live.applyImage = applyImage;

  /* ---------- free layout (computer screens; phones keep the normal flow) ---------- */
  var DESKTOP = "(min-width: 900px)";
  function colorValue(c) {
    if (!c) return "";
    return /^#[0-9a-f]{6}$/i.test(c) ? c : /^[a-z-]+$/.test(c) ? "var(--color-" + c + ")" : "";
  }
  function layoutCSS(page, pageLayout) {
    var rules = [];
    var moves = (pageLayout && pageLayout.moves) || {};
    Object.keys(moves).forEach(function (key) {
      if (!/^[a-z0-9-]+\/(i|s)?\d+$/.test(key)) return;
      var m = moves[key];
      var attr = /\/i\d+$/.test(key) ? "data-img" : /\/s\d+$/.test(key) ? "data-section" : "data-edit";
      var sel = "[" + attr + '="' + key + '"]';
      if (m.hidden) { rules.push(sel + "{display:none!important}"); return; }
      var d = [];
      if (m.dx || m.dy) d.push("translate:" + (m.dx || 0) + "px " + (m.dy || 0) + "px", "position:relative", "z-index:3");
      if (m.w) d.push("width:" + m.w + "px", "max-width:none");
      if (m.h) d.push("height:" + m.h + "px");
      if (m.h && attr === "data-img") d.push("object-fit:cover");
      if (d.length) rules.push(sel + "{" + d.join(";") + "}");
    });
    return rules.length ? "@media " + DESKTOP + "{" + rules.join("") + "}" : "";
  }
  function buildAdded(a) {
    var el;
    if (a.type === "image") {
      el = document.createElement("img");
      el.src = a.src || ("/api/media/" + a.media);
      el.alt = a.alt || "";
      el.loading = "lazy";
      el.style.objectFit = "cover";
      el.style.objectPosition = a.fx + "% " + a.fy + "%";
      if (a.zoom && a.zoom !== 1) { el.style.transform = "scale(" + a.zoom + ")"; el.style.transformOrigin = a.fx + "% " + a.fy + "%"; }
      var wrap = document.createElement("div");
      wrap.appendChild(el);
      wrap.style.overflow = "hidden";
      if (a.style && a.style.radius) wrap.style.borderRadius = a.style.radius + "px";
      el = wrap;
    } else {
      el = document.createElement("div");
      setRich(el, a.text);
      var st = a.style || {};
      el.style.fontSize = (st.size || 18) + "px";
      el.style.lineHeight = st.size > 30 ? "1.15" : "1.5";
      el.style.fontFamily = st.font === "heading" ? "var(--serif)" : "var(--sans)";
      el.style.fontWeight = st.bold ? "600" : "400";
      el.style.fontStyle = st.italic ? "italic" : "normal";
      el.style.textAlign = st.align || "left";
      if (colorValue(st.color)) el.style.color = colorValue(st.color);
      if (colorValue(st.bg)) { el.style.background = colorValue(st.bg); el.style.padding = "12px 16px"; }
      if (st.radius) el.style.borderRadius = st.radius + "px";
    }
    el.className = "ss-added ss-added-" + a.type;
    el.setAttribute("data-added", a.id);
    el.style.setProperty("--x", a.x + "%");
    el.style.setProperty("--y", a.y + "px");
    el.style.setProperty("--w", a.w + "%");
    if (a.h) el.style.setProperty("--h", a.h + "px");
    return el;
  }
  function applyLayout(page, pageLayout) {
    var style = document.getElementById("ss-layout");
    if (!style) { style = document.createElement("style"); style.id = "ss-layout"; document.head.appendChild(style); }
    style.textContent =
      ".ss-added{box-sizing:border-box;margin:14px 0;max-width:100%}" +
      ".ss-added-image img{display:block;width:100%;height:auto}" +
      "@media " + DESKTOP + "{[data-section]{position:relative}" +
      ".ss-added{position:absolute;left:var(--x);top:var(--y);width:var(--w);margin:0;z-index:4}" +
      ".ss-added-image{height:var(--h,auto)}.ss-added-image img{height:100%}}" +
      "@media not all and " + DESKTOP + "{.ss-added{width:auto!important}.ss-added-image{height:auto!important}}" +
      layoutCSS(page, pageLayout);
    Array.prototype.forEach.call(document.querySelectorAll("[data-added]"), function (n) { n.parentNode.removeChild(n); });
    var added = ((pageLayout && pageLayout.added) || []).slice().sort(function (a, b) { return a.y - b.y; });
    added.forEach(function (a) {
      var sec = document.querySelector('[data-section="' + a.section + '"]');
      if (!sec) return;
      /* On phones the new item sits in the normal flow at the end of its section. */
      var host = sec.querySelector(".container") || sec;
      host.appendChild(buildAdded(a));
    });
  }
  live.applyLayout = applyLayout;
  live.pageName = function () {
    var f = location.pathname.split("/").pop().replace(/\.html$/, "");
    return f || "index";
  };

  function apply(data) {
    if (!data) return;
    if (data.theme !== undefined) applyTheme(data.theme, true);
    var imgs = data.images || {};
    Array.prototype.forEach.call(document.querySelectorAll("[data-img]"), function (el) {
      applyImage(el, imgs[el.getAttribute("data-img")]);
    });
    var page = live.pageName();
    if (data.layout && data.layout[page]) applyLayout(page, data.layout[page]);
    if (Array.isArray(data.projects)) window.SS_PROJECTS = data.projects;
    if (Array.isArray(data.craft) && data.craft.length) window.SS_CRAFT = data.craft;

    var text = data.text || {};
    Array.prototype.forEach.call(document.querySelectorAll("[data-edit]"), function (el) {
      var key = el.getAttribute("data-edit");
      if (Object.prototype.hasOwnProperty.call(text, key)) setRich(el, text[key]);
    });

    var home = data.home;
    var ba = home && document.querySelector("[data-ba][data-home-ba]");
    if (ba) {
      var before = ba.querySelector(".ba-before");
      var after = ba.querySelector(".ba-after");
      if (before && after) {
        before.src = home.before;
        before.alt = home.beforeAlt;
        after.src = home.after;
        after.alt = home.afterAlt;
        before.removeAttribute("width");
        before.removeAttribute("height");
        after.removeAttribute("width");
        after.removeAttribute("height");
      }
    }
  }

  function finish(data) {
    if (done) return;
    live.data = data || null;
    apply(live.data);
    done = true;
    queue.splice(0).forEach(run);
  }

  var domReady = new Promise(function (resolve) {
    if (document.readyState !== "loading") resolve();
    else document.addEventListener("DOMContentLoaded", resolve);
  });

  /* Opened straight from a folder: there is no server to ask. */
  if (location.protocol === "file:" || !window.fetch) {
    domReady.then(function () { finish(null); });
    return;
  }

  /* project.html?id=…&preview=1 from the dashboard shows drafts too. */
  var params = new URLSearchParams(location.search);
  live.preview = params.get("preview") === "1" || params.get("edit") === "1";
  live.editing = params.get("edit") === "1";
  var url = live.preview ? "/api/admin/data" : "/api/public";

  var request = fetch(url, { credentials: "same-origin" })
    .then(function (r) {
      if (!r.ok) throw new Error("status " + r.status);
      return r.json();
    })
    .then(function (d) {
      if (live.preview) {
        return {
          projects: d.preview, text: (d.text && d.text.text) || {}, craft: null, home: d.home,
          images: d.publicImages || {}, theme: d.theme ? d.theme.theme : null, layout: d.publicLayout || {},
        };
      }
      return d;
    })
    .catch(function () { return null; });
  var timeout = new Promise(function (resolve) { setTimeout(function () { resolve(null); }, 3000); });

  Promise.all([Promise.race([request, timeout]), domReady]).then(function (r) {
    finish(r[0]);
    /* Inside the dashboard's page editor, load the editing tools. */
    if (live.editing && window.parent !== window && r[0]) {
      var s = document.createElement("script");
      s.src = "/admin/editor.js?v=1";
      document.body.appendChild(s);
    }
  });
})();
