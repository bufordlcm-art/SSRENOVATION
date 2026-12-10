/* Photo library, visual page editor and design panel for the dashboard.
   Builds on admin.js (window.SS_ADMIN_CORE). */
(function () {
  "use strict";
  var C = window.SS_ADMIN_CORE, SITE = window.SS_SITE;
  if (!C || !SITE) return;
  var $ = C.$, h = C.h, S = C.S, api = C.api, toast = C.toast;

  /* =====================================================================
     PHOTO LIBRARY
     ===================================================================== */
  var lib = function () { return S.library || (S.library = { folders: [], items: [] }); };
  var saveTimer = null, saving = Promise.resolve();
  function saveLibrary(now) {
    clearTimeout(saveTimer);
    var run = function () {
      saving = saving.then(function () {
        return api("PUT", "/admin/library", { folders: lib().folders, items: lib().items }).then(function (doc) {
          S.library.folders = doc.folders;
          /* Keep local items (uploads may have arrived meanwhile); trust server for the rest. */
        });
      }).catch(function (err) { toast("Couldn't save the photo library: " + err.message, true); });
      return saving;
    };
    if (now) return run();
    saveTimer = setTimeout(run, 700);
    return saving;
  }
  function folderPath(id) {
    var parts = [], f = folderById(id), hops = 0;
    while (f && hops++ < 50) { parts.unshift(f.name); f = folderById(f.parent); }
    return parts.join(" / ");
  }
  function folderById(id) { return lib().folders.filter(function (f) { return f.id === id; })[0]; }
  function ensureFolder(path) {
    if (!path) return "";
    var parent = "";
    path.split("/").map(function (s) { return s.trim(); }).filter(Boolean).forEach(function (name) {
      var found = lib().folders.filter(function (f) { return f.parent === parent && f.name.toLowerCase() === name.toLowerCase(); })[0];
      if (!found) { found = { id: C.newId("folder"), name: name.slice(0, 60), parent: parent }; lib().folders.push(found); }
      parent = found.id;
    });
    return parent;
  }
  function itemById(id) { return lib().items.filter(function (i) { return i.id === id; })[0]; }
  window.SS_LIB = {
    register: function (id, name, folderSpec, size) {
      if (itemById(id)) return;
      var folder = folderSpec && folderById(folderSpec) ? folderSpec : ensureFolder(folderSpec || "Uploads");
      lib().items.unshift({ id: id, name: String(name || "photo").replace(/\.[a-z0-9]+$/i, "").slice(0, 120), folder: folder, alt: "", w: size ? size.w : 0, h: size ? size.h : 0, added: new Date().toISOString() });
      saveLibrary();
      renderAllLib();
    },
    alt: function (id) { var it = itemById(id); return it ? it.alt : ""; },
  };

  /* Where is a photo used? (so deleting warns first) */
  function usage(id) {
    var out = [];
    (S.projects || []).forEach(function (p) { if (p.photos.some(function (ph) { return ph.id === id; })) out.push("project “" + p.title + "”"); });
    Object.keys(S.images || {}).forEach(function (k) { if (S.images[k].media === id) out.push("page photo on " + pageLabel(k.split("/")[0])); });
    Object.keys((S.layout && S.layout.pages) || {}).forEach(function (pg) {
      if (S.layout.pages[pg].added.some(function (a) { return a.media === id; })) out.push("added photo on " + pageLabel(pg));
    });
    (S.craft || []).forEach(function (c) { if (c.mediaId === id) out.push("Behind the Tile “" + c.title + "”"); });
    return out;
  }
  function pageLabel(p) { var f = SITE.pages.filter(function (x) { return x[0] === p; })[0]; return f ? f[1] : p; }

  function fillFolderSelect(select, value, allLabel) {
    select.innerHTML = "";
    select.appendChild(h("option", { value: "*", text: allLabel || "All photos" }));
    select.appendChild(h("option", { value: "", text: "(not in a folder)" }));
    var walk = function (parent, depth) {
      lib().folders.filter(function (f) { return f.parent === parent; }).sort(function (a, b) { return a.name.localeCompare(b.name); }).forEach(function (f) {
        select.appendChild(h("option", { value: f.id, text: new Array(depth + 1).join("   ") + f.name }));
        walk(f.id, depth + 1);
      });
    };
    walk("", 0);
    select.value = value == null ? "*" : value;
    if (select.value !== (value == null ? "*" : value)) select.value = "*";
  }
  function inFolder(folder) {
    if (folder === "*") return lib().items;
    return lib().items.filter(function (i) { return i.folder === folder; });
  }
  function thumb(item, opts) {
    var b = h("button", { type: "button", class: "thumb", title: item.name, draggable: opts.drag ? "true" : false }, [
      h("img", { src: C.mediaSrc(item.id), alt: "", loading: "lazy", draggable: "false" }),
      h("span", { text: item.name }),
    ]);
    if (opts.drag) {
      b.addEventListener("dragstart", function (e) {
        e.dataTransfer.setData("text/plain", "ss-media:" + item.id);
        e.dataTransfer.effectAllowed = "copy";
        bridge.dragging = item.id;
      });
      b.addEventListener("dragend", function () { setTimeout(function () { bridge.dragging = null; }, 50); });
    }
    if (opts.click) b.addEventListener("click", function () { opts.click(item, b); });
    return b;
  }

  /* ----- library tab ----- */
  var libFolder = "*", libSel = null;
  function renderTree() {
    var ul = $("lib-tree");
    ul.innerHTML = "";
    var row = function (id, name, depth, count) {
      var li = h("li", { class: libFolder === id ? "sel" : "" }, [
        h("button", { type: "button", style: "padding-left:" + (8 + depth * 18) + "px", onclick: function () { libFolder = id; libSel = null; renderAllLib(); } }, [
          (depth ? "└ " : "") + name, h("small", { text: " " + count }),
        ]),
      ]);
      li.addEventListener("dragover", function (e) { if (dragItem) { e.preventDefault(); li.classList.add("over"); } });
      li.addEventListener("dragleave", function () { li.classList.remove("over"); });
      li.addEventListener("drop", function (e) {
        li.classList.remove("over");
        if (!dragItem || id === "*") return;
        e.preventDefault();
        var it = itemById(dragItem); if (it) { it.folder = id; saveLibrary(); renderAllLib(); toast("Moved to " + (folderPath(id) || "no folder") + "."); }
      });
      ul.appendChild(li);
    };
    row("*", "All photos", 0, lib().items.length);
    var walk = function (parent, depth) {
      lib().folders.filter(function (f) { return f.parent === parent; }).sort(function (a, b) { return a.name.localeCompare(b.name); }).forEach(function (f) {
        row(f.id, f.name, depth, inFolder(f.id).length);
        walk(f.id, depth + 1);
      });
    };
    walk("", 0);
    var loose = inFolder("").length;
    if (loose) row("", "(not in a folder)", 0, loose);
  }
  var dragItem = null;
  function renderGrid() {
    var grid = $("lib-grid");
    grid.innerHTML = "";
    $("lib-title").textContent = libFolder === "*" ? "All photos" : libFolder === "" ? "Not in a folder" : folderPath(libFolder);
    $("lib-renamefolder").hidden = $("lib-delfolder").hidden = !folderById(libFolder);
    var items = inFolder(libFolder);
    if (!items.length) grid.appendChild(h("p", { class: "muted", text: "No photos here yet." }));
    items.forEach(function (it) {
      var t = thumb(it, { click: function () { libSel = it.id; renderGrid(); } });
      t.draggable = true;
      t.addEventListener("dragstart", function (e) { dragItem = it.id; e.dataTransfer.setData("text/plain", "ss-media:" + it.id); });
      t.addEventListener("dragend", function () { dragItem = null; });
      if (it.id === libSel) t.classList.add("sel");
      grid.appendChild(t);
    });
    var it = itemById(libSel);
    $("lib-item").hidden = !it;
    if (it) {
      $("li-img").src = C.mediaSrc(it.id);
      $("li-name").value = it.name;
      $("li-alt").value = it.alt;
      fillFolderSelect($("li-folder"), it.folder);
      $("li-folder").removeChild($("li-folder").options[0]);
      $("li-folder").value = it.folder;
      var u = usage(it.id);
      $("li-used").textContent = u.length ? "Used in: " + u.join(", ") + "." : "Not used on the site yet.";
    }
  }
  function renderAllLib() {
    if (!$("lib-tree")) return;
    renderTree(); renderGrid(); renderSidePanel();
    $("lib-import-box").hidden = lib().items.some(function (i) { return /^Website photos/.test(folderPath(i.folder)); });
  }
  $("li-name").addEventListener("input", function () { itemById(libSel).name = $("li-name").value; saveLibrary(); });
  $("li-alt").addEventListener("input", function () { itemById(libSel).alt = $("li-alt").value; saveLibrary(); });
  $("li-folder").addEventListener("change", function () { itemById(libSel).folder = $("li-folder").value; saveLibrary(); renderAllLib(); });
  $("li-delete").addEventListener("click", function () {
    var it = itemById(libSel), u = usage(it.id);
    if (!confirm(u.length ? "This photo is used in " + u.join(", ") + ". Delete it from the library anyway? Those places will lose the photo once you tidy up in Backup." : "Delete this photo from the library?")) return;
    lib().items = lib().items.filter(function (x) { return x.id !== it.id; });
    libSel = null; saveLibrary(); renderAllLib();
  });
  $("lib-newfolder").addEventListener("click", function () {
    var name = prompt("Name of the new folder" + (folderById(libFolder) ? " (inside " + folderPath(libFolder) + ")" : "") + ":");
    if (!name || !name.trim()) return;
    var f = { id: C.newId("folder"), name: name.trim().slice(0, 60), parent: folderById(libFolder) ? libFolder : "" };
    lib().folders.push(f); libFolder = f.id; saveLibrary(); renderAllLib();
  });
  $("lib-renamefolder").addEventListener("click", function () {
    var f = folderById(libFolder); if (!f) return;
    var name = prompt("New name for the folder:", f.name);
    if (!name || !name.trim()) return;
    f.name = name.trim().slice(0, 60); saveLibrary(); renderAllLib();
  });
  $("lib-delfolder").addEventListener("click", function () {
    var f = folderById(libFolder); if (!f) return;
    if (!confirm("Delete the folder “" + f.name + "”? Its photos and subfolders move up one level; no photo is deleted.")) return;
    lib().items.forEach(function (i) { if (i.folder === f.id) i.folder = f.parent; });
    lib().folders.forEach(function (x) { if (x.parent === f.id) x.parent = f.parent; });
    lib().folders = lib().folders.filter(function (x) { return x.id !== f.id; });
    libFolder = f.parent || "*"; saveLibrary(); renderAllLib();
  });
  function uploadInto(files, folderId, progEl) {
    files = Array.prototype.filter.call(files, function (f) { return /^image\//.test(f.type) || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name); });
    if (!files.length) return Promise.resolve();
    var done = 0;
    progEl.textContent = "Uploading 0 of " + files.length + "…";
    return files.reduce(function (chain, f) {
      return chain.then(function () {
        return C.uploadFile(f, null, folderId && folderId !== "*" ? folderId : "Uploads").catch(function (err) { toast(err.message, true); })
          .then(function () { done += 1; progEl.textContent = "Uploading " + done + " of " + files.length + "…"; });
      });
    }, Promise.resolve()).then(function () { progEl.textContent = "Done."; saveLibrary(true); });
  }
  function wireDrop(zone, input, pickBtn, folderFn, prog) {
    pickBtn.addEventListener("click", function () { input.click(); });
    input.addEventListener("change", function () { uploadInto(input.files, folderFn(), prog); input.value = ""; });
    ["dragenter", "dragover"].forEach(function (ev) { zone.addEventListener(ev, function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, "Files") >= 0) { e.preventDefault(); zone.classList.add("over"); } }); });
    ["dragleave", "drop"].forEach(function (ev) { zone.addEventListener(ev, function () { zone.classList.remove("over"); }); });
    zone.addEventListener("drop", function (e) { if (e.dataTransfer.files.length) { e.preventDefault(); uploadInto(e.dataTransfer.files, folderFn(), prog); } });
  }
  wireDrop($("lib-drop"), $("lib-files"), $("lib-pick"), function () { return libFolder; }, $("lib-progress"));

  /* Import the photos the pages already show (images/…, craftsmanship/…). */
  $("lib-import").addEventListener("click", function () {
    var btn = $("lib-import");
    btn.disabled = true;
    var found = {};
    Promise.all(SITE.pages.map(function (pg) {
      return fetch("/" + pg[0] + ".html").then(function (r) { return r.text(); }).then(function (html) {
        var doc = new DOMParser().parseFromString(html, "text/html");
        doc.querySelectorAll("main img[src]").forEach(function (img) {
          var src = img.getAttribute("src");
          if (/^(images|craftsmanship)\//.test(src) && !/_old-unused/.test(src)) found[src] = { page: pg[1], alt: img.getAttribute("alt") || "" };
        });
      });
    })).then(function () {
      var list = Object.keys(found), done = 0;
      return list.reduce(function (chain, src) {
        return chain.then(function () {
          return fetch("/" + src).then(function (r) { return r.blob(); }).then(function (b) {
            return C.uploadFile(new File([b], src.split("/").pop(), { type: b.type }), null, "Website photos/" + found[src].page);
          }).then(function (r) {
            var it = itemById(r.id); if (it) it.alt = found[src].alt;
          }).catch(function () {}).then(function () { done += 1; btn.textContent = "Importing " + done + " of " + list.length + "…"; });
        });
      }, Promise.resolve());
    }).then(function () {
      return saveLibrary(true);
    }).then(function () {
      btn.textContent = "Import website photos"; btn.disabled = false;
      toast("Website photos imported into the library.");
      renderAllLib();
    });
  });

  /* ----- picker dialog ----- */
  var pickCb = null, pickSel = [];
  function openPicker(multi, cb) {
    pickCb = cb; pickSel = [];
    fillFolderSelect($("pk-folder"), "*");
    renderPicker(multi);
    $("picker").showModal();
    $("pk-folder").onchange = function () { renderPicker(multi); };
  }
  function renderPicker(multi) {
    var grid = $("pk-grid");
    grid.innerHTML = "";
    var items = inFolder($("pk-folder").value);
    if (!items.length) grid.appendChild(h("p", { class: "muted", text: "No photos in this folder." }));
    items.forEach(function (it) {
      var t = thumb(it, { click: function (item, el) {
        var i = pickSel.indexOf(item.id);
        if (!multi) pickSel = [];
        if (i >= 0 && multi) pickSel.splice(i, 1); else pickSel.push(item.id);
        renderPicker(multi);
      } });
      if (pickSel.indexOf(it.id) >= 0) t.classList.add("sel");
      grid.appendChild(t);
    });
    $("pk-ok").disabled = !pickSel.length;
    $("pk-count").textContent = pickSel.length ? pickSel.length + " selected" : "";
  }
  $("pk-close").addEventListener("click", function () { $("picker").close(); });
  $("pk-ok").addEventListener("click", function () { $("picker").close(); if (pickCb) pickCb(pickSel.slice()); });
  $("p-fromlib").addEventListener("click", function () { openPicker(true, C.addLibraryToProject); });
  $("c-fromlib").addEventListener("click", function () { openPicker(false, function (ids) { C.setCraftPhoto(ids[0]); }); });

  /* =====================================================================
     VISUAL PAGE EDITOR
     ===================================================================== */
  var E = { page: "index", win: null, dirty: false, undo: [], defaults: {} };
  var frame = $("e-frame");
  SITE.pages.forEach(function (p) { $("e-page").appendChild(h("option", { value: p[0], text: p[1] })); });
  [$("d-page")].forEach(function (sel) { SITE.pages.forEach(function (p) { sel.appendChild(h("option", { value: p[0], text: p[1] })); }); });

  function pageLayout(page) {
    S.layout = S.layout || { pages: {} };
    S.layout.pages[page] = S.layout.pages[page] || { moves: {}, added: [] };
    return S.layout.pages[page];
  }
  function setEditDirty(on) { E.dirty = on; $("edit-dirty").hidden = !on; }
  function loadFrame(page) {
    E.page = page;
    E.win = null;
    renderProps(null);
    var file = page === "index" ? "/" : "/" + page + ".html";
    var extra = page === "project" ? "id=" + encodeURIComponent(((S.projects || [])[0] || {}).id || "") + "&" : "";
    frame.src = file + "?" + extra + "edit=1";
    fetch(file, { cache: "no-store" }).then(function (r) { return r.text(); }).then(function (html) {
      var doc = new DOMParser().parseFromString(html, "text/html");
      E.defaults = {};
      doc.querySelectorAll("[data-edit]").forEach(function (el) { E.defaults[el.getAttribute("data-edit")] = C.fromHTML(el); });
    });
  }
  $("e-page").addEventListener("change", function () {
    if (E.dirty && !confirm("You have unsaved changes on this page. Switch anyway? (They stay in memory until you save or reload.)")) { $("e-page").value = E.page; return; }
    loadFrame($("e-page").value);
  });
  document.querySelectorAll("[data-view]").forEach(function (b) {
    b.addEventListener("click", function () {
      document.querySelectorAll("[data-view]").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      $("e-frame-wrap").classList.toggle("phone", b.getAttribute("data-view") === "phone");
    });
  });

  function snapshotState() { return JSON.stringify({ text: S.text, images: S.images, layout: pageLayout(E.page) }); }
  var bridge = (window.SS_ADMIN = {
    dragging: null,
    editorAttach: function (page, win) {
      E.win = win;
      return { text: S.text, images: S.images, layout: pageLayout(page), defaults: E.defaults };
    },
    editorReady: function () {
      $("e-showhidden").checked = false;
    },
    publicLayoutFor: function (page) {
      var pl = pageLayout(page);
      return { moves: pl.moves, added: pl.added.map(function (a) { return Object.assign({}, a, { src: a.media ? C.mediaSrc(a.media) : "" }); }) };
    },
    editorSelect: function (sel) { renderProps(sel); },
    editorChanged: function () { setEditDirty(true); var s = E.win && E.win.SS_EDITOR.selected(); if (s) renderProps(s, true); },
    snapshot: function () { E.undo.push(snapshotState()); if (E.undo.length > 60) E.undo.shift(); },
    undo: function () {
      var last = E.undo.pop();
      if (!last) { toast("Nothing to undo."); return; }
      var st = JSON.parse(last);
      Object.keys(S.text).forEach(function (k) { delete S.text[k]; });
      Object.assign(S.text, st.text);
      Object.keys(S.images).forEach(function (k) { delete S.images[k]; });
      Object.assign(S.images, st.images);
      S.layout.pages[E.page] = st.layout;
      setEditDirty(true);
      reloadKeepScroll();
    },
    removeSelected: function () {
      var sel = E.win && E.win.SS_EDITOR.selected(); if (!sel) return;
      bridge.snapshot();
      var pl = pageLayout(E.page);
      if (sel.kind === "added") {
        pl.added = pl.added.filter(function (a) { return a.id !== sel.key; });
      } else {
        if (!confirm("Hide this on the page? You can bring it back with “Show hidden items”.")) { E.undo.pop(); return; }
        pl.moves[sel.key] = Object.assign({ dx: 0, dy: 0, w: 0, h: 0 }, pl.moves[sel.key], { hidden: true });
      }
      E.win.SS_EDITOR.clearSelection();
      E.win.SS_EDITOR.relayout();
      setEditDirty(true);
    },
    toast: toast,
    altFor: function (id) { return window.SS_LIB.alt(id); },
    newAdded: function (type, section, props) {
      var a = Object.assign({ id: C.newId(type === "image" ? "photo" : "text"), section: section, type: type, x: 10, y: 40, w: 30, h: 0, text: "", media: "", alt: "", fx: 50, fy: 50, zoom: 1,
        style: { size: 20, color: "", align: "left", font: "body", bold: false, italic: false, bg: "", radius: 0 } }, props);
      pageLayout(E.page).added.push(a);
      setEditDirty(true);
      return a;
    },
  });
  function reloadKeepScroll() {
    var y = E.win ? E.win.scrollY : 0;
    frame.addEventListener("load", function once() {
      frame.removeEventListener("load", once);
      setTimeout(function () { if (frame.contentWindow) frame.contentWindow.scrollTo(0, y); }, 900);
    });
    frame.contentWindow.location.reload();
  }
  $("e-undo").addEventListener("click", function () { bridge.undo(); });
  $("e-showhidden").addEventListener("change", function () { if (E.win) E.win.SS_EDITOR.showHidden($("e-showhidden").checked); });
  $("e-addtext").addEventListener("click", function () {
    if (!E.win) return;
    var v = E.win.SS_EDITOR.visibleSection();
    if (!v) return;
    bridge.snapshot();
    var a = bridge.newAdded("text", v.key, { text: "New text", y: v.y, x: 10, w: 35 });
    E.win.SS_EDITOR.relayout();
    E.win.SS_EDITOR.select("added", a.id);
    toast("Text box added. Double-click it to type; drag ✥ Move to place it.");
  });
  $("e-save").addEventListener("click", function () {
    $("e-save").disabled = true;
    Promise.all([
      api("PUT", "/admin/text", { text: S.text }),
      api("PUT", "/admin/images", { images: S.images }),
      api("PUT", "/admin/layout", { pages: S.layout.pages }),
    ]).then(function (r) {
      S.text = r[0].text; S.images = r[1].images; S.layout = r[2];
      setEditDirty(false);
      E.undo = [];
      toast("Saved. The live page shows it now.");
      reloadKeepScroll();
    }).catch(function (err) { toast(err.message, true); })
      .finally(function () { $("e-save").disabled = false; });
  });

  /* ----- side library panel in the editor ----- */
  var sideFolder = "*";
  function renderSidePanel() {
    if (!$("es-thumbs")) return;
    fillFolderSelect($("es-folder"), sideFolder);
    var box = $("es-thumbs");
    box.innerHTML = "";
    var items = inFolder(sideFolder);
    if (!items.length) box.appendChild(h("p", { class: "muted small-text", text: "No photos here. Upload some, or import the website photos in Photo library." }));
    items.forEach(function (it) {
      box.appendChild(thumb(it, { drag: true, click: function (item) { useOnSelection(item.id); } }));
    });
  }
  $("es-folder").addEventListener("change", function () { sideFolder = $("es-folder").value; renderSidePanel(); });
  wireDrop($("es-drop"), $("es-files"), $("es-pick"), function () { return sideFolder; }, $("es-progress"));
  /* Clicking a library photo while a page photo is selected swaps it. */
  function useOnSelection(id) {
    var sel = E.win && E.win.SS_EDITOR.selected();
    if (!sel || (sel.kind !== "image" && sel.kind !== "added")) { toast("Select a photo on the page first, or drag this photo onto the page."); return; }
    bridge.snapshot();
    if (sel.kind === "image") {
      var cur = S.images[sel.key] || { media: "", alt: "", fx: 50, fy: 50, zoom: 1 };
      cur.media = id; if (!cur.alt) cur.alt = window.SS_LIB.alt(id);
      S.images[sel.key] = cur;
      E.win.SS_EDITOR.refreshImage(sel.key);
    } else {
      var a = pageLayout(E.page).added.filter(function (x) { return x.id === sel.key; })[0];
      if (!a || a.type !== "image") { toast("Select a photo on the page first."); E.undo.pop(); return; }
      a.media = id; E.win.SS_EDITOR.relayout();
    }
    setEditDirty(true);
    renderProps(sel, true);
  }

  /* ----- properties panel ----- */
  function field(label, input, hint) { return h("label", {}, [label, hint ? h("span", { class: "hint", text: " " + hint }) : null, input]); }
  function range(min, max, step, value, oninput) {
    var r = h("input", { type: "range", min: String(min), max: String(max), step: String(step) });
    r.value = value; r.addEventListener("input", function () { oninput(Number(r.value)); });
    r.addEventListener("pointerdown", function () { bridge.snapshot(); });
    return r;
  }
  function colorSelect(value, onchange) {
    var s = h("select", {});
    s.appendChild(h("option", { value: "", text: "Default" }));
    SITE.colors.forEach(function (c) { s.appendChild(h("option", { value: c[0], text: c[1] })); });
    s.appendChild(h("option", { value: "custom", text: "Custom color…" }));
    var pick = h("input", { type: "color", value: /^#/.test(value) ? value : "#503126" });
    pick.hidden = !/^#/.test(value);
    s.value = /^#/.test(value) ? "custom" : value || "";
    s.addEventListener("change", function () { pick.hidden = s.value !== "custom"; bridge.snapshot(); onchange(s.value === "custom" ? pick.value : s.value); });
    pick.addEventListener("input", function () { onchange(pick.value); });
    return h("div", { class: "colorpick" }, [s, pick]);
  }
  function renderProps(sel, keepFocus) {
    var body = $("ep-body");
    if (keepFocus && body.contains(document.activeElement)) return;
    body.innerHTML = "";
    $("ep-none").hidden = !!sel;
    body.hidden = !sel;
    if (!sel || !E.win) return;
    var pl = pageLayout(E.page);
    var ED = E.win.SS_EDITOR;
    var relayout = function () { ED.relayout(); setEditDirty(true); };
    var resetBtn = h("button", { type: "button", class: "btn secondary small", text: "Reset position & size", onclick: function () {
      bridge.snapshot();
      if (pl.moves[sel.key]) { pl.moves[sel.key].dx = pl.moves[sel.key].dy = pl.moves[sel.key].w = pl.moves[sel.key].h = 0; }
      relayout();
    } });
    var hideBtn = h("button", { type: "button", class: "btn danger small", text: "Hide on page", onclick: function () { bridge.removeSelected(); } });
    var unhide = pl.moves[sel.key] && pl.moves[sel.key].hidden ? h("button", { type: "button", class: "btn small", text: "Show again", onclick: function () { bridge.snapshot(); pl.moves[sel.key].hidden = false; relayout(); renderProps(sel); } }) : null;

    if (sel.kind === "text") {
      var def = E.defaults[sel.key] || "";
      var changed = Object.prototype.hasOwnProperty.call(S.text, sel.key) && S.text[sel.key] !== def;
      body.appendChild(h("p", { class: "small-text", text: "Double-click the text on the page to type. Ctrl+I makes italics." }));
      if (changed) body.appendChild(h("button", { type: "button", class: "btn secondary small", text: "Undo text change", onclick: function () {
        bridge.snapshot(); delete S.text[sel.key]; ED.setTextLive(sel.key, def); setEditDirty(true); renderProps(sel);
      } }));
      body.appendChild(h("div", { class: "actions" }, [resetBtn, unhide || hideBtn]));
    } else if (sel.kind === "image") {
      var v = S.images[sel.key] || (S.images[sel.key] = { media: "", alt: "", fx: 50, fy: 50, zoom: 1 });
      var upd = function () { ED.refreshImage(sel.key); setEditDirty(true); };
      var alt = h("input", { maxlength: "200" }); alt.value = v.alt || "";
      alt.addEventListener("input", function () { v.alt = alt.value; upd(); });
      body.appendChild(h("p", { class: "small-text", text: "Drag a photo from the left onto it, or click a photo on the left, to swap it." }));
      body.appendChild(field("Description", alt, "(alt text)"));
      body.appendChild(field("Focus left ↔ right", range(0, 100, 1, v.fx, function (n) { v.fx = n; upd(); })));
      body.appendChild(field("Focus top ↕ bottom", range(0, 100, 1, v.fy, function (n) { v.fy = n; upd(); })));
      body.appendChild(field("Zoom", range(1, 3, 0.05, v.zoom, function (n) { v.zoom = n; upd(); })));
      if (v.media) body.appendChild(h("button", { type: "button", class: "btn secondary small", text: "Use the original photo", onclick: function () { bridge.snapshot(); delete S.images[sel.key]; setEditDirty(true); reloadKeepScroll(); } }));
      body.appendChild(h("div", { class: "actions" }, [resetBtn, unhide || hideBtn]));
    } else if (sel.kind === "added") {
      var a = pl.added.filter(function (x) { return x.id === sel.key; })[0];
      if (!a) return;
      var del = h("button", { type: "button", class: "btn danger small", text: "Delete", onclick: function () { bridge.removeSelected(); } });
      if (a.type === "text") {
        body.appendChild(h("p", { class: "small-text", text: "Double-click the box on the page to type." }));
        var font = h("select", {}, [h("option", { value: "body", text: "Text font" }), h("option", { value: "heading", text: "Heading font" })]);
        font.value = a.style.font;
        font.addEventListener("change", function () { bridge.snapshot(); a.style.font = font.value; relayout(); });
        body.appendChild(field("Font", font));
        body.appendChild(field("Size", range(12, 96, 1, a.style.size, function (n) { a.style.size = n; relayout(); })));
        var align = h("select", {}, [h("option", { value: "left", text: "Left" }), h("option", { value: "center", text: "Center" }), h("option", { value: "right", text: "Right" })]);
        align.value = a.style.align;
        align.addEventListener("change", function () { bridge.snapshot(); a.style.align = align.value; relayout(); });
        body.appendChild(field("Alignment", align));
        var bold = h("input", { type: "checkbox" }); bold.checked = a.style.bold;
        bold.addEventListener("change", function () { bridge.snapshot(); a.style.bold = bold.checked; relayout(); });
        var ital = h("input", { type: "checkbox" }); ital.checked = a.style.italic;
        ital.addEventListener("change", function () { bridge.snapshot(); a.style.italic = ital.checked; relayout(); });
        body.appendChild(h("div", { class: "row-inline" }, [h("label", { class: "inline" }, [bold, "Bold"]), h("label", { class: "inline" }, [ital, "Italic"])]));
        body.appendChild(field("Text color", colorSelect(a.style.color, function (c) { a.style.color = c; relayout(); })));
        body.appendChild(field("Background", colorSelect(a.style.bg, function (c) { a.style.bg = c; relayout(); })));
      } else {
        var alt2 = h("input", { maxlength: "200" }); alt2.value = a.alt || "";
        alt2.addEventListener("input", function () { a.alt = alt2.value; setEditDirty(true); });
        body.appendChild(h("p", { class: "small-text", text: "Drag the corner handle to resize. Drop another photo on it to swap." }));
        body.appendChild(field("Description", alt2, "(alt text)"));
        body.appendChild(field("Focus left ↔ right", range(0, 100, 1, a.fx, function (n) { a.fx = n; relayout(); })));
        body.appendChild(field("Focus top ↕ bottom", range(0, 100, 1, a.fy, function (n) { a.fy = n; relayout(); })));
        body.appendChild(field("Zoom", range(1, 3, 0.05, a.zoom, function (n) { a.zoom = n; relayout(); })));
      }
      body.appendChild(field("Rounded corners", range(0, 60, 1, a.style.radius, function (n) { a.style.radius = n; relayout(); })));
      body.appendChild(h("div", { class: "actions" }, [del]));
    }
    var hidden = Object.keys(pl.moves).filter(function (k) { return pl.moves[k].hidden; });
    if (hidden.length) body.appendChild(h("p", { class: "muted small-text", text: hidden.length + " item(s) hidden on this page. Tick “Show hidden items” to find them." }));
  }

  /* =====================================================================
     DESIGN: colors, fonts, roundness
     ===================================================================== */
  var D = { theme: null, dirty: false };
  function currentTheme() {
    var t = D.theme || {};
    return { colors: Object.assign({}, t.colors || {}), headingFont: t.headingFont || "", bodyFont: t.bodyFont || "", radius: t.radius == null ? null : t.radius };
  }
  function previewTheme() {
    var w = $("d-frame").contentWindow;
    if (w && w.SS_LIVE && w.SS_LIVE.applyTheme) w.SS_LIVE.applyTheme(D.theme, false);
  }
  function setDesignDirty(on) { D.dirty = on; $("design-dirty").hidden = !on; }
  function renderDesign() {
    D.theme = D.theme || currentThemeFrom(S.theme);
    var box = $("d-colors");
    box.innerHTML = "";
    SITE.colors.forEach(function (c) {
      var val = D.theme.colors[c[0]] || c[2];
      var inp = h("input", { type: "color", value: val, "aria-label": c[1] });
      var reset = h("button", { type: "button", class: "link small-text", text: "original", onclick: function () { delete D.theme.colors[c[0]]; inp.value = c[2]; setDesignDirty(true); previewTheme(); } });
      inp.addEventListener("input", function () { D.theme.colors[c[0]] = inp.value; setDesignDirty(true); previewTheme(); });
      box.appendChild(h("div", { class: "colorrow" }, [inp, h("span", { text: c[1] }), reset]));
    });
    [["d-heading", "headingFont", SITE.originalFonts.heading], ["d-body", "bodyFont", SITE.originalFonts.body]].forEach(function (f) {
      var s = $(f[0]);
      s.innerHTML = "";
      SITE.fonts.forEach(function (name) { s.appendChild(h("option", { value: name, text: name + (name === f[2] ? " (original)" : ""), style: "font-family:'" + name + "'" })); });
      s.value = D.theme[f[1]] || f[2];
      s.onchange = function () { D.theme[f[1]] = s.value === f[2] ? "" : s.value; setDesignDirty(true); previewTheme(); };
    });
    $("d-radius").value = D.theme.radius == null ? SITE.originalRadius : D.theme.radius;
    $("d-radius-v").textContent = $("d-radius").value + " px";
    $("d-radius").oninput = function () { D.theme.radius = Number($("d-radius").value); $("d-radius-v").textContent = $("d-radius").value + " px"; setDesignDirty(true); previewTheme(); };
  }
  function currentThemeFrom(t) {
    t = t || {};
    return { colors: Object.assign({}, t.colors || {}), headingFont: t.headingFont || "", bodyFont: t.bodyFont || "", radius: t.radius == null ? null : t.radius };
  }
  function loadDesignFrame() {
    var pg = $("d-page").value;
    $("d-frame").src = (pg === "index" ? "/" : "/" + pg + ".html") + "?preview=1";
  }
  $("d-frame").addEventListener("load", function () { setTimeout(previewTheme, 300); setTimeout(previewTheme, 1500); });
  $("d-page").addEventListener("change", loadDesignFrame);
  $("d-save").addEventListener("click", function () {
    api("PUT", "/admin/theme", { theme: D.theme }).then(function (doc) {
      S.theme = doc.theme; D.theme = currentThemeFrom(doc.theme); setDesignDirty(false);
      toast("Design saved. The whole site uses it now.");
    }).catch(function (err) { toast(err.message, true); });
  });
  $("d-reset").addEventListener("click", function () {
    if (!confirm("Go back to the original colors and fonts? (Click Save design to make it permanent.)")) return;
    D.theme = { colors: {}, headingFont: "", bodyFont: "", radius: null };
    setDesignDirty(true); renderDesign(); previewTheme();
  });

  /* ----- hooks from admin.js ----- */
  window.addEventListener("beforeunload", function (e) { if (E.dirty || D.dirty) { e.preventDefault(); e.returnValue = ""; } });
  window.SS_STUDIO = {
    loaded: function () {
      renderAllLib();
      D.theme = null;
    },
    tabShown: function (name) {
      if (name === "edit" && !frame.getAttribute("src")) loadFrame($("e-page").value);
      if (name === "library") renderAllLib();
      if (name === "design") { renderDesign(); if (!$("d-frame").getAttribute("src")) loadDesignFrame(); }
    },
  };
})();
