/* Builds the generated data files from the content folders:
     projects/<bathrooms|kitchens>/<project>/  → assets/js/projects-data.js
     craftsmanship/<photo>/                    → assets/js/craft-data.js
   Shared by scripts/build-projects.js (Node, run by Netlify) and
   tools/marker-editor.html (browser), so both produce identical files.

   build(io) takes a small async file adapter:
     io.list(parts)     → [{ name, kind: "file" | "dir", size }]  ([] if missing)
     io.readText(parts) → string, or null if the file is missing
   and resolves to { files: { "assets/js/…": text }, warnings, counts }. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./markers-format.js"));
  else root.SS_BUILDER = factory(root.SS_MARKERS);
})(typeof self !== "undefined" ? self : this, function (MarkersFormat) {
  "use strict";

  var CATEGORIES = { bathrooms: "Bathrooms", kitchens: "Kitchens" };
  var PHOTO = /\.(jpe?g|png|webp|avif|gif)$/i;
  var TEXT_NAMES = ["description.txt", "description.md"];

  function isHidden(name) { return name.charAt(0) === "." || name.charAt(0) === "_"; }
  function byName(a, b) { return a.localeCompare(b, undefined, { numeric: true }); }
  function enc(parts) { return parts.map(encodeURIComponent).join("/"); }
  function titleFromFolder(name) {
    return name.replace(/^\d+[-_ .]*/, "").replace(/[-_]+/g, " ").trim()
      .replace(/\b\w/g, function (c) { return c.toUpperCase(); }) || name;
  }

  /* description.txt: optional "Key: value" lines at the top (Title, Location,
     Label, Cover), then the description text. */
  function parseDescription(text) {
    var info = { meta: {}, text: "" };
    if (text == null) return info;
    var lines = String(text).replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n");
    var i = 0;
    for (; i < lines.length; i++) {
      var m = lines[i].match(/^\s*(title|location|cover|label)\s*:\s*(.*)$/i);
      if (!m) break;
      info.meta[m[1].toLowerCase()] = m[2].trim();
    }
    info.text = lines.slice(i).join("\n").trim();
    return info;
  }

  function folders(entries) {
    return entries.filter(function (e) { return e.kind === "dir" && !isHidden(e.name); })
      .map(function (e) { return e.name; }).sort(byName);
  }
  function photos(entries) {
    return entries.filter(function (e) { return e.kind === "file" && !isHidden(e.name) && PHOTO.test(e.name); })
      .sort(function (a, b) { return byName(a.name, b.name); });
  }

  async function readDescription(io, parts, entries) {
    var names = entries.map(function (e) { return e.name; });
    for (var i = 0; i < TEXT_NAMES.length; i++) {
      var hit = names.find(function (n) { return n.toLowerCase() === TEXT_NAMES[i]; });
      if (hit) return parseDescription(await io.readText(parts.concat(hit)));
    }
    return parseDescription(null);
  }

  async function buildProjects(io, warnings) {
    var out = [];
    for (var cat of Object.keys(CATEGORIES)) {
      for (var folder of folders(await io.list(["projects", cat]))) {
        var parts = ["projects", cat, folder];
        var entries = await io.list(parts);
        var pics = photos(entries);
        if (!pics.length) { warnings.push("skipped projects/" + cat + "/" + folder + ": no photos"); continue; }
        pics.forEach(function (p) {
          if (p.size > 1.5 * 1048576) warnings.push("projects/" + cat + "/" + folder + "/" + p.name + " is " + (p.size / 1048576).toFixed(1) + " MB; shrink it to about 2000 px wide so the page loads fast");
        });
        var names = pics.map(function (p) { return p.name; });
        var desc = await readDescription(io, parts, entries);
        var title = desc.meta.title || titleFromFolder(folder);
        var cover = (desc.meta.cover && names.find(function (n) { return n.toLowerCase() === desc.meta.cover.toLowerCase(); })) ||
          names.find(function (n) { return /^cover\./i.test(n); });
        if (cover) names = [cover].concat(names.filter(function (n) { return n !== cover; }));
        out.push({
          id: cat + "/" + folder,
          category: cat,
          categoryLabel: CATEGORIES[cat],
          title: title,
          location: desc.meta.location || "",
          label: desc.meta.label || "",
          description: desc.text,
          photos: names.map(function (n, i) {
            return { src: enc(parts.concat(n)), alt: title + " — photo " + (i + 1) + " of " + names.length };
          }),
        });
      }
    }
    return out;
  }

  async function buildCraft(io, warnings) {
    var out = [];
    for (var folder of folders(await io.list(["craftsmanship"]))) {
      var parts = ["craftsmanship", folder];
      var entries = await io.list(parts);
      var names = photos(entries).map(function (p) { return p.name; });
      var text = await io.readText(parts.concat("markers.txt"));
      var info = text == null ? { markers: [], problems: [] } : MarkersFormat.parse(text);
      info.problems.forEach(function (p) { warnings.push("craftsmanship/" + folder + "/markers.txt " + p); });
      var photo = (info.image && names.find(function (n) { return n.toLowerCase() === info.image.toLowerCase(); })) || names[0];
      if (!photo) { warnings.push("skipped craftsmanship/" + folder + ": no photo"); continue; }
      if (info.image && photo.toLowerCase() !== info.image.toLowerCase()) {
        warnings.push("craftsmanship/" + folder + ': photo "' + info.image + '" not found, using ' + photo);
      }
      var markers = info.markers.filter(function (m) { return m.title && m.body; });
      if (!markers.length) { warnings.push("skipped craftsmanship/" + folder + ": no finished markers yet (each needs a title and text)"); continue; }
      var title = info.title || titleFromFolder(folder);
      out.push({
        id: folder,
        title: title,
        image: enc(parts.concat(photo)),
        alt: info.alt || title,
        service: info.service || "",
        serviceHref: info.serviceHref || "",
        markers: markers.map(function (m, i) {
          return { id: "m" + (i + 1), x: m.x, y: m.y, title: m.title, body: m.body, detail: m.detail, link: m.link };
        }),
      });
    }
    return out;
  }

  async function build(io) {
    var warnings = [];
    var projects = await buildProjects(io, warnings);
    var craft = await buildCraft(io, warnings);
    return {
      files: {
        "assets/js/projects-data.js":
          "/* Generated from the /projects folders. Do not edit by hand. */\n" +
          "window.SS_PROJECTS = " + JSON.stringify(projects, null, 2) + ";\n",
        "assets/js/craft-data.js":
          "/* Generated from the /craftsmanship folders. Do not edit by hand. */\n" +
          "window.SS_CRAFT = " + JSON.stringify(craft, null, 2) + ";\n",
      },
      warnings: warnings,
      counts: {
        projects: projects.length,
        projectPhotos: projects.reduce(function (n, p) { return n + p.photos.length; }, 0),
        craft: craft.length,
        markers: craft.reduce(function (n, c) { return n + c.markers.length; }, 0),
      },
    };
  }

  return { build: build };
});
