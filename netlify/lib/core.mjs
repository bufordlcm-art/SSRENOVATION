/* Shower & Space admin API: all of the logic behind /api/*.
 *
 * Kept free of Netlify imports so it can be tested locally: the Netlify
 * function (netlify/functions/api.mjs) passes in the real Blobs stores and
 * the cache purge, a local test server passes in plain file-based stores.
 *
 * Stores (site-wide Netlify Blobs, so content survives every deploy):
 *   content  projects.json, text.json, craft.json, home.json
 *   media    one entry per photo, key = photo id, metadata = { type }
 *   auth     failed-login records per IP
 *
 * Secrets (Netlify > Site configuration > Environment variables):
 *   ADMIN_USERNAME, ADMIN_PASSWORD             required
 *   ADMIN_SESSION_SECRET                       optional, signs the login cookie
 */
import crypto from "node:crypto";

const COOKIE = "ss_admin";
const SESSION_HOURS = 12;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_FAILS = 5;
const FAIL_WINDOW_MS = 15 * 60 * 1000;
const CATEGORIES = { bathrooms: "Bathrooms", kitchens: "Kitchens", other: "Other renovations" };
const IMAGE_TYPES = ["image/webp", "image/jpeg", "image/png", "image/avif"];
const PUBLIC_TAG = "ss-content";

/* ---------- small helpers ---------- */
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
const fail = (status, message) => json({ error: message }, status);

const str = (v, max) => (typeof v === "string" ? v.replace(/\u0000/g, "").trim().slice(0, max) : "");
const longText = (v, max) => (typeof v === "string" ? v.replace(/\u0000/g, "").replace(/\r\n/g, "\n").trim().slice(0, max) : "");
const isId = (v) => typeof v === "string" && /^[a-z0-9][a-z0-9-]{2,63}$/.test(v);
const newId = () => crypto.randomBytes(9).toString("base64url").toLowerCase().replace(/[^a-z0-9]/g, "x");
const slug = (v) =>
  str(v, 80).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "project";
