/* Shower & Space site admin (/admin). Talks to /api/* (netlify/lib/core.mjs).
   Everything the owner types is shown with textContent, never as HTML. */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var LINKS = (window.SS_SITE && window.SS_SITE.links) || [["", "(none)"]];
  var CAT = (window.SS_SITE && window.SS_SITE.categories) || { bathrooms: "Bathrooms", kitchens: "Kitchens", other: "Other" };

  /* ---------- tiny DOM helper ---------- */
  function h(tag, props, kids) {
    var el = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      var v = props[k];
      if (k === "text") el.textContent = v;
      else if (k === "class") el.className = v;
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, "");
      else if (v !== false && v != null) el.setAttribute(k, v);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  }
  function fillLinks(select, value) {
    select.innerHTML = "";
    var list = LINKS.slice();
    if (value && !list.some(function (l) { return l[0] === value; })) list.push([value, value]);
    list.forEach(function (l) { select.appendChild(h("option", { value: l[0], text: l[1] })); });
    select.value = value || "";
  }

  var toastTimer;
  function toast(msg, bad) {
    var t = $("toast");
    t.textContent = msg;
    t.className = "toast" + (bad ? " bad" : "");
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, bad ? 7000 : 3500);
  }

  /* ---------- API ---------- */
  function api(method, path, body, raw) {
    var opts = { method: method, credentials: "same-origin", headers: {} };
    if (method !== "GET") opts.headers["x-ss-admin"] = "1";
    if (raw) { opts.body = body; opts.headers["content-type"] = body.type || "application/octet-stream"; }
    else if (body !== undefined) { opts.body = JSON.stringify(body); opts.headers["content-type"] = "application/json"; }
    return fetch("/api" + path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.status === 401 && path !== "/login") { showLogin("You were logged out. Please log in again."); }
        if (!r.ok) throw new Error(data.error || "The server answered " + r.status);
        return data;
      });
    });
  }

  /* ---------- photos: shrink in the browser, then upload ---------- */
  function toBlob(canvas, type, q) {
    return new Promise(function (res) { canvas.toBlob(res, type, q); });
  }
  function shrink(file, size) {
    var MAX = 2000;
    return createImageBitmap(file, { imageOrientation: "from-image" }).catch(function () {
      throw new Error("“" + file.name + "” can't be opened by this browser. Save it as a JPG and try again.");
    }).then(function (bmp) {
      var scale = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
      var c = document.createElement("canvas");
      c.width = Math.round(bmp.width * scale);
      c.height = Math.round(bmp.height * scale);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      if (size) { size.w = c.width; size.h = c.height; }
      return toBlob(c, "image/webp", 0.82).then(function (b) {
        if (b && b.type === "image/webp") return b;
        return toBlob(c, "image/jpeg", 0.85);
      });
    });
  }
  function uploadFile(file, id, folderName) {
    var size = { w: 0, h: 0 };
    return shrink(file, size).then(function (blob) {
      return api("POST", "/admin/media" + (id ? "?id=" + encodeURIComponent(id) : ""), blob, true);
    }).then(function (r) {
      /* Every upload also lands in the photo library, so it can be reused anywhere. */
      if (window.SS_LIB && !id) window.SS_LIB.register(r.id, file.name, folderName, size);
      return r;
    });
  }
  var mediaSrc = function (id) { return "/api/media/" + id; };

  /* ---------- state ---------- */
  var S = {
    projects: [], projectsFromServer: false, sel: -1, pDirty: false,
    text: {}, tDirty: false, tDefaults: {},
    craft: [], craftFromServer: false, csel: -1, msel: -1, cDirty: false,
  };
  function setDirty(kind, on) {
    S[kind + "Dirty"] = on;
    var el = $({ p: "projects-dirty", t: "text-dirty", c: "craft-dirty" }[kind]);
    if (el) el.hidden = !on;
  }
  window.addEventListener("beforeunload", function (e) {
    if (S.pDirty || S.tDirty || S.cDirty) { e.preventDefault(); e.returnValue = ""; }
  });
  var newId = function (title) {
    var base = String(title || "project").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "project";
    return base + "-" + Math.random().toString(36).slice(2, 6);
  };

  /* ---------- start ---------- */
  function showOnly(id) {
    ["login-view", "setup-view", "offline-view"].forEach(function (v) { $(v).hidden = v !== id; });
    document.querySelectorAll(".tab").forEach(function (t) { t.hidden = true; });
    $("tabs").hidden = true;
    $("logout").hidden = true;
  }
  function showLogin(note) {
    showOnly("login-view");
    if (note) $("login-error").textContent = note;
    $("login-user").focus();
  }
  function start() {
    if (location.protocol === "file:") { showOnly("offline-view"); return; }
    fetch("/api/me", { credentials: "same-origin" })
      .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
      .then(function (me) {
        if (!me.configured) showOnly("setup-view");
        else if (!me.loggedIn) showLogin();
        else loadAll();
      })
      .catch(function () { showOnly("offline-view"); });
  }
  $("login-form").addEventListener("submit", function (e) {
    e.preventDefault();
    $("login-error").textContent = "";
    api("POST", "/login", { username: $("login-user").value, password: $("login-pass").value })
      .then(function () { $("login-pass").value = ""; loadAll(); })
      .catch(function (err) { $("login-error").textContent = err.message; });
  });
  $("logout").addEventListener("click", function () {
    api("POST", "/logout", {}).then(function () { showLogin("You're logged out."); });
  });

  function loadAll() {
    showOnly(null);
    $("tabs").hidden = false;
    $("logout").hidden = false;
    return api("GET", "/admin/data").then(function (d) {
      S.projectsFromServer = !!d.projects;
      S.projects = d.projects ? d.projects.projects : [];
      S.text = (d.text && d.text.text) || {};
      S.craftFromServer = !!d.craft;
      S.craft = d.craft ? d.craft.craft : staticCraft();
      S.library = d.library || { folders: [], items: [] };
      S.images = (d.images && d.images.images) || {};
      S.theme = d.theme ? d.theme.theme : null;
      S.layout = d.layout || { pages: {} };
      S.pages = (d.pages && d.pages.pages) || [];
      if (window.SS_STUDIO) window.SS_STUDIO.loaded();
      $("import-box").hidden = S.projectsFromServer;
      renderProjectList();
      selectProject(S.projects.length ? 0 : -1);
      renderCraftList();
      selectCraft(S.craft.length ? 0 : -1);
      showTab(location.hash.replace("#", "") || "edit");
    }).catch(function (err) { toast(err.message, true); });
  }

  /* ---------- tabs ---------- */
  function showTab(name) {
    if (!$("tab-" + name)) name = "projects";
    document.querySelectorAll("[data-tab]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-tab") === name ? "true" : "false"); });
    document.querySelectorAll(".tab").forEach(function (t) { t.hidden = t.id !== "tab-" + name; });
    if (name === "text" && !$("t-fields").childNodes.length) loadTextPage();
    if (window.SS_STUDIO) window.SS_STUDIO.tabShown(name);
    history.replaceState(null, "", "#" + name);
  }
  document.querySelectorAll("[data-tab]").forEach(function (b) {
    b.addEventListener("click", function () { showTab(b.getAttribute("data-tab")); });
  });

  /* =====================================================================
     PROJECTS
     ===================================================================== */
  function cur() { return S.projects[S.sel]; }

  function renderProjectList() {
    var ol = $("plist");
    ol.innerHTML = "";
    if (!S.projects.length) ol.appendChild(h("li", { class: "muted" }, [h("span", { class: "pick", text: "No projects yet." })]));
    S.projects.forEach(function (p, i) {
      ol.appendChild(h("li", { class: i === S.sel ? "sel" : "" }, [
        h("button", { type: "button", class: "pick", onclick: function () { selectProject(i); } }, [
          p.title || "(untitled)",
          h("span", { class: "badge " + (p.status === "published" ? "pub" : "draft"), text: p.status === "published" ? "On site" : "Draft" }),
          h("small", { text: CAT[p.category] + " · " + p.photos.length + (p.photos.length === 1 ? " photo" : " photos") }),
        ]),
        h("button", { type: "button", class: "mv", title: "Move up", "aria-label": "Move " + p.title + " up", onclick: function () { moveProject(i, -1); } }, ["↑"]),
        h("button", { type: "button", class: "mv", title: "Move down", "aria-label": "Move " + p.title + " down", onclick: function () { moveProject(i, 1); } }, ["↓"]),
      ]));
    });
  }
  function moveProject(i, d) {
    var j = i + d;
    if (j < 0 || j >= S.projects.length) return;
    var t = S.projects[i]; S.projects[i] = S.projects[j]; S.projects[j] = t;
    if (S.sel === i) S.sel = j; else if (S.sel === j) S.sel = i;
    setDirty("p", true);
    renderProjectList();
  }
  function selectProject(i) {
    S.sel = i;
    renderProjectList();
    var p = cur();
    $("pedit-empty").hidden = !!p;
    $("pedit-form").hidden = !p;
    if (!p) return;
    $("p-title").value = p.title;
    $("p-category").value = p.category;
    $("p-location").value = p.location || "";
    $("p-label").value = p.label || "";
    $("p-description").value = p.description || "";
    document.querySelectorAll('input[name="p-status"]').forEach(function (r) { r.checked = r.value === p.status; });
    renderPhotos();
  }
  function bindField(id, key) {
    $(id).addEventListener("input", function () {
      var p = cur(); if (!p) return;
      p[key] = $(id).value;
      setDirty("p", true);
      if (key === "title") renderProjectList();
    });
  }
  bindField("p-title", "title");
  bindField("p-location", "location");
  bindField("p-label", "label");
  bindField("p-description", "description");
  $("p-category").addEventListener("change", function () { cur().category = $("p-category").value; setDirty("p", true); renderProjectList(); });
  document.querySelectorAll('input[name="p-status"]').forEach(function (r) {
    r.addEventListener("change", function () { cur().status = r.value; setDirty("p", true); renderProjectList(); renderPhotos(); });
  });

  function renderPhotos() {
    var p = cur();
    var ol = $("photos");
    ol.innerHTML = "";
    var ba = p.beforeAfter || {};
    p.photos.forEach(function (ph, i) {
      var alt = h("input", { value: ph.alt || "", placeholder: "Describe the photo (optional)", "aria-label": "Description of photo " + (i + 1), maxlength: "200" });
      alt.addEventListener("input", function () { ph.alt = alt.value; setDirty("p", true); });
      ol.appendChild(h("li", {}, [
        h("img", { src: mediaSrc(ph.id), alt: "", loading: "lazy" }),
        i === 0 ? h("span", { class: "cover-tag", text: "Cover photo" }) : null,
        alt,
        h("div", { class: "tools" }, [
          h("button", { type: "button", title: "Move earlier", "aria-label": "Move photo " + (i + 1) + " earlier", onclick: function () { movePhoto(i, -1); } }, ["←"]),
          h("button", { type: "button", title: "Move later", "aria-label": "Move photo " + (i + 1) + " later", onclick: function () { movePhoto(i, 1); } }, ["→"]),
          i ? h("button", { type: "button", onclick: function () { movePhoto(i, -i); } }, ["Make cover"]) : null,
          h("button", { type: "button", "aria-pressed": ba.before === ph.id ? "true" : "false", onclick: function () { setBA("before", ph.id); } }, ["Before"]),
          h("button", { type: "button", "aria-pressed": ba.after === ph.id ? "true" : "false", onclick: function () { setBA("after", ph.id); } }, ["After"]),
          h("button", { type: "button", class: "rm", onclick: function () { removePhoto(i); } }, ["Remove"]),
        ]),
      ]));
    });
    var pair = p.beforeAfter && p.beforeAfter.before && p.beforeAfter.after;
    $("p-onhome").checked = !!p.onHome;
    $("p-onhome").disabled = !pair || p.status !== "published";
    $("p-onhome-note").textContent = !pair
      ? "Mark one photo Before and one After to use this option."
      : p.status !== "published" ? "Publish the project first to use it on the homepage." : "Only one project can be on the homepage; choosing this one replaces the other.";
  }
  function movePhoto(i, d) {
    var p = cur(), j = i + d;
    if (j < 0 || j >= p.photos.length) return;
    var item = p.photos.splice(i, 1)[0];
    p.photos.splice(j, 0, item);
    setDirty("p", true); renderPhotos();
  }
  function setBA(which, id) {
    var p = cur();
    p.beforeAfter = p.beforeAfter || {};
    var other = which === "before" ? "after" : "before";
    p.beforeAfter[which] = p.beforeAfter[which] === id ? null : id;
    if (p.beforeAfter[other] === id) p.beforeAfter[other] = null;
    if (!p.beforeAfter.before && !p.beforeAfter.after) p.beforeAfter = null;
    if (!(p.beforeAfter && p.beforeAfter.before && p.beforeAfter.after)) p.onHome = false;
    setDirty("p", true); renderPhotos();
  }
  function removePhoto(i) {
    var p = cur();
    var id = p.photos[i].id;
    p.photos.splice(i, 1);
    if (p.beforeAfter && (p.beforeAfter.before === id || p.beforeAfter.after === id)) setBA(p.beforeAfter.before === id ? "before" : "after", id);
    setDirty("p", true); renderPhotos(); renderProjectList();
  }
  $("p-onhome").addEventListener("change", function () {
    var on = $("p-onhome").checked;
    S.projects.forEach(function (p) { p.onHome = false; });
    cur().onHome = on;
    setDirty("p", true);
  });

  /* uploads */
  function addPhotos(files) {
    var p = cur();
    if (!p) return;
    files = Array.prototype.filter.call(files, function (f) { return /^image\//.test(f.type) || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name); });
    if (!files.length) return;
    var done = 0, failed = [];
    var prog = $("p-progress");
    prog.textContent = "Uploading 0 of " + files.length + "…";
    return files.reduce(function (chain, f) {
      return chain.then(function () {
        return uploadFile(f, null, "Projects/" + (p.title || "Untitled")).then(function (r) {
          p.photos.push({ id: r.id, alt: "" });
          renderPhotos();
        }).catch(function (err) { failed.push(err.message); }).then(function () {
          done += 1;
          prog.textContent = "Uploading " + done + " of " + files.length + "…";
        });
      });
    }, Promise.resolve()).then(function () {
      setDirty("p", true);
      renderProjectList();
      prog.textContent = failed.length ? failed.join(" ") : "Uploaded. Click Save changes to keep them.";
      if (failed.length) toast(failed[0], true);
    });
  }
  $("p-pick").addEventListener("click", function () { $("p-files").click(); });
  $("p-files").addEventListener("change", function () { addPhotos($("p-files").files); $("p-files").value = ""; });
  var drop = $("drop");
  ["dragenter", "dragover"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); }); });
  ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); }); });
  drop.addEventListener("drop", function (e) { addPhotos(e.dataTransfer.files); });

  $("new-project").addEventListener("click", function () {
    S.projects.unshift({ id: newId("new-project"), title: "New project", category: "bathrooms", location: "", label: "", description: "", status: "draft", photos: [], beforeAfter: null, onHome: false });
    setDirty("p", true);
    selectProject(0);
    $("p-title").focus();
    $("p-title").select();
  });
  $("delete-project").addEventListener("click", function () {
    var p = cur();
    if (!p || !confirm('Delete the project "' + p.title + '"? It disappears from the website when you save.')) return;
    S.projects.splice(S.sel, 1);
    setDirty("p", true);
    selectProject(Math.min(S.sel, S.projects.length - 1));
  });
  function saveProjects() {
    var bad = S.projects.filter(function (p) { return !String(p.title || "").trim(); });
    if (bad.length) { toast("Every project needs a title.", true); return Promise.reject(new Error("title")); }
    /* A new project's web address follows its title the first time it is saved. */
    S.projects.forEach(function (p) {
      if (/^new-project-/.test(p.id) && p.title !== "New project") p.id = newId(p.title);
    });
    $("save-projects").disabled = true;
    return api("PUT", "/admin/projects", { projects: S.projects }).then(function (doc) {
      var selId = cur() && cur().id;
      S.projects = doc.projects;
      S.projectsFromServer = true;
      $("import-box").hidden = true;
      setDirty("p", false);
      var idx = S.projects.findIndex(function (p) { return p.id === selId; });
      selectProject(idx >= 0 ? idx : Math.min(S.sel, S.projects.length - 1));
      toast("Saved. The website shows the change now.");
    }).catch(function (err) { if (err.message !== "title") toast(err.message, true); throw err; })
      .finally(function () { $("save-projects").disabled = false; });
  }
  $("save-projects").addEventListener("click", function () { saveProjects().catch(function () {}); });
  $("preview-project").addEventListener("click", function () {
    var p = cur(); if (!p) return;
    var go = function () { window.open("/project.html?id=" + encodeURIComponent(p.id) + "&preview=1", "_blank", "noopener"); };
    if (S.pDirty) saveProjects().then(go).catch(function () {}); else go();
  });

  /* Import the projects that are built into the site files (projects/ folders). */
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement("script");
      s.src = src + "?t=" + Date.now();
      s.onload = res; s.onerror = function () { rej(new Error("Couldn't load " + src)); };
      document.head.appendChild(s);
    });
  }
  $("import-static").addEventListener("click", function () {
    var btn = $("import-static");
    btn.disabled = true;
    loadScript("/assets/js/projects-data.js").then(function () {
      var list = window.SS_PROJECTS || [];
      var total = list.reduce(function (n, p) { return n + p.photos.length; }, 0), done = 0;
      var out = [];
      return list.reduce(function (chain, sp) {
        return chain.then(function () {
          var proj = { id: sp.id.replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(0, 60), title: sp.title, category: sp.category, location: sp.location || "", label: sp.label || "", description: sp.description || "", status: "published", photos: [], beforeAfter: null, onHome: false };
          return sp.photos.reduce(function (c2, ph) {
            return c2.then(function () {
              return fetch("/" + ph.src).then(function (r) { if (!r.ok) throw new Error("missing " + ph.src); return r.blob(); })
                .then(function (b) { return uploadFile(new File([b], ph.src.split("/").pop(), { type: b.type }), null, "Projects/" + sp.title); })
                .then(function (r) { proj.photos.push({ id: r.id, alt: /photo \d+ of \d+$/.test(ph.alt) ? "" : ph.alt }); })
                .catch(function () { /* a missing photo is skipped */ })
                .then(function () { done += 1; btn.textContent = "Importing photo " + done + " of " + total + "…"; });
            });
          }, Promise.resolve()).then(function () { if (proj.photos.length) out.push(proj); });
        });
      }, Promise.resolve()).then(function () {
        S.projects = out.concat(S.projects);
        return saveProjects();
      });
    }).then(function () {
      toast("Imported. These projects are now managed here.");
      btn.textContent = "Import the current projects";
    }).catch(function (err) {
      toast(err.message, true);
      btn.disabled = false;
      btn.textContent = "Import the current projects";
    });
  });

  /* =====================================================================
     PAGE TEXT
     ===================================================================== */
  function fromHTML(el) {
    var out = "";
    el.childNodes.forEach(function (n) {
      if (n.nodeType === 3) out += n.textContent;
      else if (n.nodeName === "BR") out += "\n";
      else if (n.nodeName === "EM" || n.nodeName === "I") out += "*" + n.textContent + "*";
      else out += n.textContent;
    });
    return out.replace(/[ \t]*\n[ \t]*/g, "\n").replace(/[ \t\r]+/g, " ").trim();
  }
  var KIND = { H1: "Page heading", H2: "Heading", H3: "Small heading", H4: "Small heading", P: "Paragraph", LI: "List item", SPAN: "Question", FIGCAPTION: "Caption", BLOCKQUOTE: "Quote", DT: "Term", DD: "Description" };
  function loadTextPage() {
    var page = $("t-page").value;
    var box = $("t-fields");
    box.textContent = "Loading…";
    $("t-view").href = "/" + (page === "index" ? "" : page + ".html");
    fetch("/" + page + ".html", { cache: "no-store" }).then(function (r) { return r.text(); }).then(function (html) {
      var doc = new DOMParser().parseFromString(html, "text/html");
      box.innerHTML = "";
      var group = null;
      doc.querySelectorAll("[data-edit]").forEach(function (el) {
        var key = el.getAttribute("data-edit");
        var def = fromHTML(el);
        S.tDefaults[key] = def;
        if (/^H[12]$/.test(el.nodeName) || !group) {
          group = h("div", { class: "group" }, [h("h3", { text: el.nodeName === "H1" || el.nodeName === "H2" ? def.replace(/\*/g, "") : "Top of page" })]);
          box.appendChild(group);
        }
        var value = Object.prototype.hasOwnProperty.call(S.text, key) ? S.text[key] : def;
        var ta = h("textarea", { rows: String(Math.min(8, Math.max(1, Math.ceil(value.length / 90) + (value.match(/\n/g) || []).length))), "aria-label": (KIND[el.nodeName] || "Text") + ": " + def.slice(0, 60) });
        ta.value = value;
        var tag = h("span", { class: "changed-tag", text: "Changed" });
        var undo = h("button", { type: "button", class: "link", text: "Undo change" });
        var field = h("div", { class: "tfield" }, [h("div", { class: "meta" }, [h("span", { text: KIND[el.nodeName] || "Text" }), h("span", {}, [tag, " ", undo])]), ta]);
        var sync = function () {
          var changed = ta.value.trim() !== def;
          field.classList.toggle("changed", changed);
          tag.hidden = !changed; undo.hidden = !changed;
        };
        ta.addEventListener("input", function () {
          if (ta.value.trim() === def || !ta.value.trim()) delete S.text[key]; else S.text[key] = ta.value.trim();
          setDirty("t", true); sync();
        });
        undo.addEventListener("click", function () { ta.value = def; delete S.text[key]; setDirty("t", true); sync(); });
        sync();
        group.appendChild(field);
      });
      if (!box.childNodes.length) box.textContent = "This page has no editable text.";
    }).catch(function () { box.textContent = "Couldn't load that page."; });
  }
  $("t-page").addEventListener("change", loadTextPage);
  $("save-text").addEventListener("click", function () {
    api("PUT", "/admin/text", { text: S.text }).then(function (doc) {
      S.text = doc.text; setDirty("t", false);
      toast("Text saved. The website shows it now.");
    }).catch(function (err) { toast(err.message, true); });
  });

  /* =====================================================================
     BEHIND THE TILE (markers)
     ===================================================================== */
  function staticCraft() {
    return (window.SS_CRAFT || []).map(function (c) {
      return { id: c.id, title: c.title, alt: c.alt || "", service: c.service || "", serviceHref: c.serviceHref || "", image: c.image, mediaId: "", markers: (c.markers || []).map(function (m) { return { x: m.x, y: m.y, title: m.title || "", detail: m.detail || "", link: m.link || "", body: m.body || "" }; }) };
    });
  }
  function ccur() { return S.craft[S.csel]; }
  function renderCraftList() {
    var ol = $("clist");
    ol.innerHTML = "";
    S.craft.forEach(function (c, i) {
      ol.appendChild(h("li", { class: i === S.csel ? "sel" : "" }, [
        h("button", { type: "button", class: "pick", onclick: function () { selectCraft(i); } }, [c.title, h("small", { text: c.markers.length + (c.markers.length === 1 ? " marker" : " markers") })]),
        h("button", { type: "button", class: "mv", "aria-label": "Move " + c.title + " up", onclick: function () { moveCraft(i, -1); } }, ["↑"]),
        h("button", { type: "button", class: "mv", "aria-label": "Move " + c.title + " down", onclick: function () { moveCraft(i, 1); } }, ["↓"]),
      ]));
    });
  }
  function moveCraft(i, d) {
    var j = i + d;
    if (j < 0 || j >= S.craft.length) return;
    var t = S.craft[i]; S.craft[i] = S.craft[j]; S.craft[j] = t;
    if (S.csel === i) S.csel = j; else if (S.csel === j) S.csel = i;
    setDirty("c", true); renderCraftList();
  }
  function selectCraft(i) {
    S.csel = i; S.msel = -1;
    renderCraftList();
    var c = ccur();
    $("c-empty").hidden = !!c;
    $("c-form").hidden = !c;
    if (!c) return;
    $("c-title").value = c.title;
    $("c-alt").value = c.alt;
    $("c-service").value = c.service;
    fillLinks($("c-serviceHref"), c.serviceHref);
    $("c-img").src = c.mediaId ? mediaSrc(c.mediaId) : "/" + c.image;
    renderMarkers();
  }
  [["c-title", "title"], ["c-alt", "alt"], ["c-service", "service"]].forEach(function (f) {
    $(f[0]).addEventListener("input", function () { ccur()[f[1]] = $(f[0]).value; setDirty("c", true); if (f[1] === "title") renderCraftList(); });
  });
  $("c-serviceHref").addEventListener("change", function () { ccur().serviceHref = $("c-serviceHref").value; setDirty("c", true); });

  function renderMarkers() {
    var c = ccur(), box = $("c-markers");
    box.innerHTML = "";
    c.markers.forEach(function (m, i) {
      var b = h("button", {
        type: "button",
        class: "cmark" + (i === S.msel ? " sel" : "") + (m.title && m.body ? "" : " incomplete"),
        style: "left:" + m.x + "%;top:" + m.y + "%",
        "aria-label": "Marker " + (i + 1) + (m.title ? ": " + m.title : ""),
        text: String(i + 1),
      });
      b.addEventListener("pointerdown", function (e) { startDrag(e, i); });
      b.addEventListener("click", function (e) { e.stopPropagation(); });
      b.addEventListener("keydown", function (e) {
        var step = e.shiftKey ? 2 : 0.5, k = e.key;
        if (k === "ArrowLeft") m.x -= step; else if (k === "ArrowRight") m.x += step; else if (k === "ArrowUp") m.y -= step; else if (k === "ArrowDown") m.y += step; else return;
        e.preventDefault();
        m.x = Math.max(0, Math.min(100, Math.round(m.x * 10) / 10)); m.y = Math.max(0, Math.min(100, Math.round(m.y * 10) / 10));
        setDirty("c", true); renderMarkers(); box.children[i].focus();
      });
      box.appendChild(b);
    });
    var m = c.markers[S.msel];
    $("m-form").hidden = !m;
    if (m) {
      $("m-heading").textContent = "Marker " + (S.msel + 1);
      $("m-title").value = m.title; $("m-detail").value = m.detail; $("m-body").value = m.body;
      fillLinks($("m-link"), m.link);
    }
  }
  function pct(e) {
    var r = $("c-img").getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(100, Math.round(((e.clientX - r.left) / r.width) * 1000) / 10)),
      y: Math.max(0, Math.min(100, Math.round(((e.clientY - r.top) / r.height) * 1000) / 10)),
    };
  }
  var drag = null;
  function startDrag(e, i) {
    e.preventDefault();
    S.msel = i;
    drag = { i: i, moved: false };
    $("c-photo").setPointerCapture(e.pointerId);
    renderMarkers();
  }
  $("c-photo").addEventListener("pointermove", function (e) {
    if (!drag) return;
    var p = pct(e), m = ccur().markers[drag.i];
    m.x = p.x; m.y = p.y; drag.moved = true;
    var b = $("c-markers").children[drag.i];
    b.style.left = p.x + "%"; b.style.top = p.y + "%";
  });
  $("c-photo").addEventListener("pointerup", function () {
    if (drag && drag.moved) setDirty("c", true);
    var was = drag; drag = null;
    if (was) { renderMarkers(); $("m-title").focus(); }
  });
  $("c-photo").addEventListener("click", function (e) {
    if (e.target.closest(".cmark")) return;
    var c = ccur(), p = pct(e);
    c.markers.push({ x: p.x, y: p.y, title: "", detail: "", link: "", body: "" });
    S.msel = c.markers.length - 1;
    setDirty("c", true); renderMarkers(); renderCraftList();
    $("m-title").focus();
  });
  [["m-title", "title"], ["m-detail", "detail"], ["m-body", "body"]].forEach(function (f) {
    $(f[0]).addEventListener("input", function () {
      var m = ccur().markers[S.msel]; m[f[1]] = $(f[0]).value; setDirty("c", true);
      var b = $("c-markers").children[S.msel];
      if (b) b.classList.toggle("incomplete", !(m.title && m.body));
    });
  });
  $("m-link").addEventListener("change", function () { ccur().markers[S.msel].link = $("m-link").value; setDirty("c", true); });
  function moveMarker(d) {
    var ms = ccur().markers, i = S.msel, j = i + d;
    if (j < 0 || j >= ms.length) return;
    var t = ms[i]; ms[i] = ms[j]; ms[j] = t; S.msel = j;
    setDirty("c", true); renderMarkers();
  }
  $("m-up").addEventListener("click", function () { moveMarker(-1); });
  $("m-down").addEventListener("click", function () { moveMarker(1); });
  $("m-del").addEventListener("click", function () {
    if (!confirm("Delete marker " + (S.msel + 1) + "?")) return;
    ccur().markers.splice(S.msel, 1); S.msel = -1;
    setDirty("c", true); renderMarkers(); renderCraftList();
  });
  $("c-replace").addEventListener("click", function () { $("c-replace-file").click(); });
  $("c-replace-file").addEventListener("change", function () {
    var f = $("c-replace-file").files[0]; $("c-replace-file").value = "";
    if (!f) return;
    toast("Uploading photo…");
    uploadFile(f, null, "Behind the Tile").then(function (r) {
      var c = ccur(); c.mediaId = r.id; c.image = "";
      setDirty("c", true); selectCraft(S.csel);
      toast("Photo replaced. Check the markers still sit in the right places, then save.");
    }).catch(function (err) { toast(err.message, true); });
  });
  $("c-new").addEventListener("click", function () { $("c-new-file").click(); });
  $("c-new-file").addEventListener("change", function () {
    var f = $("c-new-file").files[0]; $("c-new-file").value = "";
    if (!f) return;
    toast("Uploading photo…");
    uploadFile(f, null, "Behind the Tile").then(function (r) {
      S.craft.push({ id: newId("photo"), title: "New photo", alt: "", service: "", serviceHref: "", image: "", mediaId: r.id, markers: [] });
      setDirty("c", true); selectCraft(S.craft.length - 1);
      toast("Photo added. Click it to add markers, then save. It shows on the site once a marker has a title and text.");
    }).catch(function (err) { toast(err.message, true); });
  });
  $("c-delete").addEventListener("click", function () {
    var c = ccur();
    if (!c || !confirm('Remove "' + c.title + '" from the Behind the Tile page?')) return;
    S.craft.splice(S.csel, 1);
    setDirty("c", true); selectCraft(Math.min(S.csel, S.craft.length - 1));
  });
  $("save-craft").addEventListener("click", function () {
    var empty = S.craft.filter(function (c) { return !c.markers.some(function (m) { return m.title && m.body; }); });
    if (empty.length && !confirm(empty.map(function (c) { return c.title; }).join(", ") + " has no finished marker yet, so it won't show on the site. Save anyway?")) return;
    api("PUT", "/admin/craft", { craft: S.craft }).then(function (doc) {
      S.craft = doc.craft; S.craftFromServer = true; setDirty("c", false);
      selectCraft(Math.min(Math.max(S.csel, 0), S.craft.length - 1));
      toast("Saved. The Behind the Tile page shows the change now.");
    }).catch(function (err) { toast(err.message, true); });
  });

  /* =====================================================================
     BACKUP: a plain .zip (stored, not compressed) written and read here.
     ===================================================================== */
  var CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(u8) { var c = 0xffffffff; for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function makeZip(files) {
    var enc = new TextEncoder(), parts = [], central = [], offset = 0;
    files.forEach(function (f) {
      var name = enc.encode(f.name), data = f.data, crc = crc32(data);
      var lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(8, 0, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true);
      parts.push(new Uint8Array(lh.buffer), name, data);
      var ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true);
      ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + data.length;
    });
    var csize = central.reduce(function (n, p) { return n + p.length; }, 0);
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, csize, true); end.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [new Uint8Array(end.buffer)]), { type: "application/zip" });
  }
  function readZip(buf) {
    var dv = new DataView(buf), out = {}, p = 0, dec = new TextDecoder();
    while (p + 30 <= buf.byteLength && dv.getUint32(p, true) === 0x04034b50) {
      var method = dv.getUint16(p + 8, true), size = dv.getUint32(p + 18, true), nlen = dv.getUint16(p + 26, true), xlen = dv.getUint16(p + 28, true);
      var name = dec.decode(new Uint8Array(buf, p + 30, nlen));
      if (method !== 0) throw new Error("This isn't a backup made by this page.");
      out[name] = new Uint8Array(buf, p + 30 + nlen + xlen, size);
      p += 30 + nlen + xlen + size;
    }
    return out;
  }
  $("b-download").addEventListener("click", function () {
    var prog = $("b-progress"), btn = $("b-download");
    btn.disabled = true; prog.textContent = "Collecting…";
    Promise.all([api("GET", "/admin/data"), api("GET", "/admin/media-list")]).then(function (r) {
      var data = r[0], ids = r[1].ids, files = [], done = 0;
      var meta = { made: new Date().toISOString(), site: location.host, projects: data.projects, text: data.text, craft: data.craft, library: data.library, images: data.images, theme: data.theme, layout: data.layout, pages: data.pages };
      files.push({ name: "backup.json", data: new TextEncoder().encode(JSON.stringify(meta, null, 2)) });
      return ids.reduce(function (chain, id) {
        return chain.then(function () {
          return fetch(mediaSrc(id)).then(function (res) { return res.arrayBuffer().then(function (ab) { return [res.headers.get("content-type") || "", ab]; }); })
            .then(function (x) {
              var ext = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png", "image/avif": "avif" }[x[0]] || "bin";
              files.push({ name: "photos/" + id + "." + ext, data: new Uint8Array(x[1]) });
              done += 1; prog.textContent = "Photo " + done + " of " + ids.length + "…";
            });
        });
      }, Promise.resolve()).then(function () {
        var a = h("a", { href: URL.createObjectURL(makeZip(files)), download: "shower-and-space-backup-" + new Date().toISOString().slice(0, 10) + ".zip" });
        document.body.appendChild(a); a.click(); a.remove();
        prog.textContent = "Backup downloaded (" + ids.length + " photos).";
      });
    }).catch(function (err) { prog.textContent = ""; toast(err.message, true); })
      .finally(function () { btn.disabled = false; });
  });
  $("b-file").addEventListener("change", function () {
    var f = $("b-file").files[0]; $("b-file").value = "";
    if (!f || !confirm("Restore this backup? It replaces the current projects, page text and markers.")) return;
    var prog = $("b-progress");
    f.arrayBuffer().then(function (buf) {
      var files = readZip(buf);
      if (!files["backup.json"]) throw new Error("This zip has no backup.json, so it isn't a site backup.");
      var meta = JSON.parse(new TextDecoder().decode(files["backup.json"]));
      var photos = Object.keys(files).filter(function (n) { return /^photos\/[a-z0-9-]+\.\w+$/.test(n); });
      var done = 0;
      return photos.reduce(function (chain, n) {
        return chain.then(function () {
          var id = n.split("/")[1].replace(/\.\w+$/, "");
          var type = { webp: "image/webp", jpg: "image/jpeg", png: "image/png", avif: "image/avif" }[n.split(".").pop()] || "application/octet-stream";
          return api("POST", "/admin/media?id=" + id, new Blob([files[n]], { type: type }), true).then(function () {
            done += 1; prog.textContent = "Restoring photo " + done + " of " + photos.length + "…";
          });
        });
      }, Promise.resolve()).then(function () {
        var jobs = [];
        if (meta.projects) jobs.push(api("PUT", "/admin/projects", { projects: meta.projects.projects }));
        if (meta.text) jobs.push(api("PUT", "/admin/text", { text: meta.text.text || {} }));
        if (meta.craft) jobs.push(api("PUT", "/admin/craft", { craft: meta.craft.craft }));
        if (meta.library) jobs.push(api("PUT", "/admin/library", { folders: meta.library.folders, items: meta.library.items }));
        if (meta.images) jobs.push(api("PUT", "/admin/images", { images: meta.images.images || {} }));
        if (meta.theme) jobs.push(api("PUT", "/admin/theme", { theme: meta.theme.theme || {} }));
        if (meta.layout) jobs.push(api("PUT", "/admin/layout", { pages: meta.layout.pages || {} }));
        if (meta.pages) jobs.push(api("PUT", "/admin/pages", { pages: meta.pages.pages || [] }));
        return Promise.all(jobs);
      });
    }).then(function () {
      prog.textContent = "Backup restored.";
      setDirty("p", false); setDirty("t", false); setDirty("c", false);
      $("t-fields").innerHTML = "";
      return loadAll().then(function () { showTab("backup"); });
    }).catch(function (err) { prog.textContent = ""; toast(err.message, true); });
  });
  $("b-cleanup").addEventListener("click", function () {
    if (S.pDirty || S.cDirty) { toast("Save your changes first.", true); return; }
    if (!confirm("Delete every photo that no project or Behind the Tile entry uses? Download a backup first if you might want them back.")) return;
    api("POST", "/admin/cleanup", {}).then(function (r) { toast(r.removed + " unused photo" + (r.removed === 1 ? "" : "s") + " deleted."); })
      .catch(function (err) { toast(err.message, true); });
  });

  /* Shared with library / page editor / design (admin/studio.js). */
  window.SS_ADMIN_CORE = {
    api: api, h: h, toast: toast, uploadFile: uploadFile, mediaSrc: mediaSrc, S: S, $: $,
    fillLinks: fillLinks, fromHTML: fromHTML, newId: newId, showTab: showTab,
    selectProjectById: function (id) { var i = S.projects.findIndex(function (p) { return p.id === id; }); if (i >= 0) selectProject(i); },
    setTextOverride: function (key, value) { if (value) S.text[key] = value; else delete S.text[key]; },
    addLibraryToProject: function (ids) {
      var p = cur(); if (!p) return;
      ids.forEach(function (id) { if (!p.photos.some(function (ph) { return ph.id === id; })) p.photos.push({ id: id, alt: window.SS_LIB ? window.SS_LIB.alt(id) : "" }); });
      setDirty("p", true); renderPhotos(); renderProjectList();
    },
    setCraftPhoto: function (id) {
      var c = ccur(); if (!c) return;
      c.mediaId = id; c.image = ""; setDirty("c", true); selectCraft(S.csel);
    },
    projectFolderName: function () { var p = cur(); return "Projects/" + (p ? p.title : "Uploads"); },
  };
  start();
})();
