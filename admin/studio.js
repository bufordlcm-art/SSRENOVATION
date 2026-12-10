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
  /* Built-in pages plus the pages added in the Pages tab ("p-<name>"). */
  function allPages() {
    return SITE.pages.concat((S.pages || []).map(function (p) { return ["p-" + p.slug, p.title + " (added page)"]; }));
  }
  function pageFile(page) {
    if (/^p-/.test(page)) return "/p/" + page.slice(2);
    return page === "index" ? "/" : "/" + page + ".html";
  }
  function fillPageSelects() {
    [$("e-page"), $("d-page")].forEach(function (sel) {
      var cur = sel.value;
      sel.innerHTML = "";
      allPages().forEach(function (p) { sel.appendChild(h("option", { value: p[0], text: p[1] })); });
      if (cur && allPages().some(function (p) { return p[0] === cur; })) sel.value = cur;
    });
  }
  fillPageSelects();

  function pageLayout(page) {
    S.layout = S.layout || { pages: {} };
    S.layout.pages[page] = S.layout.pages[page] || { moves: {}, added: [] };
    return S.layout.pages[page];
  }
  function movesFor(key) { return /^site-/.test(key) ? pageLayout("site").moves : pageLayout(E.page).moves; }
  function setEditDirty(on) { E.dirty = on; $("edit-dirty").hidden = !on; }
  function loadFrame(page) {
    E.page = page;
    E.win = null;
    renderProps(null);
    var file = pageFile(page);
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

  function snapshotState() { return JSON.stringify({ text: S.text, images: S.images, layout: pageLayout(E.page), site: pageLayout("site") }); }
  var bridge = (window.SS_ADMIN = {
    dragging: null,
    editorAttach: function (page, win) {
      E.win = win;
      var cd = (win.SS_LIVE && win.SS_LIVE.customDefaults) || {};
      Object.keys(cd).forEach(function (k) { E.defaults[k] = cd[k]; });
      return { text: S.text, images: S.images, layout: pageLayout(page), site: pageLayout("site"), defaults: E.defaults };
    },
    editorReady: function () {
      $("e-addq").hidden = !(E.win && E.win.SS_EDITOR.hasForm());
      renderProps(null);
      $("e-showhidden").checked = false;
    },
    publicLayoutFor: function (page) {
      var pl = pageLayout(page);
      return { meta: pl.meta || null, questions: pl.questions || [], moves: Object.assign({}, pageLayout("site").moves, pl.moves), added: pl.added.map(function (a) { return Object.assign({}, a, { src: a.media ? C.mediaSrc(a.media) : "" }); }) };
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
      S.layout.pages.site = st.site;
      setEditDirty(true);
      reloadKeepScroll();
    },
    removeSelected: function () {
      var sel = E.win && E.win.SS_EDITOR.selected(); if (!sel || sel.kind === "managed") return;
      bridge.snapshot();
      var pl = pageLayout(E.page);
      if (sel.kind === "added") {
        pl.added = pl.added.filter(function (a) { return a.id !== sel.key; });
      } else if (sel.kind === "question") {
        if (!confirm("Remove this question from the form?")) { E.undo.pop(); return; }
        pl.questions = (pl.questions || []).filter(function (q) { return q.id !== sel.key; });
      } else {
        if (!confirm("Hide this on the page? You can bring it back with “Show hidden items”.")) { E.undo.pop(); return; }
        var ms = movesFor(sel.key);
        ms[sel.key] = Object.assign({ dx: 0, dy: 0, w: 0, h: 0 }, ms[sel.key], { hidden: true });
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
  $("e-addq").addEventListener("click", function () {
    if (!E.win) return;
    bridge.snapshot();
    var pl = pageLayout(E.page);
    pl.questions = pl.questions || [];
    if (pl.questions.length >= 20) { toast("That's the most questions the form can have.", true); return; }
    var q = { id: C.newId("q"), label: "New question", type: "text", options: [], required: false };
    pl.questions.push(q);
    E.win.SS_EDITOR.relayout();
    E.win.SS_EDITOR.select("question", q.id);
    setEditDirty(true);
    toast("Question added to the form. Type the question on the right.");
  });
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
  /* Look of an existing element: kept in the layout as moves[key].style. */
  function lookControls(body, sel, ms, relayout, kind) {
    var m = function () { return ms[sel.key] || (ms[sel.key] = { dx: 0, dy: 0, w: 0, h: 0, hidden: false }); };
    var st = (ms[sel.key] && ms[sel.key].style) || {};
    var set = function (k, v) { var x = m(); x.style = x.style || {}; if (v === "" || v == null) delete x.style[k]; else x.style[k] = v; relayout(); };
    var opt = function (pairs, value, onchange) {
      var s2 = h("select", {});
      pairs.forEach(function (p) { s2.appendChild(h("option", { value: p[0], text: p[1] })); });
      s2.value = value || "";
      s2.addEventListener("change", function () { bridge.snapshot(); onchange(s2.value); });
      return s2;
    };
    var box = h("div", { class: "look" }, [h("h3", { text: kind === "section" ? "Section look" : "Look" })]);
    if (kind === "section") {
      box.appendChild(field("Background", colorSelect(st.bg || "", function (c) { set("bg", c); })));
      box.appendChild(field("Text color", colorSelect(st.color || "", function (c) { set("color", c); })));
      var lab = function (n) { return n < 0 ? "Default" : n + " px"; };
      [["padTop", "Space above"], ["padBottom", "Space below"]].forEach(function (p) {
        var out = h("span", { class: "hint", text: " " + lab(st[p[0]] == null ? -1 : st[p[0]]) });
        var r = range(-1, 200, 1, st[p[0]] == null ? -1 : st[p[0]], function (n) { out.textContent = " " + lab(n); set(p[0], n < 0 ? null : n); });
        box.appendChild(h("label", {}, [p[1], out, r]));
      });
    } else {
      box.appendChild(field("Font", opt([["", "Default"], ["heading", "Heading font"], ["body", "Text font"]], st.font, function (v) { set("font", v); })));
      var szOut = h("span", { class: "hint", text: " " + (st.size ? st.size + " px" : "Default") });
      box.appendChild(h("label", {}, ["Size", szOut, range(9, 96, 1, st.size || 9, function (n) { szOut.textContent = " " + (n < 10 ? "Default" : n + " px"); set("size", n < 10 ? null : n); })]));
      box.appendChild(h("div", { class: "row-inline" }, [
        field("Bold", opt([["", "Default"], ["bold", "Bold"], ["normal", "Not bold"]], st.weight, function (v) { set("weight", v); })),
        field("Italic", opt([["", "Default"], ["italic", "Italic"], ["normal", "Not italic"]], st.italic, function (v) { set("italic", v); })),
      ]));
      box.appendChild(field("Alignment", opt([["", "Default"], ["left", "Left"], ["center", "Center"], ["right", "Right"]], st.align, function (v) { set("align", v); })));
      box.appendChild(field("Text color", colorSelect(st.color || "", function (c) { set("color", c); })));
      box.appendChild(field(kind === "element" ? "Background" : "Highlight", colorSelect(st.bg || "", function (c) { set("bg", c); })));
      if (kind === "element") {
        var rOut = h("span", { class: "hint", text: " " + (st.radius == null ? "Default" : st.radius + " px") });
        box.appendChild(h("label", {}, ["Rounded corners", rOut, range(-1, 60, 1, st.radius == null ? -1 : st.radius, function (n) { rOut.textContent = " " + (n < 0 ? "Default" : n + " px"); set("radius", n < 0 ? null : n); })]));
      }
    }
    if (ms[sel.key] && ms[sel.key].style && Object.keys(ms[sel.key].style).length) {
      box.appendChild(h("button", { type: "button", class: "btn secondary small", text: "Reset look", onclick: function () { bridge.snapshot(); delete ms[sel.key].style; relayout(); renderProps(sel); } }));
    }
    body.appendChild(box);
  }
  /* Where a button or link goes (phone links are locked and never selectable). */
  function linkControl(body, sel, ms, relayout) {
    var info = E.win.SS_EDITOR.linkOf(sel.key);
    if (!info) return;
    var cur = (ms[sel.key] && ms[sel.key].href) || info.orig;
    var choices = SITE.links.filter(function (l) { return l[0]; }).concat((S.pages || []).map(function (p) { return ["p/" + p.slug, p.title + " (added page)"]; }));
    if (!choices.some(function (c) { return c[0] === info.orig; })) choices.unshift([info.orig, "Original: " + info.orig]);
    var s2 = h("select", {});
    choices.forEach(function (c) { s2.appendChild(h("option", { value: c[0], text: c[1] })); });
    s2.appendChild(h("option", { value: "__other", text: "Other web address…" }));
    var other = h("input", { type: "url", placeholder: "https://…", maxlength: "300" });
    var known = choices.some(function (c) { return c[0] === cur; });
    s2.value = known ? cur : "__other";
    other.value = known ? "" : cur;
    other.hidden = known;
    var apply = function (v) {
      var x = ms[sel.key] || (ms[sel.key] = { dx: 0, dy: 0, w: 0, h: 0, hidden: false });
      if (!v || v === info.orig) delete x.href; else x.href = v;
      relayout();
    };
    s2.addEventListener("change", function () { other.hidden = s2.value !== "__other"; if (s2.value !== "__other") { bridge.snapshot(); apply(s2.value); } });
    other.addEventListener("change", function () {
      var v = other.value.trim();
      if (v && !/^(https?:\/\/|mailto:)/i.test(v)) { toast("Use a full address that starts with https://", true); return; }
      bridge.snapshot(); apply(v);
    });
    body.appendChild(h("div", { class: "look" }, [h("h3", { text: "Link" }), field("Goes to", s2), other]));
  }
  /* Icons: pick from a small set (stored as moves[key].icon). */
  var ICON_NAMES = [["", "Original"], ["arrow-ne", "↗ Arrow up-right"], ["arrow-right", "→ Arrow right"], ["arrow-left", "← Arrow left"], ["arrow-down", "↓ Arrow down"], ["check", "✓ Check"], ["star", "★ Star"], ["phone", "Phone"], ["mail", "Email"], ["pin", "Map pin"], ["clock", "Clock"], ["plus", "+ Plus"], ["home", "House"], ["diamond", "Diamond (logo)"], ["camera", "Camera"], ["chat", "Speech bubble"]];
  function iconControl(body, sel, ms, relayout) {
    var cur = (ms[sel.key] && ms[sel.key].icon) || "";
    var s2 = h("select", {});
    ICON_NAMES.forEach(function (n) { s2.appendChild(h("option", { value: n[0], text: n[1] })); });
    s2.value = cur;
    s2.addEventListener("change", function () {
      bridge.snapshot();
      var x = ms[sel.key] || (ms[sel.key] = { dx: 0, dy: 0, w: 0, h: 0, hidden: false });
      if (s2.value) x.icon = s2.value; else delete x.icon;
      relayout();
    });
    body.appendChild(h("div", { class: "look" }, [h("h3", { text: "Icon" }), field("Show", s2)]));
  }
  /* A field of the estimate form: hint text, choices, required. */
  function formFieldControls(body, sel, ms, relayout, info) {
    var m = function () { return ms[sel.key] || (ms[sel.key] = { dx: 0, dy: 0, w: 0, h: 0, hidden: false }); };
    var box = h("div", { class: "look" }, [h("h3", { text: "Form field" })]);
    if (!info.select) {
      var ph = h("input", { maxlength: "120" }); ph.value = (ms[sel.key] && ms[sel.key].ph) || info.placeholder;
      ph.addEventListener("change", function () { bridge.snapshot(); var v = ph.value.trim(); if (!v || v === info.placeholder) delete m().ph; else m().ph = v; relayout(); });
      box.appendChild(field("Hint inside the box", ph));
    }
    if (info.select) {
      var ta = h("textarea", { rows: String(Math.min(10, info.options.length + 1)) });
      ta.value = ((ms[sel.key] && ms[sel.key].options) || info.options).join("\n");
      ta.addEventListener("change", function () {
        bridge.snapshot();
        var list = ta.value.split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
        if (!list.length || list.join("\n") === info.options.join("\n")) delete m().options; else m().options = list;
        relayout();
      });
      box.appendChild(field("Choices", ta, "(one per line; the first is what shows before choosing)"));
    }
    if (info.canRequire) {
      var req = h("input", { type: "checkbox" });
      var cur = ms[sel.key] && ms[sel.key].req !== undefined ? ms[sel.key].req : info.required;
      req.checked = cur;
      req.addEventListener("change", function () { bridge.snapshot(); m().req = req.checked; relayout(); });
      box.appendChild(h("label", { class: "inline" }, [req, "Must be filled in"]));
    }
    box.appendChild(h("p", { class: "muted small-text", text: "Hiding a field also stops it being required. Change the field's name by double-clicking its label on the page." }));
    body.appendChild(box);
  }
  /* Questions added to the estimate form (answers arrive in the email as "extra answers"). */
  function questionControls(body, sel, pl, relayout) {
    var list = pl.questions || [];
    var i = list.findIndex(function (q) { return q.id === sel.key; });
    var q = list[i];
    if (!q) return;
    var lab = h("input", { maxlength: "160" }); lab.value = q.label;
    lab.addEventListener("change", function () { bridge.snapshot(); q.label = lab.value.trim() || "Question"; relayout(); });
    var type = h("select", {}, [h("option", { value: "text", text: "Short answer" }), h("option", { value: "long", text: "Long answer" }), h("option", { value: "choice", text: "Pick one from a list" }), h("option", { value: "yesno", text: "Tick box (yes)" })]);
    type.value = q.type;
    type.addEventListener("change", function () { bridge.snapshot(); q.type = type.value; relayout(); renderProps(sel); });
    body.appendChild(h("p", { class: "small-text", text: "A question you added to the estimate form. Answers show in the form email under “extra answers”." }));
    body.appendChild(field("Question", lab));
    body.appendChild(field("Answer type", type));
    if (q.type === "choice") {
      var ta = h("textarea", { rows: "5" }); ta.value = q.options.join("\n");
      ta.addEventListener("change", function () { bridge.snapshot(); q.options = ta.value.split("\n").map(function (x) { return x.trim(); }).filter(Boolean); relayout(); });
      body.appendChild(field("Choices", ta, "(one per line)"));
    }
    var req = h("input", { type: "checkbox" }); req.checked = q.required;
    req.addEventListener("change", function () { bridge.snapshot(); q.required = req.checked; relayout(); });
    body.appendChild(h("label", { class: "inline" }, [req, "Must be answered"]));
    var mv = function (d) { return function () { var j = i + d; if (j < 0 || j >= list.length) return; bridge.snapshot(); list.splice(j, 0, list.splice(i, 1)[0]); relayout(); renderProps(sel); }; };
    body.appendChild(h("div", { class: "actions" }, [
      h("button", { type: "button", class: "btn secondary small", text: "↑ Up", onclick: mv(-1) }),
      h("button", { type: "button", class: "btn secondary small", text: "↓ Down", onclick: mv(1) }),
      h("button", { type: "button", class: "btn danger small", text: "Remove question", onclick: function () { bridge.removeSelected(); } }),
    ]));
  }
  /* Parts of the page drawn from other tabs or from the Behind the Tile lists. */
  function managedControls(body, sel) {
    var go = function (tab, text, after) { return h("button", { type: "button", class: "btn", text: text, onclick: function () { C.showTab(tab); if (after) after(); } }); };
    if (/^projects/.test(sel.key)) {
      var id = sel.key.split("|")[1];
      body.appendChild(h("p", { class: "small-text", text: "Project photos, titles, descriptions and before & after pairs are managed in the Projects tab, so they stay the same everywhere they show." }));
      body.appendChild(go("projects", id ? "Edit this project" : "Open Projects", function () { if (id) C.selectProjectById(id); }));
      return;
    }
    if (sel.key === "craft") {
      body.appendChild(h("p", { class: "small-text", text: "These close-up photos and their numbered markers are managed in the Behind the Tile tab." }));
      body.appendChild(go("craft", "Open Behind the Tile"));
      return;
    }
    var D = E.win.SS_DATA || {};
    var isLayers = sel.key === "layers";
    var list = (isLayers ? D.layers : D.stages) || [];
    var fields = isLayers ? [["label", "Name", 1], ["summary", "Short line", 2], ["detail", "Details", 3]] : [["label", "Name", 1], ["note", "Caption", 2]];
    var per = isLayers ? 3 : 2, pre = isLayers ? "btt-layers/" : "btt-stages/";
    body.appendChild(h("p", { class: "small-text", text: (isLayers ? "The tile layers diagram." : "The project stages timeline.") + " Changes show on the page after you click Save page." }));
    list.forEach(function (item, i) {
      var box = h("div", { class: "look" }, [h("h3", { text: (isLayers ? "Layer " : "Stage ") + (i + 1) })]);
      fields.forEach(function (f) {
        var key = pre + (i * per + f[2]);
        var inp = f[0] === "detail" ? h("textarea", { rows: "3" }) : h("input", { maxlength: "300" });
        inp.value = Object.prototype.hasOwnProperty.call(S.text, key) ? S.text[key] : item[f[0]] || "";
        inp.addEventListener("change", function () { bridge.snapshot(); var v = inp.value.trim(); if (v) S.text[key] = v; else delete S.text[key]; setEditDirty(true); });
        box.appendChild(field(f[1], inp));
      });
      if (!isLayers) {
        var ik = "btt-stages/i" + (i + 1);
        box.appendChild(h("button", { type: "button", class: "btn secondary small", text: S.images[ik] ? "Change photo" : "Choose a photo", onclick: function () {
          openPicker(false, function (ids) { bridge.snapshot(); S.images[ik] = { media: ids[0], alt: window.SS_LIB.alt(ids[0]) || item.label, fx: 50, fy: 50, zoom: 1 }; setEditDirty(true); toast("Photo set. Click Save page to see it."); renderProps(sel); });
        } }));
        if (S.images[ik]) box.appendChild(h("button", { type: "button", class: "link small-text", text: "Use the original", onclick: function () { bridge.snapshot(); delete S.images[ik]; setEditDirty(true); renderProps(sel); } }));
      }
      body.appendChild(box);
    });
  }
  /* Nothing selected: the page's name in Google and browser tabs. */
  function pageSettings(body) {
    var pl = pageLayout(E.page);
    var doc = E.win.document;
    var md = doc.querySelector('meta[name="description"]');
    pl.meta = pl.meta || { title: "", description: "" };
    var t = h("input", { maxlength: "120" }); t.value = pl.meta.title || doc.title;
    var d = h("textarea", { rows: "3", maxlength: "300" }); d.value = pl.meta.description || (md ? md.getAttribute("content") : "");
    var origT = doc.title, origD = md ? md.getAttribute("content") : "";
    t.addEventListener("change", function () { bridge.snapshot(); pl.meta.title = t.value.trim() === origT ? pl.meta.title : t.value.trim(); setEditDirty(true); });
    d.addEventListener("change", function () { bridge.snapshot(); pl.meta.description = d.value.trim() === origD ? pl.meta.description : d.value.trim(); setEditDirty(true); });
    body.appendChild(h("h3", { text: "This page in Google" }));
    body.appendChild(field("Title", t, "(browser tab and Google)"));
    body.appendChild(field("Description", d, "(the line under the title in Google)"));
  }
  function renderProps(sel, keepFocus) {
    var body = $("ep-body");
    if (keepFocus && body.contains(document.activeElement)) return;
    body.innerHTML = "";
    $("ep-none").hidden = !!sel;
    body.hidden = !sel;
    if (!sel && E.win && !/^p-/.test(E.page)) { body.hidden = false; pageSettings(body); return; }
    if (!sel || !E.win) return;
    var pl = pageLayout(E.page);
    var ms = movesFor(sel.key);
    var ED = E.win.SS_EDITOR;
    var relayout = function () { ED.relayout(); setEditDirty(true); };
    var resetBtn = sel.kind === "section" || sel.kind === "question" ? null : h("button", { type: "button", class: "btn secondary small", text: "Reset position & size", onclick: function () {
      bridge.snapshot();
      if (ms[sel.key]) { ms[sel.key].dx = ms[sel.key].dy = ms[sel.key].w = ms[sel.key].h = 0; }
      relayout();
    } });
    var hideBtn = h("button", { type: "button", class: "btn danger small", text: sel.kind === "section" ? "Hide this section" : "Hide on page", onclick: function () { bridge.removeSelected(); } });
    var unhide = ms[sel.key] && ms[sel.key].hidden ? h("button", { type: "button", class: "btn small", text: "Show again", onclick: function () { bridge.snapshot(); ms[sel.key].hidden = false; relayout(); renderProps(sel); } }) : null;
    if (/^site-/.test(sel.key)) body.appendChild(h("p", { class: "small-text shared-note", text: "This is part of the " + (/^site-hdr/.test(sel.key) ? "top menu bar" : "footer") + ", so changes show on every page." }));

    if (sel.kind === "text") {
      var def = E.defaults[sel.key] || "";
      var changed = Object.prototype.hasOwnProperty.call(S.text, sel.key) && S.text[sel.key] !== def;
      body.appendChild(h("p", { class: "small-text", text: "Double-click the text on the page to type. Ctrl+I makes italics." }));
      if (changed) body.appendChild(h("button", { type: "button", class: "btn secondary small", text: "Undo text change", onclick: function () {
        bridge.snapshot(); delete S.text[sel.key]; ED.setTextLive(sel.key, def); setEditDirty(true); renderProps(sel);
      } }));
      lookControls(body, sel, ms, relayout, "text");
      linkControl(body, sel, ms, relayout);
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
    } else if (sel.kind === "element") {
      var info = ED.infoOf(sel.key);
      body.appendChild(h("p", { class: "small-text", text: info.icon ? "An icon. Pick a different one, change its color or size, or hide it." : "A box on the page (a button, card, form field and so on). Click inside it to pick the words or photo in it." }));
      if (info.icon) iconControl(body, sel, ms, relayout);
      if (info.field) formFieldControls(body, sel, ms, relayout, info);
      lookControls(body, sel, ms, relayout, "element");
      linkControl(body, sel, ms, relayout);
      body.appendChild(h("div", { class: "actions" }, [resetBtn, unhide || hideBtn]));
    } else if (sel.kind === "question") {
      questionControls(body, sel, pl, relayout);
    } else if (sel.kind === "managed") {
      managedControls(body, sel);
    } else if (sel.kind === "section") {
      body.appendChild(h("p", { class: "small-text", text: "A whole section of the page. Click inside it again to pick one thing in it." }));
      lookControls(body, sel, ms, relayout, "section");
      body.appendChild(h("div", { class: "actions" }, [unhide || hideBtn]));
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
    var allMoves = Object.assign({}, pageLayout("site").moves, pl.moves);
    var hidden = Object.keys(allMoves).filter(function (k) { return allMoves[k].hidden; });
    if (hidden.length) body.appendChild(h("p", { class: "muted small-text", text: hidden.length + " item(s) hidden on this page. Tick “Show hidden items” to find them." }));
  }

  /* =====================================================================
     DESIGN: colors, fonts, roundness
     ===================================================================== */
  var D = { theme: null, dirty: false };
  function currentTheme() {
    var t = D.theme || {};
    return { colors: Object.assign({}, t.colors || {}), headingFont: t.headingFont || "", bodyFont: t.bodyFont || "", radius: t.radius == null ? null : t.radius, phone: t.phone || "" };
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
    $("d-phone").value = D.theme.phone || "";
    $("d-phone").oninput = function () { D.theme.phone = $("d-phone").value.trim(); setDesignDirty(true); };
    $("d-radius").oninput = function () { D.theme.radius = Number($("d-radius").value); $("d-radius-v").textContent = $("d-radius").value + " px"; setDesignDirty(true); previewTheme(); };
  }
  function currentThemeFrom(t) {
    t = t || {};
    return { colors: Object.assign({}, t.colors || {}), headingFont: t.headingFont || "", bodyFont: t.bodyFont || "", radius: t.radius == null ? null : t.radius, phone: t.phone || "" };
  }
  function loadDesignFrame() {
    var pg = $("d-page").value;
    $("d-frame").src = pageFile(pg) + "?preview=1";
  }
  $("d-frame").addEventListener("load", function () { setTimeout(previewTheme, 300); setTimeout(previewTheme, 1500); });
  $("d-page").addEventListener("change", loadDesignFrame);
  $("d-save").addEventListener("click", function () {
    var ph = (D.theme.phone || "").replace(/\D/g, "");
    if (D.theme.phone && (ph.length < 10 || ph.length > 15 || !/^[0-9()+\-. ]+$/.test(D.theme.phone))) { toast("That phone number doesn't look right. Use something like (541) 220-8617.", true); return; }
    api("PUT", "/admin/theme", { theme: D.theme }).then(function (doc) {
      if ((D.theme.phone || "") !== (doc.theme.phone || "")) toast("The phone number wasn't saved. Check it and try again.", true);
      S.theme = doc.theme; D.theme = currentThemeFrom(doc.theme); setDesignDirty(false);
      toast("Design saved. The whole site uses it now.");
    }).catch(function (err) { toast(err.message, true); });
  });
  $("d-reset").addEventListener("click", function () {
    if (!confirm("Go back to the original colors and fonts? (Click Save design to make it permanent.)")) return;
    D.theme = { colors: {}, headingFont: "", bodyFont: "", radius: null, phone: D.theme && D.theme.phone || "" };
    setDesignDirty(true); renderDesign(); previewTheme();
  });

  /* =====================================================================
     PAGES the owner adds (stored in pages.json, drawn by page.html)
     ===================================================================== */
  var KINDS = [
    ["head", "Page heading"], ["text", "Heading + words"], ["split", "Words + photo"], ["split-rev", "Photo + words"],
    ["photo", "Big photo"], ["cards", "Three points side by side"], ["cta", "Estimate button + phone"], ["blank", "Empty space (place your own things)"],
  ];
  var PRESETS = { basic: ["head", "split", "cta"], text: ["head", "text"], blank: ["head"] };
  var RESERVED = ["admin", "api", "index", "page", "assets", "images", "projects", "craftsmanship", "netlify"];
  function slugify(t) {
    var base = String(t).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30).replace(/-+$/, "") || "page";
    if (RESERVED.indexOf(base) >= 0) base += "-page";
    var slug = base, i = 2;
    while ((S.pages || []).some(function (p) { return p.slug === slug; })) slug = base.slice(0, 27) + "-" + i++;
    return slug;
  }
  function savePages(msg) {
    return api("PUT", "/admin/pages", { pages: S.pages }).then(function (doc) {
      S.pages = doc.pages;
      fillPageSelects();
      renderPages();
      if (msg) toast(msg);
    }).catch(function (err) { toast(err.message, true); });
  }
  function renderPages() {
    var box = $("pg-list");
    if (!box) return;
    box.innerHTML = "";
    if (!(S.pages || []).length) { box.appendChild(h("p", { class: "muted card", text: "No added pages yet." })); return; }
    S.pages.forEach(function (p, idx) {
      var title = h("input", { maxlength: "80", "aria-label": "Page name" }); title.value = p.title;
      title.addEventListener("change", function () { p.title = title.value.trim() || p.title; savePages("Page name saved."); });
      var desc = h("input", { maxlength: "300", "aria-label": "Search engine description", placeholder: "One sentence for Google (optional)" }); desc.value = p.description || "";
      desc.addEventListener("change", function () { p.description = desc.value.trim(); savePages("Saved."); });
      var check = function (prop, label) {
        var c = h("input", { type: "checkbox" }); c.checked = !!p[prop];
        c.addEventListener("change", function () { p[prop] = c.checked; savePages("Saved."); });
        return h("label", { class: "inline" }, [c, label]);
      };
      var secs = h("ol", { class: "pg-sections" });
      p.sections.forEach(function (sec, i) {
        var name = (KINDS.filter(function (k) { return k[0] === sec.kind; })[0] || [0, sec.kind])[1];
        var btn = function (text, label, fn, disabled) { var b = h("button", { type: "button", class: "btn secondary small", text: text, "aria-label": label, onclick: fn }); b.disabled = !!disabled; return b; };
        var alt = h("input", { type: "checkbox" }); alt.checked = !!sec.alt;
        alt.addEventListener("change", function () { sec.alt = alt.checked; savePages(); });
        secs.appendChild(h("li", {}, [
          h("span", { class: "grow", text: name }),
          sec.kind === "cta" ? null : h("label", { class: "inline small-text" }, [alt, "Tinted background"]),
          btn("↑", "Move up", function () { p.sections.splice(i - 1, 0, p.sections.splice(i, 1)[0]); savePages(); }, i === 0),
          btn("↓", "Move down", function () { p.sections.splice(i + 1, 0, p.sections.splice(i, 1)[0]); savePages(); }, i === p.sections.length - 1),
          btn("✕", "Remove block", function () { if (confirm("Remove the “" + name + "” block from this page?")) { p.sections.splice(i, 1); savePages("Block removed."); } }),
        ]));
      });
      var kind = h("select", { "aria-label": "Block to add" });
      KINDS.forEach(function (k) { kind.appendChild(h("option", { value: k[0], text: k[1] })); });
      kind.value = "text";
      var addSec = h("button", { type: "button", class: "btn secondary small", text: "+ Add block", onclick: function () {
        if (p.sections.length >= 40) { toast("That's the most blocks one page can have.", true); return; }
        var id = 1; while (p.sections.some(function (x) { return x.id === id; })) id++;
        if (id > 99) { toast("This page has used up its blocks. Make a new page instead.", true); return; }
        p.sections.push({ id: id, kind: kind.value, alt: false });
        savePages("Block added at the bottom of the page.");
      } });
      var url = "/p/" + p.slug;
      box.appendChild(h("div", { class: "card pg-card" }, [
        h("div", { class: "list-head" }, [h("h2", { text: p.title }), h("a", { href: url, target: "_blank", rel: "noopener", text: location.host + url })]),
        h("div", { class: "row-inline" }, [field("Page name", title), field("Description", desc, "(for Google)")]),
        h("div", { class: "row-inline" }, [check("menu", "Show in the top menu"), check("footer", "Show in the footer"), check("draft", "Hidden (only you can see it)")]),
        h("h3", { text: "Blocks, top to bottom" }),
        secs,
        h("div", { class: "row-inline" }, [kind, addSec]),
        h("div", { class: "actions" }, [
          h("button", { type: "button", class: "btn", text: "Design this page", onclick: function () { fillPageSelects(); $("e-page").value = "p-" + p.slug; C.showTab("edit"); loadFrame("p-" + p.slug); } }),
          h("button", { type: "button", class: "btn danger small", text: "Delete page", onclick: function () { deletePage(idx); } }),
        ]),
      ]));
    });
  }
  function deletePage(idx) {
    var p = S.pages[idx];
    if (!confirm("Delete the page “" + p.title + "” and everything typed on it? This can't be undone (unless you restore a backup).")) return;
    var pre = "p-" + p.slug + "/";
    S.pages.splice(idx, 1);
    Object.keys(S.text).forEach(function (k) { if (k.indexOf(pre) === 0) delete S.text[k]; });
    Object.keys(S.images).forEach(function (k) { if (k.indexOf(pre) === 0) delete S.images[k]; });
    if (S.layout && S.layout.pages) delete S.layout.pages["p-" + p.slug];
    Promise.all([
      api("PUT", "/admin/text", { text: S.text }),
      api("PUT", "/admin/images", { images: S.images }),
      api("PUT", "/admin/layout", { pages: S.layout.pages }),
    ]).then(function (r) { S.text = r[0].text; S.images = r[1].images; S.layout = r[2]; return savePages("Page deleted."); })
      .catch(function (err) { toast(err.message, true); });
    if (E.page === "p-" + p.slug) { $("e-page").value = "index"; frame.removeAttribute("src"); }
  }
  $("pg-add").addEventListener("click", function () {
    var t = $("pg-title").value.trim();
    if (!t) { toast("Give the page a name first.", true); $("pg-title").focus(); return; }
    S.pages = S.pages || [];
    if (S.pages.length >= 40) { toast("That's the most pages the dashboard can hold.", true); return; }
    var p = { slug: slugify(t), title: t, description: "", menu: false, footer: false, draft: false,
      sections: PRESETS[$("pg-preset").value].map(function (k, i) { return { id: i + 1, kind: k, alt: false }; }) };
    S.pages.push(p);
    $("pg-title").value = "";
    savePages("Page added. Click “Design this page” to make it yours.");
  });

  /* ----- hooks from admin.js ----- */
  window.addEventListener("beforeunload", function (e) { if (E.dirty || D.dirty) { e.preventDefault(); e.returnValue = ""; } });
  window.SS_STUDIO = {
    loaded: function () {
      renderAllLib();
      fillPageSelects();
      renderPages();
      D.theme = null;
    },
    tabShown: function (name) {
      if (name === "edit" && !frame.getAttribute("src")) loadFrame($("e-page").value);
      if (name === "library") renderAllLib();
      if (name === "pages") renderPages();
      if (name === "design") { renderDesign(); if (!$("d-frame").getAttribute("src")) loadDesignFrame(); }
    },
  };
})();