/* Links on markers: a page of this site only (no other sites, no scripts). */
const siteLink = (v) => {
  const s = str(v, 200);
  return /^[a-z0-9][a-z0-9\-_/]*\.html(#[a-z0-9\-_]+)?$/i.test(s) || /^#[a-z0-9\-_]+$/i.test(s) ? s : "";
};
const mediaSrc = (id) => "/api/media/" + id;

function timingSafeEqualStr(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function readCookie(req, name) {
  const raw = req.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return "";
}

/* ---------- sessions ---------- */
function secretFor(env) {
  if (env.ADMIN_SESSION_SECRET) return env.ADMIN_SESSION_SECRET;
  /* Without a separate secret, derive one from the login: changing the
     password then signs everyone out, which is what you want anyway. */
  return crypto.createHash("sha256").update("ss-admin:" + env.ADMIN_USERNAME + ":" + env.ADMIN_PASSWORD).digest("hex");
}
function sign(value, env) {
  return crypto.createHmac("sha256", secretFor(env)).update(value).digest("base64url");
}
function makeSession(env) {
  const exp = Date.now() + SESSION_HOURS * 3600 * 1000;
  const value = "v1." + exp;
  return value + "." + sign(value, env);
}
function validSession(req, env) {
  if (!env.ADMIN_USERNAME || !env.ADMIN_PASSWORD) return false;
  const token = readCookie(req, COOKIE);
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const value = parts[0] + "." + parts[1];
  if (!timingSafeEqualStr(sign(value, env), parts[2])) return false;
  return Number(parts[1]) > Date.now();
}
function cookieHeader(value, maxAge, secure) {
  return (
    COOKIE + "=" + value + "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" + maxAge + (secure ? "; Secure" : "")
  );
}

/* ---------- validation of what the dashboard saves ---------- */
function cleanProjects(input, knownMedia) {
  if (!input || !Array.isArray(input.projects)) throw new Error("projects must be a list");
  if (input.projects.length > 300) throw new Error("too many projects");
  const seen = new Set();
  let homeTaken = false;
  const projects = input.projects.map((p) => {
    const title = str(p.title, 120);
    if (!title) throw new Error("every project needs a title");
    let id = isId(p.id) ? p.id : slug(title) + "-" + newId().slice(0, 4);
    while (seen.has(id)) id = slug(title) + "-" + newId().slice(0, 4);
    seen.add(id);
    const photos = (Array.isArray(p.photos) ? p.photos : [])
      .filter((ph) => ph && isId(ph.id) && (!knownMedia || knownMedia.has(ph.id)))
      .slice(0, 60)
      .map((ph) => ({ id: ph.id, alt: str(ph.alt, 200) }));
    const ids = new Set(photos.map((ph) => ph.id));
    let ba = null;
    if (p.beforeAfter && ids.has(p.beforeAfter.before) && ids.has(p.beforeAfter.after) && p.beforeAfter.before !== p.beforeAfter.after) {
      ba = { before: p.beforeAfter.before, after: p.beforeAfter.after };
    }
    const status = p.status === "published" ? "published" : "draft";
    const onHome = !!(ba && p.onHome && status === "published" && !homeTaken);
    if (onHome) homeTaken = true;
    return {
      id,
      category: CATEGORIES[p.category] ? p.category : "bathrooms",
      title,
      location: str(p.location, 80),
      label: str(p.label, 60),
      description: longText(p.description, 4000),
      status,
      photos,
      beforeAfter: ba,
      onHome,
    };
  });
  return { projects, updated: new Date().toISOString() };
}

function cleanText(input) {
  if (!input || typeof input.text !== "object" || Array.isArray(input.text)) throw new Error("text must be an object");
  const out = {};
  const keys = Object.keys(input.text);
  if (keys.length > 3000) throw new Error("too many text entries");
  for (const key of keys) {
    if (!/^[a-z0-9-]{1,40}\/\d{1,4}$/.test(key)) continue;
    const v = longText(input.text[key], 3000);
    if (v) out[key] = v;
  }
  return { text: out, updated: new Date().toISOString() };
}

function cleanCraft(input, knownMedia) {
  if (!input || !Array.isArray(input.craft)) throw new Error("craft must be a list");
  if (input.craft.length > 40) throw new Error("too many photos");
  const seen = new Set();
  const craft = input.craft.map((c) => {
    let image = "";
    let mediaId = "";
    if (isId(c.mediaId) && (!knownMedia || knownMedia.has(c.mediaId))) {
      mediaId = c.mediaId;
    } else if (typeof c.image === "string" && /^craftsmanship\/[\w\-./ ]+\.(webp|jpe?g|png|avif)$/i.test(c.image) && !c.image.includes("..")) {
      image = c.image;
    }
    if (!image && !mediaId) throw new Error("every Behind the Tile entry needs a photo");
    const title = str(c.title, 120) || "Untitled photo";
    let id = isId(c.id) ? c.id : slug(title);
    while (seen.has(id)) id = slug(title) + "-" + newId().slice(0, 4);
    seen.add(id);
    const markers = (Array.isArray(c.markers) ? c.markers : []).slice(0, 30).map((m) => ({
      x: Math.max(0, Math.min(100, Math.round(Number(m.x) * 10) / 10 || 0)),
      y: Math.max(0, Math.min(100, Math.round(Number(m.y) * 10) / 10 || 0)),
      title: str(m.title, 120),
      detail: str(m.detail, 60),
      link: siteLink(m.link),
      body: longText(m.body, 1500),
    }));
    return {
      id,
      title,
      alt: str(c.alt, 200),
      service: str(c.service, 80),
      serviceHref: siteLink(c.serviceHref),
      image,
      mediaId,
      markers,
    };
  });
  return { craft, updated: new Date().toISOString() };
}

/* ---------- photo library, page photos, theme ---------- */
export const THEME_COLORS = [
  "background", "surface", "surface-alt", "surface-warm", "text", "text-secondary", "heading",
  "primary", "primary-hover", "accent", "border", "dark", "on-dark",
];
export const FONTS = [
  "Lora", "Playfair Display", "Merriweather", "Libre Baskerville", "Cormorant Garamond", "DM Serif Display",
  "Source Sans 3", "Open Sans", "Lato", "Nunito Sans", "Inter", "Roboto", "Montserrat", "Raleway", "Poppins", "Work Sans",
];

function cleanLibrary(input, knownMedia) {
  if (!input || !Array.isArray(input.folders) || !Array.isArray(input.items)) throw new Error("library must have folders and items");
  if (input.folders.length > 500) throw new Error("too many folders");
  if (input.items.length > 5000) throw new Error("too many photos in the library");
  const folders = [];
  const ids = new Set();
  input.folders.forEach((f) => {
    if (!isId(f.id) || ids.has(f.id)) return;
    ids.add(f.id);
    folders.push({ id: f.id, name: str(f.name, 60) || "Folder", parent: typeof f.parent === "string" ? f.parent : "" });
  });
  /* A folder's parent must exist and must not loop back to itself. */
  const byId = new Map(folders.map((f) => [f.id, f]));
  folders.forEach((f) => {
    if (!byId.has(f.parent)) { f.parent = ""; return; }
    let at = f.parent, hops = 0;
    while (at && hops < 50) { if (at === f.id) { f.parent = ""; break; } at = (byId.get(at) || {}).parent || ""; hops += 1; }
  });
  const seen = new Set();
  const items = input.items
    .filter((it) => it && isId(it.id) && !seen.has(it.id) && (!knownMedia || knownMedia.has(it.id)) && seen.add(it.id))
    .map((it) => ({
      id: it.id,
      name: str(it.name, 120) || "photo",
      folder: byId.has(it.folder) ? it.folder : "",
      alt: str(it.alt, 200),
      w: Math.max(0, Math.min(20000, Math.round(Number(it.w) || 0))),
      h: Math.max(0, Math.min(20000, Math.round(Number(it.h) || 0))),
      added: str(it.added, 40),
    }));
  return { folders, items, updated: new Date().toISOString() };
}

function cleanImages(input, knownMedia) {
  if (!input || typeof input.images !== "object" || Array.isArray(input.images)) throw new Error("images must be an object");
  const out = {};
  const keys = Object.keys(input.images);
  if (keys.length > 2000) throw new Error("too many page photos");
  for (const key of keys) {
    if (!/^[a-z0-9-]{1,40}\/i\d{1,4}$/.test(key)) continue;
    const v = input.images[key] || {};
    const media = isId(v.media) && (!knownMedia || knownMedia.has(v.media)) ? v.media : "";
    const num = (x, lo, hi, d) => { const n = Number(x); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n * 10) / 10)) : d; };
    const entry = { media, alt: str(v.alt, 200), fx: num(v.fx, 0, 100, 50), fy: num(v.fy, 0, 100, 50), zoom: num(v.zoom, 1, 3, 1) };
    if (entry.media || entry.alt || entry.fx !== 50 || entry.fy !== 50 || entry.zoom !== 1) out[key] = entry;
  }
  return { images: out, updated: new Date().toISOString() };
}

