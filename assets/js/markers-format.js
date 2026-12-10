/* Reads and writes markers.txt, the plain-text file kept in each
   craftsmanship/<photo> folder. Shared by scripts/build-projects.js (Node)
   and tools/marker-editor.html (browser) so both read the file the same way.

   markers.txt layout:

     Title: Marble-look tub and shower
     Photo: marble-shower-tub.webp
     Photo description: Marble-look tile shower over a tub …
     Service: Bathroom renovation
     Service link: services.html#bathrooms

     --- Marker 1 ---
     Position: 66, 34
     Title: Large-format layout
     Tag: Layout planning
     Link: services.html#showers
     Text: Joints are planned as a field …

   Position is left, top in percent of the photo (0–100).
   Lines starting with # are notes and are ignored. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SS_MARKERS = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var PROJECT_KEYS = {
    "title": "title",
    "photo": "image",
    "photo description": "alt",
    "service": "service",
    "service link": "serviceHref",
  };
  var MARKER_KEYS = {
    "position": "position",
    "title": "title",
    "tag": "detail",
    "link": "link",
    "text": "body",
  };
  var HEADER = /^\s*-{2,}\s*marker\b[^\n]*?-*\s*$/i;

  function clamp(n) {
    n = Number(n);
    if (!isFinite(n)) return 50;
    return Math.max(0, Math.min(100, Math.round(n * 10) / 10));
  }

  function parse(text) {
    var lines = String(text || "").replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n");
    var project = { title: "", image: "", alt: "", service: "", serviceHref: "", markers: [] };
    var current = null;
    var lastKey = null;
    var problems = [];

    lines.forEach(function (line, n) {
      if (/^\s*#/.test(line)) return;
      if (HEADER.test(line)) {
        current = { x: 50, y: 50, title: "", body: "", detail: "", link: "" };
        project.markers.push(current);
        lastKey = null;
        return;
      }
      var m = line.match(/^\s*([A-Za-z][A-Za-z ]*?)\s*:\s*(.*)$/);
      var keys = current ? MARKER_KEYS : PROJECT_KEYS;
      if (m && keys[m[1].toLowerCase()]) {
        var key = keys[m[1].toLowerCase()];
        var value = m[2].trim();
        if (key === "position") {
          var nums = value.split(/[,\s]+/).filter(Boolean);
          if (nums.length < 2 || !isFinite(nums[0]) || !isFinite(nums[1])) {
            problems.push("line " + (n + 1) + ': position should look like "66, 34"');
          }
          current.x = clamp(nums[0]);
          current.y = clamp(nums[1]);
        } else {
          (current || project)[key] = value;
        }
        lastKey = key;
        return;
      }
      /* A line with no "Key:" continues the previous value (usually Text). */
      if (lastKey && lastKey !== "position" && line.trim()) {
        var target = current || project;
        target[lastKey] = (target[lastKey] ? target[lastKey] + " " : "") + line.trim();
      }
    });

    project.markers = project.markers.filter(function (mk) {
      return mk.title || mk.body;
    });
    project.problems = problems;
    return project;
  }

  function format(project) {
    var out = [
      "# Behind the Tile craftsmanship photo. Edit with tools/marker-editor.html,",
      "# or by hand: Position is left, top in percent of the photo (0-100).",
      "Title: " + (project.title || ""),
      "Photo: " + (project.image || ""),
      "Photo description: " + (project.alt || ""),
      "Service: " + (project.service || ""),
      "Service link: " + (project.serviceHref || ""),
    ];
    (project.markers || []).forEach(function (mk, i) {
      out.push("", "--- Marker " + (i + 1) + " ---");
      out.push("Position: " + clamp(mk.x) + ", " + clamp(mk.y));
      out.push("Title: " + oneLine(mk.title));
      if (mk.detail) out.push("Tag: " + oneLine(mk.detail));
      if (mk.link) out.push("Link: " + oneLine(mk.link));
      out.push("Text: " + oneLine(mk.body));
    });
    return out.join("\n") + "\n";
  }

  function oneLine(s) {
    return String(s || "").replace(/\s*\n\s*/g, " ").trim();
  }

  return { parse: parse, format: format };
});
