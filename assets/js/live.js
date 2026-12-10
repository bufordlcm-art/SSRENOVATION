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
  function elStyleCSS(sel, isSection, st) {
    var d = [], kids = [];
    var c = colorValue(st.color), bg = colorValue(st.bg);
    if (c) { d.push("color:" + c + "!important"); if (isSection) kids.push(sel + " :is(h1,h2,h3,h4,p,li,dt,dd,.label,.section-title,blockquote,figcaption,span:not(.btn *)){color:" + c + "!important}"); }
    if (bg) d.push("background:" + bg + "!important", isSection ? "" : "padding:.15em .4em");
    if (st.size) d.push("font-size:min(" + st.size + "px," + Math.max(16, st.size * 0.55).toFixed(0) + "px + 3vw)!important", "line-height:" + (st.size > 30 ? "1.15" : "1.5") + "!important");
    if (st.align) d.push("text-align:" + st.align + "!important");
    if (st.weight) d.push("font-weight:" + (st.weight === "bold" ? "600" : "400") + "!important");
    if (st.italic) d.push("font-style:" + st.italic + "!important");
    if (st.font) d.push("font-family:var(" + (st.font === "heading" ? "--serif" : "--sans") + ")!important");
    if (st.padTop != null) d.push("padding-top:" + st.padTop + "px!important");
    if (st.padBottom != null) d.push("padding-bottom:" + st.padBottom + "px!important");
    if (st.radius != null) d.push("border-radius:" + st.radius + "px!important");
    d = d.filter(Boolean);
    return (d.length ? sel + "{" + d.join(";") + "}" : "") + kids.join("");
  }
  function attrFor(key) { return /\/i\d+$/.test(key) ? "data-img" : /\/s\d+$/.test(key) ? "data-section" : /\/e\d+$/.test(key) ? "data-el" : "data-edit"; }
  live.attrFor = attrFor;
  function layoutCSS(page, pageLayout) {
    var rules = [], always = [];
    var moves = (pageLayout && pageLayout.moves) || {};
    Object.keys(moves).forEach(function (key) {
      if (!/^[a-z0-9-]+\/(i|s|e)?\d+$/.test(key)) return;
      var m = moves[key];
      var attr = attrFor(key);
      var sel = "[" + attr + '="' + key + '"]';
      if (m.hidden) { always.push(sel + "{display:none!important}"); return; }
      if (m.style) always.push(elStyleCSS(sel, attr === "data-section", m.style));
      var d = [];
      if (m.dx || m.dy) d.push("translate:" + (m.dx || 0) + "px " + (m.dy || 0) + "px", "position:relative", "z-index:3");
      if (m.w) d.push("width:" + m.w + "px", "max-width:none");
      if (m.h) d.push("height:" + m.h + "px");
      if (m.h && attr === "data-img") d.push("object-fit:cover");
      if (d.length) rules.push(sel + "{" + d.join(";") + "}");
    });
    return always.join("") + (rules.length ? "@media " + DESKTOP + "{" + rules.join("") + "}" : "");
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
  /* Link targets changed in the editor. Phone links are never touched. */
  function applyLinks(pageLayout) {
    var moves = (pageLayout && pageLayout.moves) || {};
    Array.prototype.forEach.call(document.querySelectorAll("a[data-orig-href]"), function (a) { a.setAttribute("href", a.getAttribute("data-orig-href")); });
    Object.keys(moves).forEach(function (key) {
      if (!moves[key].href || !/^data-(edit|el)$/.test(attrFor(key))) return;
      var el = document.querySelector("[" + attrFor(key) + '="' + key + '"]');
      var a = el && el.closest("a");
      if (!a || /^(tel|sms):/i.test(a.getAttribute("href") || "") || /^\s*javascript:/i.test(moves[key].href)) return;
      if (!a.hasAttribute("data-orig-href")) a.setAttribute("data-orig-href", a.getAttribute("href") || "");
      a.setAttribute("href", moves[key].href);
      if (/^https?:/i.test(moves[key].href)) { a.target = "_blank"; a.rel = "noopener"; }
    });
  }
  /* Icons, form placeholders, choices and required fields. */
  var P = 'fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"';
  var ICONS = {
    "arrow-ne": '<path d="M4 12 12 4M5.5 4H12v6.5"/>',
    "arrow-right": '<path d="M2.5 8h11M9 3.5 13.5 8 9 12.5"/>',
    "arrow-left": '<path d="M13.5 8h-11M7 3.5 2.5 8 7 12.5"/>',
    "arrow-down": '<path d="M8 2.5v11M3.5 9 8 13.5 12.5 9"/>',
    check: '<path d="M2.5 8.5 6.5 12.5 13.5 4"/>',
    star: '<path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z"/>',
    phone: '<path d="M3.2 2.4h2.3l1.1 2.9-1.5 1.1a8.4 8.4 0 0 0 4.5 4.5l1.1-1.5 2.9 1.1v2.3c0 .8-.6 1.4-1.4 1.4A11.1 11.1 0 0 1 1.8 3.8c0-.8.6-1.4 1.4-1.4Z"/>',
    mail: '<rect x="1.8" y="3.3" width="12.4" height="9.4" rx="1.3"/><path d="m2.3 4 5.7 4.6L13.7 4"/>',
    pin: '<path d="M8 14.5s4.8-4.4 4.8-8a4.8 4.8 0 1 0-9.6 0c0 3.6 4.8 8 4.8 8Z"/><circle cx="8" cy="6.5" r="1.7"/>',
    clock: '<circle cx="8" cy="8" r="6.2"/><path d="M8 4.5V8l2.4 1.6"/>',
    plus: '<path d="M8 2.5v11M2.5 8h11"/>',
    home: '<path d="M2 7.2 8 2.3l6 4.9M3.6 6v7.7h8.8V6"/>',
    diamond: '<path d="M8 1.2 14.8 8 8 14.8 1.2 8Z"/><path d="M8 4.3 11.7 8 8 11.7 4.3 8Z" fill="currentColor"/>',
    camera: '<rect x="1.8" y="4.2" width="12.4" height="9" rx="1.3"/><path d="M5.5 4.2 6.6 2.5h2.8l1.1 1.7"/><circle cx="8" cy="8.7" r="2.4"/>',
    chat: '<path d="M2.2 3.2h11.6v7.4H7l-3.3 2.6v-2.6H2.2z"/>',
  };
  live.ICONS = ICONS;
  function iconSVG(name, old) {
    var w = (old && old.getAttribute && old.getAttribute("width")) || "", hgt = (old && old.getAttribute && old.getAttribute("height")) || "";
    return '<svg viewBox="0 0 16 16" ' + (w ? 'width="' + w + '" ' : "") + (hgt ? 'height="' + hgt + '" ' : "") + P + ' aria-hidden="true" style="width:100%;height:100%;max-width:1.4em;max-height:1.4em">' + ICONS[name] + "</svg>";
  }
  function applyElements(pageLayout) {
    var moves = (pageLayout && pageLayout.moves) || {};
    /* put back the originals first, so taking a change away shows the original again */
    Array.prototype.forEach.call(document.querySelectorAll("[data-orig-icon]"), function (n) { n.innerHTML = n.getAttribute("data-orig-icon"); n.removeAttribute("data-orig-icon"); });
    Array.prototype.forEach.call(document.querySelectorAll("[data-orig-svg]"), function (span) {
      var w = document.createElement("div"); w.innerHTML = span.getAttribute("data-orig-svg");
      span.parentNode.replaceChild(w.firstChild, span);
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-orig-ph]"), function (n) { n.setAttribute("placeholder", n.getAttribute("data-orig-ph")); n.removeAttribute("data-orig-ph"); });
    Array.prototype.forEach.call(document.querySelectorAll("[data-orig-opts]"), function (n) { n.innerHTML = n.getAttribute("data-orig-opts"); n.removeAttribute("data-orig-opts"); });
    Array.prototype.forEach.call(document.querySelectorAll("[data-orig-req]"), function (n) { n.required = n.getAttribute("data-orig-req") === "1"; n.removeAttribute("data-orig-req"); });
    Array.prototype.forEach.call(document.querySelectorAll(".req[data-req-hidden]"), function (n) { n.style.display = ""; n.removeAttribute("data-req-hidden"); });
    Object.keys(moves).forEach(function (key) {
      var m = moves[key];
      var el = document.querySelector("[" + attrFor(key) + '="' + key + '"]');
      if (!el) return;
      if (m.icon && ICONS[m.icon]) {
        if (el.tagName.toLowerCase() === "svg") {
          /* a bare icon: swap it for a holder that keeps its key */
          var span = document.createElement("span");
          span.style.display = "inline-flex";
          span.style.width = (el.getAttribute("width") || 24) + "px";
          span.style.height = (el.getAttribute("height") || 24) + "px";
          span.setAttribute("data-el", key);
          span.setAttribute("data-orig-svg", el.outerHTML);
          span.innerHTML = iconSVG(m.icon, null);
          el.parentNode.replaceChild(span, el);
        } else {
          el.setAttribute("data-orig-icon", el.innerHTML);
          el.innerHTML = iconSVG(m.icon, el.querySelector("svg"));
        }
      }
      var field = el.matches("input,textarea") ? el : el.querySelector("input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]),textarea");
      if (m.ph && field) { field.setAttribute("data-orig-ph", field.getAttribute("placeholder") || ""); field.setAttribute("placeholder", m.ph); }
      var select = el.matches("select") ? el : el.querySelector("select");
      if (m.options && select) {
        select.setAttribute("data-orig-opts", select.innerHTML);
        select.innerHTML = "";
        m.options.forEach(function (o, i) { var op = document.createElement("option"); op.textContent = o; op.value = i === 0 && /^not sure/i.test(o) ? "" : o; select.appendChild(op); });
      }
      if (m.req !== undefined || m.hidden) {
        Array.prototype.forEach.call(el.querySelectorAll("input:not([type=hidden]),select,textarea"), function (inp) {
          if (inp.type === "checkbox" && inp.name === "services") return;
          if (!inp.hasAttribute("data-orig-req")) inp.setAttribute("data-orig-req", inp.required ? "1" : "0");
          inp.required = m.hidden ? false : !!m.req;
        });
        var star = el.querySelector(".req");
        if (star && (m.hidden || m.req === false)) { star.style.display = "none"; star.setAttribute("data-req-hidden", ""); }
      }
    });
  }
  /* Extra questions added to the estimate form in the dashboard. */
  function renderQuestions(pageLayout) {
    var form = document.querySelector("form[data-estimate-form]");
    if (!form) return;
    var old = form.querySelector("[data-q-set]");
    if (old) old.parentNode.removeChild(old);
    var qs = (pageLayout && pageLayout.questions) || [];
    if (!qs.length) return;
    var set = document.createElement("fieldset");
    set.className = "form-section";
    set.setAttribute("data-q-set", "");
    var legend = document.createElement("legend");
    legend.setAttribute("data-edit", "contact/9001");
    legend.textContent = "A few more questions";
    set.appendChild(legend);
    var grid = document.createElement("div");
    grid.className = "form-grid";
    set.appendChild(grid);
    qs.forEach(function (q) {
      var wrap = document.createElement("div");
      wrap.className = "field" + (q.type === "long" || q.type === "yesno" ? " span-2" : "");
      wrap.setAttribute("data-q-wrap", q.id);
      var id = "q-" + q.id, input;
      var label = document.createElement("label");
      label.htmlFor = id;
      label.textContent = q.label;
      if (q.required) { var r = document.createElement("span"); r.className = "req"; r.textContent = " *"; label.appendChild(r); }
      if (q.type === "long") { input = document.createElement("textarea"); }
      else if (q.type === "choice") {
        input = document.createElement("select");
        var first = document.createElement("option"); first.value = ""; first.textContent = "Choose one"; input.appendChild(first);
        q.options.forEach(function (o) { var op = document.createElement("option"); op.textContent = o; op.value = o; input.appendChild(op); });
      } else if (q.type === "yesno") {
        input = document.createElement("input"); input.type = "checkbox";
        label.className = "consent";
        label.textContent = "";
        label.appendChild(input);
        var sp = document.createElement("span"); sp.textContent = q.label; label.appendChild(sp);
      } else { input = document.createElement("input"); input.type = "text"; }
      input.id = id;
      input.setAttribute("data-q", q.id);
      input.setAttribute("data-q-label", q.label);
      if (q.required) input.required = true;
      if (q.type === "yesno") wrap.appendChild(label);
      else { wrap.appendChild(label); wrap.appendChild(input); }
      grid.appendChild(wrap);
    });
    var photos = form.querySelector("[data-photo-input]");
    var before = (photos && photos.closest("fieldset")) || form.querySelector(".consent") || form.querySelector("[data-submit]");
    form.insertBefore(set, before);
  }
  /* Header and footer changes are shared by every page (stored as page "site"). */
  function withSite(pageLayout, siteLayout) {
    var pl = pageLayout || { moves: {}, added: [] };
    if (!siteLayout) return pl;
    return { moves: Object.assign({}, siteLayout.moves || {}, pl.moves || {}), added: pl.added || [], meta: pl.meta || null, questions: pl.questions || [] };
  }
  live.withSite = withSite;
  function applyLayout(page, pageLayout) {
    var style = document.getElementById("ss-layout");
    if (!style) { style = document.createElement("style"); style.id = "ss-layout"; document.head.appendChild(style); }
    style.textContent =
      ".ss-added{box-sizing:border-box;margin:14px 0;max-width:100%}" +
      ".ss-added-image img{display:block;width:100%;height:auto}" +
      "@media " + DESKTOP + "{[data-section]:not(.site-header){position:relative}" +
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
    applyLinks(pageLayout);
    applyElements(pageLayout);
    renderQuestions(pageLayout);
    var meta = pageLayout && pageLayout.meta;
    if (meta && meta.title) document.title = meta.title;
    if (meta && meta.description) { var md = document.querySelector('meta[name="description"]'); if (md) md.setAttribute("content", meta.description); }
  }
  live.applyLayout = applyLayout;
  live.pageName = function () {
    var m = location.pathname.match(/^\/p\/([a-z0-9-]+)\/?$/);
    if (m) return "p-" + m[1];
    var f = location.pathname.split("/").pop().replace(/\.html$/, "");
    if (f === "page") {
      var q = new URLSearchParams(location.search).get("p");
      if (q && /^[a-z0-9-]+$/.test(q)) return "p-" + q;
    }
    return f || "index";
  };

  /* ---------- pages added in the dashboard ---------- */
  var ICO = '<span class="ico" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3 9 9 3M4 3h5v5"/></svg></span>';
  var PHONE = '<a class="cta-phone" href="tel:+15412208617"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M3.2 2.4h2.3l1.1 2.9-1.5 1.1a8.4 8.4 0 0 0 4.5 4.5l1.1-1.5 2.9 1.1v2.3c0 .8-.6 1.4-1.4 1.4A11.1 11.1 0 0 1 1.8 3.8c0-.8.6-1.4 1.4-1.4Z"/></svg> Or call (541) 220-8617</a>';
  var IMG = '<img src="images/_placeholder.svg" alt="" width="1200" height="900" loading="lazy" data-placeholder data-img="{i}">';
  var SECTIONS = {
    head: ['<section class="page-head" data-section="{s}"><div class="container"><span class="label" data-edit="{1}"></span><h1 data-edit="{2}"></h1><p data-edit="{3}"></p></div></section>',
      { 1: "New page", 2: "{title}", 3: "A short introduction for this page. Double-click to write your own." }],
    text: ['<section class="section" data-section="{s}"><div class="container" style="max-width:820px"><span class="label" data-edit="{1}"></span><h2 class="section-title" style="margin-top:14px" data-edit="{2}"></h2><p data-edit="{3}" style="margin-top:18px"></p><p data-edit="{4}" style="margin-top:14px"></p></div></section>',
      { 1: "Label", 2: "A heading for this part", 3: "Write a paragraph here.", 4: "And another one here, or hide it." }],
    split: ['<section class="section" data-section="{s}"><div class="container split"><div class="split-copy"><span class="label" data-edit="{1}"></span><h2 class="section-title" style="margin-top:14px" data-edit="{2}"></h2><p data-edit="{3}"></p><p style="margin-top:22px"><a class="btn btn-primary" href="contact.html"><span data-edit="{5}"></span> ' + ICO + '</a></p></div><div class="split-media">' + IMG + '</div></div></section>',
      { 1: "Label", 2: "Words on one side, a photo on the other", 3: "Write about this photo here. Drag a photo from the left onto the picture to swap it.", 5: "Request a Free Estimate" }],
    photo: ['<section class="section" data-section="{s}"><div class="container"><figure style="margin:0">' + IMG.replace("<img ", '<img style="width:100%;height:auto;border-radius:var(--radius)" ') + '<figcaption data-edit="{1}" style="margin-top:12px;color:var(--color-text-secondary)"></figcaption></figure></div></section>',
      { 1: "A caption for the photo." }],
    cards: ['<section class="section" data-section="{s}"><div class="container"><div class="section-head"><div><span class="label" data-edit="{1}"></span><h2 class="section-title" style="margin-top:14px" data-edit="{2}"></h2></div></div><div class="values">' +
      [3, 5, 7].map(function (k, i) { return '<article class="value"><span class="n" data-edit="{' + (9 + i) + '}"></span><h3 data-edit="{' + k + '}"></h3><p data-edit="{' + (k + 1) + '}"></p></article>'; }).join("") + "</div></div></section>",
      { 1: "Label", 2: "Three points side by side", 3: "First point", 4: "A sentence or two about it.", 5: "Second point", 6: "A sentence or two about it.", 7: "Third point", 8: "A sentence or two about it.", 9: "01", 10: "02", 11: "03" }],
    cta: ['<section class="cta-band" data-section="{s}"><div class="container"><div class="cta"><div><span class="label" data-edit="{1}"></span><h2 data-edit="{2}"></h2></div><div class="cta-actions"><a class="btn btn-light" href="contact.html"><span data-edit="{3}"></span> ' + ICO + "</a>" + PHONE + "</div></div></div></section>",
      { 1: "Free estimates", 2: "Ready when you are. *Let's talk.*", 3: "Request an estimate" }],
    blank: ['<section class="section" data-section="{s}" style="min-height:360px"><div class="container"></div></section>', {}],
  };
  SECTIONS["split-rev"] = [SECTIONS.split[0].replace('<div class="container split">', '<div class="container split split-rev">'), SECTIONS.split[1]];
  live.customDefaults = {};
  function renderCustomPage(pages, page) {
    var main = document.getElementById("main");
    if (!main || !main.hasAttribute("data-custom")) return;
    var slug = page.slice(2);
    var p = pages.filter(function (x) { return x.slug === slug; })[0];
    main.innerHTML = "";
    if (!p) {
      main.innerHTML = '<section class="page-head"><div class="container"><h1>Page not found</h1><p>This page isn\'t available. <a href="index.html">Go to the home page</a>.</p></div></section>';
      var m = document.createElement("meta"); m.name = "robots"; m.content = "noindex"; document.head.appendChild(m);
      return;
    }
    var suffix = document.title.indexOf("|") > -1 ? document.title.slice(document.title.indexOf("|")) : "";
    document.title = p.title + (suffix ? " " + suffix : "");
    var md = document.querySelector('meta[name="description"]');
    if (md && p.description) md.setAttribute("content", p.description);
    if (p.draft) { var r = document.createElement("meta"); r.name = "robots"; r.content = "noindex"; document.head.appendChild(r); }
    /* <base href="/"> would send in-page links to the home page. */
    Array.prototype.forEach.call(document.querySelectorAll('a[href^="#"]'), function (a) { a.setAttribute("href", location.pathname + location.search + a.getAttribute("href")); });
    p.sections.forEach(function (sec) {
      var t = SECTIONS[sec.kind] || SECTIONS.text;
      var base = sec.id * 20;
      var html = t[0].replace(/\{s\}/g, page + "/s" + sec.id).replace(/\{i\}/g, page + "/i" + sec.id).replace(/\{(\d+)\}/g, function (_, k) { return page + "/" + (base + Number(k)); });
      var wrap = document.createElement("div");
      wrap.innerHTML = html;
      var el = wrap.firstChild;
      if (sec.alt && el.classList.contains("section")) el.classList.add("section-alt");
      Object.keys(t[1]).forEach(function (k) {
        var key = page + "/" + (base + Number(k));
        var v = t[1][k] === "{title}" ? p.title : t[1][k];
        live.customDefaults[key] = v;
        var n = el.querySelector('[data-edit="' + key + '"]');
        if (n) setRich(n, v);
      });
      main.appendChild(el);
    });
  }
  function addMenuLinks(pages, page) {
    var here = /^p-/.test(page) ? page.slice(2) : "";
    var nav = document.getElementById("nav");
    var foot = document.querySelector(".site-footer .footer-links");
    Array.prototype.forEach.call(document.querySelectorAll("[data-page-link]"), function (n) { n.parentNode.removeChild(n); });
    pages.forEach(function (p) {
      [[nav, p.menu], [foot, p.footer]].forEach(function (pair) {
        if (!pair[0] || !pair[1]) return;
        var a = document.createElement("a");
        a.href = "p/" + p.slug;
        a.textContent = p.title;
        a.setAttribute("data-page-link", p.slug);
        if (p.slug === here && pair[0] === nav) a.setAttribute("aria-current", "page");
        var contact = pair[0] === nav ? pair[0].querySelector('a[href="contact.html"]') : null;
        pair[0].insertBefore(a, contact);
      });
    });
  }

  /* Business phone number set in the dashboard (Colors & fonts). */
  var ORIG_PHONE = /\(541\)\s*220-8617/g;
  function phoneParts(display) {
    var d = String(display || "").replace(/\D/g, "");
    if (d.length < 10) return null;
    var intl = d.length === 10 ? "1" + d : d;
    var local = intl.slice(-10);
    return { display: display, tel: "+" + intl, ld: "+" + intl.slice(0, intl.length - 10) + "-" + local.slice(0, 3) + "-" + local.slice(3, 6) + "-" + local.slice(6) };
  }
  function swapPhone(root) {
    var p = live.phone;
    if (!p) return;
    var walker = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT);
    var n;
    while ((n = walker.nextNode())) if (ORIG_PHONE.test(n.nodeValue)) { ORIG_PHONE.lastIndex = 0; n.nodeValue = n.nodeValue.replace(ORIG_PHONE, p.display); }
    Array.prototype.forEach.call(document.querySelectorAll('a[href^="tel:"],a[href^="sms:"]'), function (a) {
      a.setAttribute("href", a.getAttribute("href").replace(/\+?15412208617/, p.tel));
    });
    Array.prototype.forEach.call(document.querySelectorAll('script[type="application/ld+json"]'), function (s) {
      s.textContent = s.textContent.replace("+1-541-220-8617", p.ld);
    });
  }
  live.swapPhone = swapPhone;
  live.phoneText = function (text) { return live.phone ? String(text).replace(ORIG_PHONE, live.phone.display) : text; };

  function apply(data) {
    if (!data) return;
    if (data.theme !== undefined) applyTheme(data.theme, true);
    live.phone = data.theme && data.theme.phone ? phoneParts(data.theme.phone) : null;
    var page = live.pageName();
    if (Array.isArray(data.pages)) { addMenuLinks(data.pages, page); if (/^p-/.test(page)) renderCustomPage(data.pages, page); }
    var imgs2 = data.images || {};
    Array.prototype.forEach.call(document.querySelectorAll("[data-img]"), function (el) {
      if (el.hasAttribute("data-placeholder") && !imgs2[el.getAttribute("data-img")] && !live.editing) {
        var box = el.closest(".split-media, figure") || el;
        box.style.display = "none";
      } else applyImage(el, imgs2[el.getAttribute("data-img")]);
    });
    if (data.layout && (data.layout[page] || data.layout.site)) applyLayout(page, withSite(data.layout[page], data.layout.site));
    if (Array.isArray(data.projects)) window.SS_PROJECTS = data.projects;
    if (Array.isArray(data.craft) && data.craft.length) window.SS_CRAFT = data.craft;

    var text = data.text || {};
    Array.prototype.forEach.call(document.querySelectorAll("[data-edit]"), function (el) {
      var key = el.getAttribute("data-edit");
      if (Object.prototype.hasOwnProperty.call(text, key)) {
        setRich(el, text[key]);
        /* a renamed choice in the estimate form sends its new name */
        var lab = el.parentNode;
        var box = lab && lab.matches && lab.matches("label.chip, label.radio") ? lab.querySelector("input") : null;
        if (box) box.value = el.textContent;
      }
    });

    /* Behind the Tile: layer and stage wording and stage photos edited in the dashboard. */
    if (window.SS_DATA) {
      var D = window.SS_DATA, has = function (k) { return Object.prototype.hasOwnProperty.call(text, k); };
      (D.layers || []).forEach(function (l, i) {
        var b = i * 3;
        if (has("btt-layers/" + (b + 1))) l.label = text["btt-layers/" + (b + 1)];
        if (has("btt-layers/" + (b + 2))) l.summary = text["btt-layers/" + (b + 2)];
        if (has("btt-layers/" + (b + 3))) l.detail = text["btt-layers/" + (b + 3)];
      });
      (D.stages || []).forEach(function (st, i) {
        var b = i * 2;
        if (has("btt-stages/" + (b + 1))) st.label = text["btt-stages/" + (b + 1)];
        if (has("btt-stages/" + (b + 2))) st.note = text["btt-stages/" + (b + 2)];
        var im = imgs2["btt-stages/i" + (i + 1)];
        if (im && im.src) { st.image = im.src; st.placeholder = false; }
      });
    }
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
    /* after the page scripts, which add the phone bar and project content */
    swapPhone(document.body);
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
          pages: (d.pages && d.pages.pages) || [],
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
      s.src = "/admin/editor.js?v=3";
      document.body.appendChild(s);
    }
  });
})();