function cleanTheme(input) {
  const t = (input && input.theme) || {};
  const colors = {};
  THEME_COLORS.forEach((k) => {
    if (typeof (t.colors || {})[k] === "string" && /^#[0-9a-f]{6}$/i.test(t.colors[k])) colors[k] = t.colors[k].toLowerCase();
  });
  const font = (f) => (FONTS.includes(f) ? f : "");
  const radius = Number.isFinite(Number(t.radius)) ? Math.max(0, Math.min(24, Math.round(Number(t.radius)))) : null;
  /* The business phone number, shown and dialled everywhere on the site. */
  const ph = str(t.phone, 25);
  const digits = ph.replace(/\D/g, "");
  const phone = /^[0-9()+\-. ]{7,25}$/.test(ph) && digits.length >= 10 && digits.length <= 15 ? ph : "";
  return { theme: { colors, headingFont: font(t.headingFont), bodyFont: font(t.bodyFont), radius, phone }, updated: new Date().toISOString() };
}

/* Free layout from the visual editor, per page:
   moves: existing text/photos moved, resized or hidden (computer screens only)
   added: new text boxes and photos placed anywhere in a section */
const colorOk = (c) => typeof c === "string" && (/^#[0-9a-f]{6}$/i.test(c) || THEME_COLORS.includes(c));
/* Look of one existing element on a page (text, photo or section). */
function cleanElStyle(st) {
  if (!st || typeof st !== "object") return null;
  const n = Number(st.size);
  const pad = (v) => { const x = Number(v); return Number.isFinite(x) && x >= 0 ? Math.min(240, Math.round(x)) : null; };
  const out = {
    color: colorOk(st.color) ? st.color : "",
    bg: colorOk(st.bg) ? st.bg : "",
    size: Number.isFinite(n) && n >= 10 ? Math.min(120, Math.round(n)) : 0,
    align: ["left", "center", "right"].includes(st.align) ? st.align : "",
    weight: ["bold", "normal"].includes(st.weight) ? st.weight : "",
    italic: ["italic", "normal"].includes(st.italic) ? st.italic : "",
    font: ["heading", "body"].includes(st.font) ? st.font : "",
    padTop: pad(st.padTop),
    padBottom: pad(st.padBottom),
    radius: pad(st.radius),
  };
  if (out.radius === null) delete out.radius;
  if (out.padTop === null) delete out.padTop;
  if (out.radius !== undefined) out.radius = Math.min(80, out.radius);
  if (out.padBottom === null) delete out.padBottom;
  return Object.keys(out).some((k) => out[k] !== "" && out[k] !== 0 || ((k.startsWith("pad") || k === "radius") && out[k] !== undefined)) ? out : null;
}
/* Where a link goes. Pages of this site, web addresses and email only: never
   javascript:, and never tel:/sms: (the phone number is locked). */
function cleanHref(v) {
  const s = str(v, 300);
  if (!s) return "";
  if (/^(https?:\/\/|mailto:)[^\s"'<>\\]+$/i.test(s)) return s;
  if (/^[a-z0-9\/._#?=&%-]+$/i.test(s) && !s.startsWith("//") && !/^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
  return "";
}
export const ICONS = ["arrow-ne", "arrow-right", "arrow-left", "arrow-down", "check", "star", "phone", "mail", "pin", "clock", "plus", "home", "diamond", "camera", "chat"];
function cleanLayout(input, knownMedia) {
  const pagesIn = (input && input.pages) || {};
  if (typeof pagesIn !== "object" || Array.isArray(pagesIn)) throw new Error("layout must have pages");
  const num = (x, lo, hi, d) => { const n = Number(x); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n * 10) / 10)) : d; };
  const pages = {};
  Object.keys(pagesIn).slice(0, 40).forEach((page) => {
    if (!/^[a-z0-9-]{1,40}$/.test(page)) return;
    const src = pagesIn[page] || {};
    const moves = {};
    Object.keys(src.moves || {}).slice(0, 1000).forEach((key) => {
      if (!/^[a-z0-9-]{1,40}\/(i|s|e)?\d{1,4}$/.test(key)) return;
      const m = src.moves[key] || {};
      const e = { dx: num(m.dx, -4000, 4000, 0), dy: num(m.dy, -8000, 8000, 0), w: num(m.w, 0, 4000, 0), h: num(m.h, 0, 4000, 0), hidden: !!m.hidden };
      const st = cleanElStyle(m.style);
      if (st) e.style = st;
      const href = cleanHref(m.href);
      if (href) e.href = href;
      if (ICONS.includes(m.icon)) e.icon = m.icon;
      const ph = str(m.ph, 120);
      if (ph) e.ph = ph;
      if (Array.isArray(m.options)) {
        const opts = m.options.map((o) => str(o, 120)).filter(Boolean).slice(0, 40);
        if (opts.length) e.options = opts;
      }
      if (m.req === true || m.req === false) e.req = m.req;
      if (e.dx || e.dy || e.w || e.h || e.hidden || e.style || e.href || e.icon || e.ph || e.options || e.req !== undefined) moves[key] = e;
    });
    const seen = new Set();
    const added = (Array.isArray(src.added) ? src.added : []).slice(0, 300).filter((a) => a && isId(a.id) && !seen.has(a.id) && seen.add(a.id)).map((a) => {
      const type = a.type === "image" ? "image" : "text";
      const st = a.style || {};
      const color = typeof st.color === "string" && (/^#[0-9a-f]{6}$/i.test(st.color) || THEME_COLORS.includes(st.color)) ? st.color : "";
      return {
        id: a.id,
        section: /^[a-z0-9-]{1,40}\/s\d{1,4}$/.test(a.section) ? a.section : "",
        type,
        x: num(a.x, 0, 100, 0), y: num(a.y, 0, 8000, 0), w: num(a.w, 2, 100, 30), h: num(a.h, 0, 4000, 0),
        text: type === "text" ? longText(a.text, 3000) : "",
        media: type === "image" && isId(a.media) && (!knownMedia || knownMedia.has(a.media)) ? a.media : "",
        alt: str(a.alt, 200),
        fx: num(a.fx, 0, 100, 50), fy: num(a.fy, 0, 100, 50), zoom: num(a.zoom, 1, 3, 1),
        style: {
          size: num(st.size, 12, 120, 18),
          color,
          align: ["left", "center", "right"].includes(st.align) ? st.align : "left",
          font: st.font === "heading" ? "heading" : "body",
          bold: !!st.bold,
          italic: !!st.italic,
          bg: typeof st.bg === "string" && (/^#[0-9a-f]{6}$/i.test(st.bg) || THEME_COLORS.includes(st.bg)) ? st.bg : "",
          radius: num(st.radius, 0, 60, 0),
        },
      };
    }).filter((a) => a.section && (a.type === "text" ? a.text : a.media));
    const qids = new Set();
    const questions = (Array.isArray(src.questions) ? src.questions : []).slice(0, 20).filter((q) => q && isId(q.id) && !qids.has(q.id) && qids.add(q.id)).map((q) => ({
      id: q.id,
      label: str(q.label, 160) || "Question",
      type: ["text", "long", "choice", "yesno"].includes(q.type) ? q.type : "text",
      options: (Array.isArray(q.options) ? q.options : []).map((o) => str(o, 120)).filter(Boolean).slice(0, 30),
      required: !!q.required,
    }));
    const meta = { title: str(src.meta && src.meta.title, 120), description: str(src.meta && src.meta.description, 300) };
    const out = { moves, added };
    if (meta.title || meta.description) out.meta = meta;
    if (questions.length) out.questions = questions;
    if (Object.keys(moves).length || added.length || out.meta || out.questions) pages[page] = out;
  });
  return { pages, updated: new Date().toISOString() };
}
/* Pages the owner adds in the dashboard. Each is a list of ready-made
   sections; their words and photos live with all the other page text and
   photos under the keys "p-<slug>/<n>" and "p-<slug>/i<n>". */
const SECTION_KINDS = ["head", "text", "split", "split-rev", "photo", "cards", "cta", "blank"];
const RESERVED_SLUGS = new Set(["admin", "api", "index", "page", "assets", "images", "projects", "craftsmanship", "netlify"]);
function cleanPages(input) {
  const list = Array.isArray(input && input.pages) ? input.pages : [];
  const seen = new Set();
  const pages = list.slice(0, 40).filter((p) => p && typeof p.slug === "string" && /^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?$/.test(p.slug) && !RESERVED_SLUGS.has(p.slug) && !seen.has(p.slug) && seen.add(p.slug)).map((p) => {
    const ids = new Set();
    const sections = (Array.isArray(p.sections) ? p.sections : []).slice(0, 40).map((x) => ({
      id: Math.round(Number(x && x.id)),
      kind: SECTION_KINDS.includes(x && x.kind) ? x.kind : "text",
      alt: !!(x && x.alt),
    })).filter((x) => x.id >= 1 && x.id <= 99 && !ids.has(x.id) && ids.add(x.id));
    return {
      slug: p.slug,
      title: str(p.title, 80) || p.slug,
      description: str(p.description, 300),
      menu: !!p.menu,
      footer: !!p.footer,
      draft: !!p.draft,
      sections,
    };
  });
  return { pages, updated: new Date().toISOString() };
}
function publicPages(doc, withDrafts) {
  return ((doc && doc.pages) || []).filter((p) => withDrafts || !p.draft);
}
function publicLayout(doc) {
  const pages = (doc && doc.pages) || {};
  const out = {};
  Object.keys(pages).forEach((pg) => {
    out[pg] = {
      moves: pages[pg].moves,
      added: pages[pg].added.map((a) => Object.assign({}, a, { src: a.media ? mediaSrc(a.media) : "" })),
      meta: pages[pg].meta || null,
      questions: pages[pg].questions || [],
    };
  });
  return out;
}

function publicImages(doc) {
  const out = {};
  const imgs = (doc && doc.images) || {};
  Object.keys(imgs).forEach((k) => {
    const v = imgs[k];
    out[k] = { src: v.media ? mediaSrc(v.media) : "", alt: v.alt, fx: v.fx, fy: v.fy, zoom: v.zoom };
  });
  return out;
}

/* What visitors get: published projects only, in the shape the site's
   scripts already use (window.SS_PROJECTS / window.SS_CRAFT). */
function publicProjects(doc, includeDrafts) {
  return (doc && doc.projects ? doc.projects : [])
    .filter((p) => includeDrafts || p.status === "published")
    .filter((p) => p.photos.length)
    .map((p) => ({
      id: p.id,
      category: p.category,
      categoryLabel: CATEGORIES[p.category] || "Projects",
      title: p.title,
      location: p.location,
      label: p.label,
      description: p.description,
      draft: p.status !== "published" || undefined,
      photos: p.photos.map((ph, i) => ({
        src: mediaSrc(ph.id),
        alt: ph.alt || p.title + " — photo " + (i + 1) + " of " + p.photos.length,
      })),
      beforeAfter: p.beforeAfter ? { before: mediaSrc(p.beforeAfter.before), after: mediaSrc(p.beforeAfter.after) } : null,
    }));
}
function publicCraft(doc) {
  if (!doc || !Array.isArray(doc.craft)) return null;
  return doc.craft
    .filter((c) => c.markers.some((m) => m.title && m.body))
    .map((c) => ({
      id: c.id,
      title: c.title,
      image: c.mediaId ? mediaSrc(c.mediaId) : c.image,
      alt: c.alt || c.title,
      service: c.service,
      serviceHref: c.serviceHref,
      markers: c.markers.filter((m) => m.title && m.body),
    }));
}
function homePair(doc) {
  const p = (doc && doc.projects ? doc.projects : []).find((x) => x.onHome && x.status === "published" && x.beforeAfter);
  if (!p) return null;
  const alt = (id) => (p.photos.find((ph) => ph.id === id) || {}).alt || "";
  return {
    title: p.title,
    before: mediaSrc(p.beforeAfter.before),
    after: mediaSrc(p.beforeAfter.after),
    beforeAlt: alt(p.beforeAfter.before) || p.title + " before",
    afterAlt: alt(p.beforeAfter.after) || p.title + " after",
  };
}

/* Image files are checked by their first bytes, not by what the browser says. */
function sniffImage(buf) {
  const b = new Uint8Array(buf.slice(0, 16));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  const ascii = String.fromCharCode(...b);
  if (ascii.slice(0, 4) === "RIFF" && ascii.slice(8, 12) === "WEBP") return "image/webp";
  if (ascii.slice(4, 12) === "ftypavif" || ascii.slice(4, 12) === "ftypavis") return "image/avif";
  return "";
}

async function mediaIds(media) {
  const res = await media.list();
  return new Set((res.blobs || []).map((b) => b.key));
}

/* ---------- the router ---------- */
export async function handle(req, ctx) {
  const { content, media, auth, env, purge = async () => {} } = ctx;
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, "").replace(/\/+$/, "") || "/";
  const method = req.method.toUpperCase();
  const secure = url.protocol === "https:";
  const ip = (ctx.ip || req.headers.get("x-nf-client-connection-ip") || "unknown").slice(0, 64);

  try {
    /* ----- public ----- */
    if (method === "GET" && path === "/public") {
      let layoutDoc = null, pagesDoc = null;
      const [projects, text, craft, images, theme] = await Promise.all([
        content.get("projects.json", { type: "json" }),
        content.get("text.json", { type: "json" }),
        content.get("craft.json", { type: "json" }),
        content.get("images.json", { type: "json" }),
        content.get("theme.json", { type: "json" }),
        content.get("layout.json", { type: "json" }),
        content.get("pages.json", { type: "json" }),
      ]).then((r) => { layoutDoc = r[5]; pagesDoc = r[6]; return r; });
      return json(
        {
          layout: publicLayout(layoutDoc),
          pages: publicPages(pagesDoc, false),
          projects: projects ? publicProjects(projects, false) : null,
          text: (text && text.text) || {},
          craft: publicCraft(craft),
          home: homePair(projects),
          images: publicImages(images),
          theme: theme ? theme.theme : null,
        },
        200,
        {
          "cache-control": "public, max-age=0, must-revalidate",
          /* Netlify's CDN keeps a copy; every save in the dashboard clears it. */
          "netlify-cdn-cache-control": "public, durable, s-maxage=31536000",
          "netlify-cache-tag": PUBLIC_TAG,
        }
      );
    }

    const mediaMatch = path.match(/^\/media\/([a-z0-9-]+)$/);
    if (method === "GET" && mediaMatch) {
      const found = await media.getWithMetadata(mediaMatch[1], { type: "arrayBuffer" });
      if (!found || !found.data) return new Response("Not found", { status: 404 });
      const type = IMAGE_TYPES.includes(found.metadata && found.metadata.type) ? found.metadata.type : "application/octet-stream";
      /* A photo id is never reused, so browsers and the CDN can keep it. */
      return new Response(found.data, {
        status: 200,
        headers: {
          "content-type": type,
          "cache-control": "public, max-age=31536000, immutable",
          "netlify-cdn-cache-control": "public, durable, max-age=31536000, immutable",
          "x-content-type-options": "nosniff",
        },
      });
    }

    /* ----- login ----- */
    if (method === "POST" && path === "/login") {
      if (!env.ADMIN_USERNAME || !env.ADMIN_PASSWORD) {
        return fail(503, "The admin login is not set up yet. Add ADMIN_USERNAME and ADMIN_PASSWORD in Netlify's environment variables, then deploy again.");
      }
      const key = "fails/" + crypto.createHash("sha256").update(ip).digest("hex").slice(0, 32);
      const record = (await auth.get(key, { type: "json" })) || { times: [] };
      const recent = record.times.filter((t) => Date.now() - t < FAIL_WINDOW_MS);
      if (recent.length >= MAX_FAILS) return fail(429, "Too many wrong attempts. Wait 15 minutes and try again.");
      let body = {};
      try { body = await req.json(); } catch (e) { /* empty */ }
      /* Spaces or line breaks around a value (easy to paste into Netlify by
         accident) are ignored on both sides; the username ignores capitals. */
      const norm = (v) => String(v == null ? "" : v).normalize("NFC").trim();
      const okUser = timingSafeEqualStr(norm(body.username).toLowerCase(), norm(env.ADMIN_USERNAME).toLowerCase());
      const okPass = timingSafeEqualStr(norm(body.password), norm(env.ADMIN_PASSWORD));
      if (!(okUser && okPass)) {
        recent.push(Date.now());
        await auth.setJSON(key, { times: recent });
        await new Promise((r) => setTimeout(r, 600));
        return fail(401, "That username or password is not right.");
      }
      await auth.delete(key);
      return json({ ok: true }, 200, { "set-cookie": cookieHeader(makeSession(env), SESSION_HOURS * 3600, secure) });
    }
    if (method === "POST" && path === "/logout") {
      return json({ ok: true }, 200, { "set-cookie": cookieHeader("", 0, secure) });
    }
    if (method === "GET" && path === "/me") {
      return json({ loggedIn: validSession(req, env), configured: !!(env.ADMIN_USERNAME && env.ADMIN_PASSWORD) });
    }

    /* ----- everything below needs a login ----- */
    if (!path.startsWith("/admin/")) return fail(404, "Not found");
    if (!validSession(req, env)) return fail(401, "Please log in again.");
    if (method !== "GET" && req.headers.get("x-ss-admin") !== "1") return fail(403, "Missing admin header.");

    if (method === "GET" && path === "/admin/data") {
      let layoutDoc = null, pagesDoc = null;
      const [projects, text, craft, library, images, theme] = await Promise.all([
        content.get("projects.json", { type: "json" }),
        content.get("text.json", { type: "json" }),
        content.get("craft.json", { type: "json" }),
        content.get("library.json", { type: "json" }),
        content.get("images.json", { type: "json" }),
        content.get("theme.json", { type: "json" }),
        content.get("layout.json", { type: "json" }),
        content.get("pages.json", { type: "json" }),
      ]).then((r) => { layoutDoc = r[6]; pagesDoc = r[7]; return r; });
      return json({
        projects, text, craft, library, images, theme, layout: layoutDoc, pages: pagesDoc,
        publicLayout: publicLayout(layoutDoc),
        preview: projects ? publicProjects(projects, true) : null,
        home: homePair(projects),
        publicImages: publicImages(images),
      });
    }

    if (method === "PUT" && path === "/admin/projects") {
      const doc = cleanProjects(await req.json(), await mediaIds(media));
      await content.setJSON("projects.json", doc);
      await purge([PUBLIC_TAG]);
      return json(doc);
    }
    if (method === "PUT" && path === "/admin/text") {
      const doc = cleanText(await req.json());
      await content.setJSON("text.json", doc);
      await purge([PUBLIC_TAG]);
      return json(doc);
    }
    if (method === "PUT" && path === "/admin/library") {
      const doc = cleanLibrary(await req.json(), await mediaIds(media));
      await content.setJSON("library.json", doc);
      return json(doc);
    }
    if (method === "PUT" && path === "/admin/images") {
      const doc = cleanImages(await req.json(), await mediaIds(media));
      await content.setJSON("images.json", doc);
      await purge([PUBLIC_TAG]);
      return json(doc);
    }
    if (method === "PUT" && path === "/admin/layout") {
      const doc = cleanLayout(await req.json(), await mediaIds(media));
      await content.setJSON("layout.json", doc);
      await purge([PUBLIC_TAG]);
      return json(doc);
    }
    if (method === "PUT" && path === "/admin/pages") {
      const doc = cleanPages(await req.json());
      await content.setJSON("pages.json", doc);
      await purge([PUBLIC_TAG]);
      return json(doc);
    }
    if (method === "PUT" && path === "/admin/theme") {
      const doc = cleanTheme(await req.json());
      await content.setJSON("theme.json", doc);
      await purge([PUBLIC_TAG]);
      return json(doc);
    }
    if (method === "PUT" && path === "/admin/craft") {
      const doc = cleanCraft(await req.json(), await mediaIds(media));
      await content.setJSON("craft.json", doc);
      await purge([PUBLIC_TAG]);
      return json(doc);
    }

    /* Upload one photo (already shrunk in the browser). A restore from a
       backup may ask for its old id with ?id=. */
    if (method === "POST" && path === "/admin/media") {
      const buf = await req.arrayBuffer();
      if (!buf.byteLength) return fail(400, "The photo was empty.");
      if (buf.byteLength > MAX_PHOTO_BYTES) return fail(413, "That photo is too large (over 5 MB) even after shrinking.");
      const type = sniffImage(buf);
      if (!type) return fail(415, "That file is not a JPG, PNG, WebP or AVIF photo.");
      let id = url.searchParams.get("id");
      if (id && isId(id)) {
        const exists = await media.getMetadata(id);
        if (exists) return json({ id, type, existed: true });
      } else {
        id = newId();
      }
      await media.set(id, buf, { metadata: { type, size: buf.byteLength, uploaded: new Date().toISOString() } });
      return json({ id, type, src: mediaSrc(id) });
    }

    /* Remove photos no project or Behind the Tile entry uses any more. */
    if (method === "POST" && path === "/admin/cleanup") {
      const [projects, craft, library, images, all] = await Promise.all([
        content.get("projects.json", { type: "json" }),
        content.get("craft.json", { type: "json" }),
        content.get("library.json", { type: "json" }),
        content.get("images.json", { type: "json" }),
        mediaIds(media),
      ]);
      const used = new Set();
      (library ? library.items : []).forEach((it) => used.add(it.id));
      Object.values((images && images.images) || {}).forEach((v) => v.media && used.add(v.media));
      const layout = await content.get("layout.json", { type: "json" });
      Object.values((layout && layout.pages) || {}).forEach((pg) => pg.added.forEach((a) => a.media && used.add(a.media)));
      (projects ? projects.projects : []).forEach((p) => p.photos.forEach((ph) => used.add(ph.id)));
      (craft ? craft.craft : []).forEach((c) => c.mediaId && used.add(c.mediaId));
      let removed = 0;
      for (const id of all) {
        if (!used.has(id)) { await media.delete(id); removed += 1; }
      }
      return json({ removed });
    }

    if (method === "GET" && path === "/admin/media-list") {
      const res = await media.list();
      return json({ ids: (res.blobs || []).map((b) => b.key) });
    }

    return fail(404, "Not found");
  } catch (err) {
    const msg = err && err.message ? err.message : "Something went wrong";
    const userError = /must be|must have|needs|too many/.test(msg);
    return fail(userError ? 400 : 500, userError ? msg : "Something went wrong on the server: " + msg);
  }
}
