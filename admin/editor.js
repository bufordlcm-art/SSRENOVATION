/* In-page editing tools. Loaded by assets/js/live.js only when a page is
   opened inside the dashboard's "Edit pages" view (?edit=1, logged in).
   The dashboard (window.parent.SS_ADMIN) owns the content; this file lets the
   owner click, type, drag and resize right on the real page. */
(function () {
  "use strict";
  var A = window.parent && window.parent.SS_ADMIN;
  var L = window.SS_LIVE;
  if (!A || !L || window.parent.location.origin !== location.origin) return;

  var page = L.pageName();
  var ed = A.editorAttach(page, window); // { text, images, layout (this page), defaults }
  var DESK = function () { return window.matchMedia("(min-width: 900px)").matches; };

  /* ---------- look ---------- */
  var css = document.createElement("style");
  css.textContent = [
    ".reveal{opacity:1!important;transform:none!important}",
    "[data-edit],[data-img],[data-added]{cursor:pointer}",
    "[data-edit]:hover,[data-img]:hover,[data-added]:hover{outline:2px dashed #4c5535;outline-offset:3px}",
    ".ss-sel{outline:3px solid #4c5535!important;outline-offset:3px}",
    ".ss-drop{outline:4px solid #98543d!important;outline-offset:2px}",
    "[contenteditable=true]{outline:3px solid #98543d!important;cursor:text;background:rgba(255,253,249,.6)}",
    "#ss-box{position:absolute;z-index:99999;pointer-events:none;border:0}",
    "#ss-box .bar{position:absolute;left:-3px;top:-34px;display:flex;gap:4px;pointer-events:auto}",
    "#ss-box .bar button{font:600 13px/1 system-ui,sans-serif;background:#4c5535;color:#fff;border:0;border-radius:5px;padding:7px 9px;cursor:pointer}",
    "#ss-box .bar .move{cursor:move}",
    "#ss-box .rs{position:absolute;right:-9px;bottom:-9px;width:18px;height:18px;background:#4c5535;border:2px solid #fff;border-radius:4px;cursor:nwse-resize;pointer-events:auto}",
    ".ss-hidden-preview{display:block!important;opacity:.35!important;outline:2px dashed #98543d!important}",
  ].join("");
  document.head.appendChild(css);

  /* Links and forms do nothing while editing. */
  document.addEventListener("click", function (e) {
    var a = e.target.closest("a, button, summary, input[type=submit]");
    if (a && !e.target.closest("#ss-box")) e.preventDefault();
  }, true);
  document.addEventListener("submit", function (e) { e.preventDefault(); }, true);
  /* FAQ answers open so their text can be edited. */
  document.querySelectorAll("details").forEach(function (d) { d.open = true; });

  /* ---------- helpers ---------- */
  function keyOf(el) {
    if (el.hasAttribute("data-edit")) return { kind: "text", key: el.getAttribute("data-edit") };
    if (el.hasAttribute("data-img")) return { kind: "image", key: el.getAttribute("data-img") };
    if (el.hasAttribute("data-added")) return { kind: "added", key: el.getAttribute("data-added") };
    return null;
  }
  function addedById(id) { return ed.layout.added.filter(function (a) { return a.id === id; })[0]; }
  function sectionOf(el) { return el.closest("[data-section]"); }
  function moveOf(key) { return ed.layout.moves[key] || (ed.layout.moves[key] = { dx: 0, dy: 0, w: 0, h: 0, hidden: false }); }
  function relayout() {
    L.applyLayout(page, A.publicLayoutFor(page));
    if (sel && sel.kind === "added") sel.el = document.querySelector('[data-added="' + sel.key + '"]');
    if (sel && sel.el) sel.el.classList.add("ss-sel");
    placeBox();
  }
  function toStars(el) {
    var out = "";
    el.childNodes.forEach(function (n) {
      if (n.nodeType === 3) out += n.textContent;
      else if (n.nodeName === "BR") out += "\n";
      else if (n.nodeName === "DIV" || n.nodeName === "P") out += (out ? "\n" : "") + toStars(n);
      else if (n.nodeName === "EM" || n.nodeName === "I") out += "*" + n.textContent + "*";
      else out += n.textContent;
    });
    return out.replace(/ /g, " ").replace(/[ \t]+\n/g, "\n").trim();
  }

  /* ---------- selection + box with move / resize ---------- */
  var sel = null;
  var box = document.createElement("div");
  box.id = "ss-box";
  box.innerHTML = '<div class="bar"><button type="button" class="move" title="Drag to move (computer layout)">✥ Move</button><button type="button" class="edit">✎ Edit text</button></div><div class="rs" title="Drag to resize"></div>';
  box.hidden = true;
  document.body.appendChild(box);
  var editBtn = box.querySelector(".edit");

  function placeBox() {
    if (!sel || !sel.el || !document.contains(sel.el)) { box.hidden = true; return; }
    var r = sel.el.getBoundingClientRect();
    box.hidden = false;
    box.style.left = r.left + scrollX + "px";
    box.style.top = r.top + scrollY + "px";
    box.style.width = r.width + "px";
    box.style.height = r.height + "px";
    editBtn.hidden = !(sel.kind === "text" || (sel.kind === "added" && addedById(sel.key) && addedById(sel.key).type === "text"));
  }
  window.addEventListener("scroll", placeBox, { passive: true });
  window.addEventListener("resize", placeBox);

  function select(el) {
    stopEditing();
    document.querySelectorAll(".ss-sel").forEach(function (n) { n.classList.remove("ss-sel"); });
    var k = el && keyOf(el);
    sel = k ? { kind: k.kind, key: k.key, el: el } : null;
    if (sel) el.classList.add("ss-sel");
    placeBox();
    A.editorSelect(sel ? { kind: sel.kind, key: sel.key } : null);
  }
  document.addEventListener("click", function (e) {
    if (e.target.closest("#ss-box")) return;
    if (e.target.closest("[contenteditable=true]")) return;
    var el = e.target.closest("[data-edit],[data-img],[data-added]");
    select(el);
  });

  /* ---------- typing ---------- */
  var editing = null;
  function startEditing() {
    if (!sel) return;
    var el = sel.kind === "added" ? sel.el : sel.el;
    if (sel.kind === "added" && addedById(sel.key).type !== "text") return;
    if (sel.kind === "image") return;
    A.snapshot();
    editing = { el: el, sel: sel };
    el.setAttribute("contenteditable", "true");
    el.focus();
    var range = document.createRange();
    range.selectNodeContents(el);
    var s = getSelection(); s.removeAllRanges(); s.addRange(range);
    box.hidden = true;
  }
  function stopEditing() {
    if (!editing) return;
    var el = editing.el, s = editing.sel;
    el.removeAttribute("contenteditable");
    var value = toStars(el);
    if (s.kind === "text") {
      if (value) ed.text[s.key] = value; else delete ed.text[s.key];
      L.setRich(el, value || ed.defaults[s.key] || "");
    } else {
      var a = addedById(s.key);
      if (a) a.text = value || "Text";
      L.setRich(el, a ? a.text : value);
    }
    editing = null;
    A.editorChanged();
    placeBox();
  }
  editBtn.addEventListener("click", function (e) { e.preventDefault(); startEditing(); });
  document.addEventListener("dblclick", function (e) {
    var el = e.target.closest("[data-edit],[data-added]");
    if (!el) return;
    if (!sel || sel.el !== el) select(el);
    startEditing();
  });
  document.addEventListener("keydown", function (e) {
    if (editing) {
      if (e.key === "Escape") { e.preventDefault(); stopEditing(); }
      if (e.key === "Enter" && !e.shiftKey && editing.el.tagName !== "DIV" && !/^(P|LI|DD|BLOCKQUOTE)$/.test(editing.el.tagName)) { e.preventDefault(); stopEditing(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "i") { e.preventDefault(); document.execCommand("italic"); }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); A.undo(); return; }
    if (!sel) return;
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); A.removeSelected(); return; }
    var step = e.shiftKey ? 10 : 1, dx = 0, dy = 0;
    if (e.key === "ArrowLeft") dx = -step; else if (e.key === "ArrowRight") dx = step; else if (e.key === "ArrowUp") dy = -step; else if (e.key === "ArrowDown") dy = step; else return;
    e.preventDefault();
    nudge(dx, dy);
  });
  document.addEventListener("focusout", function (e) { if (editing && e.target === editing.el) stopEditing(); });

  /* ---------- move and resize ---------- */
  function sectionRect(el) { var s = sectionOf(el); return s ? s.getBoundingClientRect() : null; }
  function nudge(dx, dy) {
    if (!DESK()) { A.toast("Moving works in the Computer view. Phones stack everything automatically."); return; }
    A.snapshot();
    if (sel.kind === "added") {
      var a = addedById(sel.key), sr = sectionRect(sel.el);
      a.x = Math.max(0, Math.min(100, Math.round((a.x + (dx / sr.width) * 100) * 10) / 10));
      a.y = Math.max(0, a.y + dy);
    } else {
      var m = moveOf(sel.key); m.dx += dx; m.dy += dy;
    }
    relayout(); A.editorChanged();
  }
  var drag = null;
  function startDrag(e, mode) {
    if (!sel) return;
    if (!DESK()) { A.toast("Moving and resizing work in the Computer view. Phones stack everything automatically."); return; }
    e.preventDefault();
    A.snapshot();
    var r = sel.el.getBoundingClientRect();
    var a = sel.kind === "added" ? addedById(sel.key) : null;
    var m = a ? null : moveOf(sel.key);
    drag = { mode: mode, x: e.clientX, y: e.clientY, w: r.width, h: r.height, a: a, m: m,
      start: a ? { x: a.x, y: a.y, w: a.w, h: a.h } : { dx: m.dx, dy: m.dy, w: m.w, h: m.h },
      sr: sectionRect(sel.el) };
    document.documentElement.setPointerCapture && box.setPointerCapture(e.pointerId);
  }
  box.querySelector(".move").addEventListener("pointerdown", function (e) { startDrag(e, "move"); });
  box.querySelector(".rs").addEventListener("pointerdown", function (e) { startDrag(e, "size"); });
  box.addEventListener("pointermove", function (e) {
    if (!drag) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y, s = drag.start;
    if (drag.a) {
      var sw = drag.sr.width;
      if (drag.mode === "move") {
        drag.a.x = Math.max(0, Math.min(100, Math.round((s.x + (dx / sw) * 100) * 10) / 10));
        drag.a.y = Math.max(0, Math.round(s.y + dy));
      } else {
        drag.a.w = Math.max(3, Math.min(100, Math.round((((drag.w + dx) / sw) * 100) * 10) / 10));
        if (drag.a.type === "image") drag.a.h = Math.max(30, Math.round(drag.h + dy));
      }
    } else if (drag.mode === "move") {
      drag.m.dx = Math.round(s.dx + dx); drag.m.dy = Math.round(s.dy + dy);
    } else {
      drag.m.w = Math.max(30, Math.round(drag.w + dx));
      if (sel.kind === "image") drag.m.h = Math.max(30, Math.round(drag.h + dy));
    }
    relayout();
  });
  box.addEventListener("pointerup", function () { if (drag) { drag = null; A.editorChanged(); A.editorSelect({ kind: sel.kind, key: sel.key }); } });

  /* ---------- photos dragged in from the dashboard's library ---------- */
  var over = null;
  function mediaFrom(e) {
    var t = e.dataTransfer && e.dataTransfer.getData("text/plain");
    return t && /^ss-media:[a-z0-9-]+$/.test(t) ? t.slice(9) : A.dragging || null;
  }
  document.addEventListener("dragover", function (e) {
    if (!A.dragging) return;
    e.preventDefault();
    var t = e.target.closest("[data-img],[data-added].ss-added-image") || e.target.closest("[data-section]");
    if (over && over !== t) over.classList.remove("ss-drop");
    over = t;
    if (t) t.classList.add("ss-drop");
  });
  document.addEventListener("dragleave", function (e) { if (over && !e.relatedTarget) { over.classList.remove("ss-drop"); over = null; } });
  document.addEventListener("drop", function (e) {
    var id = mediaFrom(e);
    if (over) over.classList.remove("ss-drop");
    over = null;
    if (!id) return;
    e.preventDefault();
    A.snapshot();
    var img = e.target.closest("[data-img]");
    var addedImg = e.target.closest("[data-added].ss-added-image");
    if (img) {
      var key = img.getAttribute("data-img");
      var cur = ed.images[key] || { media: "", alt: "", fx: 50, fy: 50, zoom: 1 };
      cur.media = id;
      if (!cur.alt) cur.alt = A.altFor(id);
      ed.images[key] = cur;
      L.applyImage(img, { src: "/api/media/" + id, alt: cur.alt, fx: cur.fx, fy: cur.fy, zoom: cur.zoom });
      select(img);
    } else if (addedImg) {
      var a = addedById(addedImg.getAttribute("data-added"));
      a.media = id;
      relayout();
      select(document.querySelector('[data-added="' + a.id + '"]'));
    } else {
      var sec = e.target.closest("[data-section]");
      if (!sec) return;
      var sr = sec.getBoundingClientRect();
      var na = A.newAdded("image", sec.getAttribute("data-section"), {
        x: Math.max(0, Math.min(80, ((e.clientX - sr.left) / sr.width) * 100 - 10)),
        y: Math.max(0, Math.round(e.clientY - sr.top - 80)),
        media: id, alt: A.altFor(id), w: 25, h: 220,
      });
      relayout();
      select(document.querySelector('[data-added="' + na.id + '"]'));
    }
    A.editorChanged();
  });

  /* ---------- called by the dashboard ---------- */
  window.SS_EDITOR = {
    relayout: relayout,
    refreshImage: function (key) {
      var el = document.querySelector('[data-img="' + key + '"]');
      var v = ed.images[key];
      if (el && v) L.applyImage(el, { src: v.media ? "/api/media/" + v.media : "", alt: v.alt, fx: v.fx, fy: v.fy, zoom: v.zoom });
      placeBox();
    },
    selected: function () { return sel ? { kind: sel.kind, key: sel.key } : null; },
    select: function (kind, key) {
      var el = kind === "added" ? document.querySelector('[data-added="' + key + '"]') : document.querySelector("[" + (kind === "image" ? "data-img" : "data-edit") + '="' + key + '"]');
      if (el) { select(el); el.scrollIntoView({ block: "center", behavior: "smooth" }); }
      else select(null);
    },
    clearSelection: function () { select(null); },
    /* The section nearest the middle of the screen, for "+ Text box". */
    visibleSection: function () {
      var mid = innerHeight / 2, best = null, dist = 1e9;
      document.querySelectorAll("[data-section]").forEach(function (s) {
        var r = s.getBoundingClientRect();
        var d = r.top <= mid && r.bottom >= mid ? 0 : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid));
        if (d < dist) { dist = d; best = s; }
      });
      if (!best) return null;
      var r2 = best.getBoundingClientRect();
      return { key: best.getAttribute("data-section"), y: Math.max(20, Math.round(mid - r2.top - 40)) };
    },
    showHidden: function (on) {
      var moves = ed.layout.moves;
      Object.keys(moves).forEach(function (k) {
        if (!moves[k].hidden) return;
        var attr = /\/i\d+$/.test(k) ? "data-img" : "data-edit";
        var el = document.querySelector("[" + attr + '="' + k + '"]');
        if (el) el.classList.toggle("ss-hidden-preview", !!on);
      });
    },
    setTextLive: function (key, value) {
      var el = document.querySelector('[data-edit="' + key + '"]');
      if (el) L.setRich(el, value);
    },
  };
  A.editorReady(page);
})();
