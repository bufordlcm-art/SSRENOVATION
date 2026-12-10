#!/usr/bin/env node
/*
  Rebuilds the website's photo lists from the content folders:

    projects/<bathrooms|kitchens>/<project>/   → assets/js/projects-data.js
    craftsmanship/<photo>/ (photo + markers.txt) → assets/js/craft-data.js

  Netlify runs this on every deploy from Git (see netlify.toml).
  The marker editor (tools/marker-editor.html) does the same thing when you
  click Save, so you only need to run this by hand after adding project
  folders without using the editor:   node scripts/build-projects.js
  No packages are needed. The logic lives in assets/js/site-builder.js.
*/
"use strict";
const fs = require("fs");
const path = require("path");
const Builder = require("../assets/js/site-builder.js");

const ROOT = path.resolve(__dirname, "..");
const io = {
  async list(parts) {
    const dir = path.join(ROOT, ...parts);
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir, { withFileTypes: true }).map((d) => ({
      name: d.name,
      kind: d.isDirectory() ? "dir" : "file",
      size: d.isFile() ? fs.statSync(path.join(dir, d.name)).size : 0,
    }));
  },
  async readText(parts) {
    const file = path.join(ROOT, ...parts);
    return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  },
};

Builder.build(io).then((r) => {
  for (const [rel, text] of Object.entries(r.files)) fs.writeFileSync(path.join(ROOT, rel), text);
  console.log(`projects-data.js: ${r.counts.projects} project(s), ${r.counts.projectPhotos} photo(s)`);
  console.log(`craft-data.js: ${r.counts.craft} craftsmanship photo(s), ${r.counts.markers} marker(s)`);
  r.warnings.forEach((w) => console.warn("warning: " + w));
});
