# Shower & Space Renovation — website

A static, framework-free website for Shower and Space Renovation LLC (Suwanee, Georgia): bathroom and kitchen remodeling, custom tile showers, and an educational “Behind the Tile” page.

Everything is HTML, CSS, vanilla JavaScript and SVG. There is no package manager, database or server code. The only build step is a small Node script that lists the project photo folders for the gallery (see "Project gallery folders").

## Where content lives

Each page keeps to its own topic so nothing repeats: Home is the overview, Bathrooms and Kitchens hold only room-specific services and questions, Behind the Tile holds everything about tile (build quality, tile work in any room, tile styles), Projects holds the photos, and Contact holds the questions that apply to every job. Put new general content in one of those places rather than copying it onto several pages.

## Run it locally

From this folder, serve the files over HTTP:

```bash
python -m http.server 4173
# or: bunx serve . -l 4173
```

Then open <http://127.0.0.1:4173/>.

A local HTTP server is needed to exercise the estimate form's submission guard, and it is the better way to test the gallery filters and lightbox. Opening the pages directly as `file://` documents is not a substitute for testing on Netlify.

**Local form behaviour is intentional.** The estimate form only reports success when Netlify accepts the submission. It refuses to send from localhost, and it treats a plain `200 OK` without a positive Netlify signal as a failure. A static preview server can answer `POST /` with a normal page; that response is not proof of delivery. Test the real submission on the deployed Netlify site.

## Pages

| File | Purpose |
| --- | --- |
| `index.html` | Home (the overview; its Four Steps is the one process for every job): combined intro with 01–03 promises and Before & After, services, Four Steps, final estimate call to action, reviews |
| `services.html` | Bathroom remodeling, showers, vanities, layout changes, repairs and bathroom questions (nav label: Bathrooms) |
| `kitchens.html` | Kitchen landing page: remodeling, backsplash, floors, counters, cabinets, islands, lighting, finishing, kitchen gallery, kitchen questions |
| `projects.html` | Filterable gallery of project cards, built from the `/projects` folders |
| `project.html` | One project's description and photos with a lightbox (`project.html?id=bathrooms/<folder>`) |
| `behind-the-tile.html` | Interactive six-layer assembly, seven-stage project viewer, craftsmanship hotspots, tile work and tile styles for any room (`#tile-work`), questions to ask |
| `about.html` | Company, values, process |
| `reviews.html` | The three Google reviews currently displayed on the site |
| `contact.html` | Contact details, the Netlify estimate form (services and photos) and the general questions for every job ("Before you call", `#questions`) |
| `privacy.html` | Plain-language privacy note for the form and photos |

## Homepage order (Revision 2.0)

1. Header and navigation.
2. Combined intro: headline, 01–03 promises, free estimate button, Before & After comparison.
3. Our Services.
4. Four Steps — How We Work.
5. Final estimate call to action.
6. What Our Customers Say.
7. Footer.

Recent Projects and the standalone Behind the Tile section were removed from the homepage. The Projects page and the Behind the Tile page remain.

## Repository layout

This is the complete file tree to commit to GitHub. `.freebuff/` and `.cloud-attachments/` are local workspace data, not website files, and are ignored by `.gitignore`.

```text
shower-and-space/
├── .gitignore
├── README.md
├── netlify.toml
├── robots.txt
├── sitemap.xml
├── index.html
├── about.html
├── services.html
├── kitchens.html
├── projects.html
├── project.html
├── behind-the-tile.html
├── reviews.html
├── contact.html
├── privacy.html
├── assets/
│   ├── favicon.svg
│   ├── css/
│   │   ├── styles.css
│   │   ├── kitchens.css
│   │   └── behind-the-tile.css
│   └── js/
│       ├── live.js              loads admin content (/api/public), falls back to the files
│       ├── main.js
│       ├── projects.js          renders projects.html / project.html
│       ├── projects-data.js     generated, do not edit
│       ├── craft-data.js        generated, do not edit
│       ├── markers-format.js    reads/writes markers.txt
│       ├── site-data.js
│       ├── craft.js
│       └── estimate-form.js
├── package.json                 packages for the admin function
├── admin/                       the site admin at /admin (not indexed)
│   └── index.html  admin.js  admin.css
├── netlify/
│   ├── functions/api.mjs        Netlify Function behind /api/*
│   └── lib/core.mjs             its logic: login, Blobs storage, validation
├── scripts/
│   └── build-projects.js        lists /projects and /craftsmanship
├── craftsmanship/<photo>/       Behind the Tile photo + markers.txt
├── projects/                    gallery photos, one folder per project
│   ├── HOW-TO-ADD-A-PROJECT.txt
│   ├── bathrooms/<project>/     photos + optional description.txt
│   └── kitchens/<project>/
└── images/                      fixed page photos, by page
    ├── WHICH-PHOTO-IS-WHERE.txt
    ├── before-after/  home/  bathrooms/  kitchens/
    ├── about/  behind-the-tile/  share/
    └── _old-unused/               delete after confirming
```

Upload the files above to a GitHub repository. Deploy the repository through Netlify rather than GitHub Pages if the estimate form needs to deliver submissions — GitHub Pages can serve the static pages but does not process Netlify Forms.

## Netlify setup

`netlify.toml` is included. It sets the publish directory to the repository root, adds basic security headers and redirects the retired `/designer.html` URL to the shower services section. Its build command, `node scripts/build-projects.js`, lists the project folders for the gallery and needs no packages.

1. Connect the Git repository (recommended, so the gallery rebuilds on every push) or drag-and-drop this folder. With drag-and-drop, Netlify does not run the build command: run `node scripts/build-projects.js` locally first. The publish directory is `.`.
2. Deploy once. Netlify scans the HTML during deployment and should list a form named **estimate** under **Forms**.
3. If the form is not listed, confirm that `contact.html` still has `data-netlify="true"`, `name="estimate"`, the hidden `form-name` input and `enctype="multipart/form-data"`, then trigger a new deploy. Form detection must be enabled for the site.
4. Add an email notification under **Forms → estimate → Settings → Form notifications** to the address that should receive requests. The site does not choose a recipient for you.
5. Submit a test request on the live URL with a photo in each photo field. Confirm the email arrives, the submission appears in Netlify, and the browser response includes either a Netlify `Server` header or `x-nf-request-id`. Then test the error state by temporarily blocking the request, and confirm the form does not claim success.
6. Netlify Forms accepts one file per field and an 8 MB maximum for the whole request. The form provides three single-file fields (`photo_1`, `photo_2`, `photo_3`) and validates a 7.5 MB total so the other fields fit inside the request. Netlify’s plan limits for form submissions and uploads still apply.

### Form fields

`first_name`, `last_name`, `email`, `phone`, `zip`, `contact_method`, `services` (checkboxes), `services_summary` (hidden, joined values), `project_size`, `renovation_scope`, `budget`, `start_date`, `own_property`, `materials_selected`, `details`, `photo_1`, `photo_2`, `photo_3`, `consent`, plus the `bot-field` honeypot.

The form posts to `/` with `FormData`; success is only shown when the response is OK **and** it carries a positive Netlify signal (the `Server` header identifies Netlify or the response has Netlify's `x-nf-request-id` header). If a future Netlify response omits both, replace the check with another positive Netlify signal rather than weakening it to a bare `response.ok`.

### Domain and canonical URLs

The site currently uses `https://ssrenovation.netlify.app` in canonical tags, Open Graph tags, structured data, `sitemap.xml` and `robots.txt`. This is the existing live URL, not a permanent domain.

When a permanent domain is selected, update these values in all nine HTML pages, `sitemap.xml` and `robots.txt`:

- `<link rel="canonical">`
- `og:url` and `og:image`
- JSON-LD `url` and `image`
- `<loc>` entries in `sitemap.xml`
- the `Sitemap:` line in `robots.txt`

Use one consistent host (with or without `www`) and keep it the same in the Google Business Profile website field.

### Domain launch checklist

1. Choose and register the permanent domain.
2. Add it as a custom domain in Netlify and enable HTTPS.
3. Update canonical, Open Graph, structured-data, sitemap and robots URLs.
4. Update the Google Business Profile website link.
5. Add the domain to Google Search Console and submit the sitemap.
6. Submit a real estimate request and confirm delivery.
7. Review every page on the live domain, including mobile.

Do not trigger a Netlify deploy until the owner authorizes it.

## Site admin (`/admin`)

A private dashboard at `https://<site>/admin/` where the owner manages content without touching files or redeploying:

- **Projects:** create, edit, delete and reorder projects (Bathrooms, Kitchens, Other renovations); upload several photos at once (shrunk in the browser to 2000 px WebP before upload); reorder photos, choose the cover, write photo descriptions; mark a Before and an After photo for a drag slider on the project page, and optionally show that pair on the homepage; keep a project as a Draft and Preview it (`project.html?id=…&preview=1`, visible only when logged in) before publishing. "Import the current projects" copies the folder-based projects in once.
- **Edit pages / Photo library / Colors & fonts:** see "Visual editor" below.
- **Page text (All text tab):** every heading, paragraph, list item and FAQ question inside the page content (tagged `data-edit="<page>/<n>"` in the HTML) can be changed; `*word*` gives italics and line breaks are kept. Headers, menus, the footer, the form and the phone number are not editable here. If you add new text to a page by hand, give it a new unused `data-edit` key on that page; never renumber existing keys, or saved text lands on the wrong element.
- **Behind the Tile:** the marker editor (click to add, drag to move, title/tag/text/link), replace or add photos.
- **Backup:** download everything (JSON + all photos) as a .zip, restore a backup, and delete photos nothing uses.

How it works:

- `netlify/functions/api.mjs` (one function at `/api/*`) with the logic in `netlify/lib/core.mjs`.
- Storage is **site-wide** Netlify Blobs (`getStore`, not deploy stores), so content survives every deploy: store `ss-content` (projects.json, text.json, craft.json), `ss-media` (photos) and `ss-auth` (failed logins). Strong consistency.
- `assets/js/live.js` loads `/api/public` on every page and applies it before the page scripts run (`SS_LIVE.ready`). If the request fails, takes over 3 s, or the site is opened from a folder, the pages use the files in the repository instead. Before any project is saved in the admin, the site keeps showing the folder projects.
- `/api/public` is cached on Netlify's CDN and purged on every save (cache tag `ss-content`); photos (`/api/media/<id>`) never change, so they are cached for a year.
- **Login:** the username and password live only in Netlify environment variables. Login sets a signed, HttpOnly, Secure, SameSite=Strict cookie for 12 hours. Five wrong attempts from one address lock it for 15 minutes. Every change needs that cookie plus an `x-ss-admin` header; uploads are checked by their file bytes (JPG, PNG, WebP, AVIF, max 5 MB) and every saved field is validated and length-limited. Owner text is always displayed as text, never as HTML. Marker links can only point to pages of this site.

Setup (once):

1. **Deploy from Git (GitHub) or the Netlify CLI.** The function needs `npm install` of `package.json` during the build; a drag-and-drop deploy does not do that.
2. Netlify > Site configuration > Environment variables: add `ADMIN_USERNAME` and `ADMIN_PASSWORD` (mark as secret). Optional: `ADMIN_SESSION_SECRET` (any long random text). Changing the password signs everyone out.
3. Deploy, open `/admin/`, log in, and click **Import the current projects**.

### Visual editor, photo library, colors & fonts

- **Edit pages** opens the real page inside the dashboard (`?edit=1`, loads `admin/editor.js`). Click to select; double-click text to type; **✥ Move** and the corner handle move and resize any text or photo; drag a library photo onto a picture to swap it, or onto empty space to add a new photo; **+ Text box** adds styled text (font, size, color, background, alignment). Delete hides existing items (bring back with “Show hidden items”); Ctrl+Z undoes.
- Free positions apply on screens 900 px and wider. On phones moved items return to their normal place and added items stack at the end of their section, so nothing falls off small screens. Stored per page in `layout.json`.
- **Photo library**: folders and subfolders, upload once and reuse anywhere (projects, pages, Behind the Tile). Every upload lands in it. “Import website photos” copies the photos the pages already use. Stored in `library.json`; swapped page photos (with focus point and zoom) in `images.json`.
- **Colors & fonts**: the site's color tokens (`--color-*` in `styles.css`), heading/text fonts (Google Fonts list in `admin/site-config.js`) and corner roundness, with a live preview. Stored in `theme.json`, applied by `live.js`, cached by `assets/js/theme-boot.js` so returning visitors see no flash.

### Editing almost everything, and added pages

- Nearly every visible word is tagged `data-edit`. Header and footer words use shared keys `site-hdr/<n>` and `site-ftr/<n>`, so one edit shows on every page; their layout/look changes are stored under the layout page `site`.
- The header and footer are sections too (`site-hdr/s1`, `site-ftr/s1`). Clicking empty space selects the section around it; "⬒ Section" selects the parent section.
- Any tagged element can get a look in `layout.json` (`moves[key].style`: color, bg, size, align, weight, italic, font, padTop, padBottom) and buttons/links can get a new target (`moves[key].href`). Phone (`tel:`/`sms:`) links and the phone number are never editable.
- **Pages tab**: added pages live in `pages.json` and are drawn by `page.html` at `/p/<name>` (redirect in `netlify.toml`). Each page is a list of ready-made blocks (`head, text, split, split-rev, photo, cards, cta, blank`); block `n` uses text keys `p-<name>/<n*20+k>`, photo `p-<name>/i<n>` and section `p-<name>/s<n>`. Never renumber these.
- Pages can be shown in the top menu and/or footer, or hidden as drafts (only visible in the dashboard).

### Reusing the admin on another site

Copy `admin/`, `netlify/`, `package.json`, `assets/js/live.js` and `assets/js/theme-boot.js`, then:
1. Edit `admin/site-config.js` (pages, link list, color tokens and their original values, fonts).
2. In each page: load `theme-boot.js` in `<head>` and `live.js` before the page scripts; wrap page scripts that render content in `SS_LIVE.ready(fn)`.
3. Tag the HTML: `data-edit="<page>/<n>"` on editable text, `data-img="<page>/i<n>"` on photos, `data-section="<page>/s<n>"` on sections (one-off scripts did this here). Keys must stay stable once content is saved.
4. Use CSS custom properties for colors and fonts so the design panel can change them.

Local testing: `npx netlify dev` runs the function with a local Blobs sandbox (it cannot see the live content).

## Editing content

| What | Where |
| --- | --- |
| Projects, photos, page text, Behind the Tile markers | the site admin at `/admin` (see "Site admin" above); the files are the fallback |
| Layers and stages | `assets/js/site-data.js` |
| Phone, email, hours, service area and page copy shown on the site | the relevant `.html` files (shared header/footer blocks and the contact page) |
| Shared design system | `assets/css/styles.css` |
| Kitchen-specific layout | `assets/css/kitchens.css` |
| Behind the Tile layout | `assets/css/behind-the-tile.css` |
| Gallery lightbox, filters, before/after, mobile bar, reveals | `assets/js/main.js` |
| Estimate form submission | `assets/js/estimate-form.js` |
| Behind the Tile behaviour | `assets/js/craft.js` |

### Project gallery folders

Project photos live in folders, one folder per job:

```text
projects/
├── HOW-TO-ADD-A-PROJECT.txt     plain-language steps for the owner
├── bathrooms/
│   └── 01-marble-bathroom-transformation/
│       ├── description.txt      optional
│       └── 01.jpg, 02.jpg …     photos, shown in file-name order
└── kitchens/
    └── …
```

- `scripts/build-projects.js` scans these folders and writes `assets/js/projects-data.js`. Never edit that file by hand.
- `projects.html` shows one card per folder (cover photo, title, label, photo count), with the Bathrooms/Kitchens filters. Each card opens `project.html?id=<category>/<folder>`, which shows the description and every photo with the lightbox, plus links to the previous and next project.
- `description.txt` is optional. Its first lines can be `Title:`, `Location:`, `Label:` and `Cover:`. After a blank line, the rest is the description; separate paragraphs with a blank line. Without a title, the folder name is used (a leading number is dropped and dashes become spaces).
- Sorting: folders and photos are sorted by name, numbers in natural order. The first photo is the cover unless a file is named `cover.*` or `Cover:` names one.
- A folder whose name starts with `_` or `.` is skipped, which hides a project without deleting it. A folder with no photos is skipped with a warning.
- The script warns about photos over 1.5 MB. Resize phone photos to about 2000 px wide before adding them; the script does not resize images.
- Accepted photo types: `.jpg`, `.jpeg`, `.png`, `.webp`, `.avif`, `.gif`.
- Fixed page photos live in `images/<page>/` (see "Page photos" below). The Kitchens page gallery also fills itself from `projects/kitchens/`.

### Add a project

1. Make a folder in `projects/bathrooms/` or `projects/kitchens/`, for example `projects/bathrooms/10-smith-master-bath`.
2. Add the photos, named `01.jpg`, `02.jpg` … in the order they should appear.
3. Optionally add `description.txt` (see above). Keep it factual: no unconfirmed locations, dates or materials.
4. Update the list: run `node scripts/build-projects.js` (Netlify also runs it on every deploy). Once projects are imported into the site admin, the admin's list is what the site shows.

To replace a photo, swap the file in the project folder and rebuild. To merge two projects, move the photos into one folder and delete the empty one.

### Page photos (`images/`)

Every fixed photo has its own file, named for where it appears, in a folder named for the page. To swap a photo, replace the file with one of the same name. `images/WHICH-PHOTO-IS-WHERE.txt` lists every file and where it shows.

- `images/before-after/before.webp` and `after.webp`: the slider on Home and Projects.
- `images/home/`, `images/bathrooms/`, `images/kitchens/`, `images/about/`, `images/behind-the-tile/`: the photos on those pages, including the seven Behind the Tile stage images (`stage-1-existing.webp` … `stage-7-completed.webp`, referenced in `assets/js/site-data.js`).
- `images/share/`: the social-share preview image (`og:image`, JSON-LD `image`) for pages whose top photo isn't used for that.
- `images/_old-unused/`: the files from before this layout. Nothing references them; delete after the owner confirms.

Keep the same shape and file type when replacing (WebP preferred, long edge about 1600–2000 px, under ~1 MB), and update the `alt` text in the page if the new photo shows something different.

### Behind the Tile craftsmanship photos (`craftsmanship/`)

One folder per photo, each with the photo and `markers.txt`:

```text
craftsmanship/
└── 01-marble-shower/
    ├── marble-shower-tub.webp
    └── markers.txt
```

`markers.txt` holds the tab name, photo description, service link, and one block per marker (`Position: left, top` in percent, `Title`, optional `Tag` and `Link`, and `Text`). `assets/js/markers-format.js` defines the format and is shared by the build script and the editor. `scripts/build-projects.js` turns the folders into `assets/js/craft-data.js`. Folders sort by name, and a folder starting with `_` is hidden.

**Behind the Tile markers** are edited in the site admin (**Behind the Tile** tab). `craftsmanship/<photo>/markers.txt` holds the starting version that the site falls back to.

### Add or replace a before-and-after pair

1. Put the two images in `images/before-after/`.
2. Update the two `<img>` paths in the homepage `.ba` block in `index.html`.
3. Keep the same aspect ratio and update both `alt` attributes.
4. Confirm the slider still works with mouse, touch and keyboard.

### Move a Behind the Tile marker

Use the marker editor, or change `Position:` in that folder's `markers.txt` (percent of the photo, 0–100), then rebuild. Recheck the positions if the photo is replaced or cropped. Marker text should describe only what is visible in that photograph.

### Add a Behind the Tile stage photo

Replace the matching `images/behind-the-tile/stage-N-….webp` file (for stages 2 and 4, add a photo and change the `image` path in `SS_DATA.stages` from the `.svg`), and set `placeholder: false` for a real project photograph. Stages 2 and 4 currently use labelled SVG diagrams and keep `placeholder: true`; the viewer badges them “Illustrative image”. Leave `image: ""` only if a stage has neither a photo nor a diagram; the viewer shows a labelled fallback.

### Customer self-service

There is no dashboard. The owner adds a project by adding a folder of photos under `/projects` and publishing (see `projects/HOW-TO-ADD-A-PROJECT.txt`). No HTML editing is needed. A content management system or upload form would need separate approval.

## Before launch: confirmations and assets

These need a decision from the business owner; the site does not invent them.

- **Domain:** select a permanent domain and update the URLs listed above.
- **Form recipient:** set the Netlify notification address and test it. Confirm who monitors submissions.
- **Photos:** authentic completed-project photographs and matching before-and-after pairs are still pending. Current gallery and slider images are representative placeholders and are labelled as such on the homepage and Projects page. Confirm ownership and permission for every image before production.
- **Reviews:** confirm the three quoted Google reviews, names and rating are current and may be displayed.
- **Google Business Profile:** confirm the profile URL used on the contact page and keep the business details consistent.
- **Phone:** the existing number `(541) 220-8617` has not been confirmed as incorrect and remains unchanged.
- **Services:** the kitchen page describes cabinet, countertop, lighting and finishing work. Confirm the company performs or coordinates all of it.
- **Privacy:** review `privacy.html` for the company’s actual retention and deletion practice.
- **Hours and service area:** Mon–Sat, 9am–7pm and the listed North Atlanta cities.
- **Response expectation:** the site deliberately does not promise a response time.
- **Licensing/insurance:** no license, insurance or certification claims are made.
- **Permits:** FAQ copy says permits are discussed where required; confirm the actual process.
- **Stage diagrams:** Behind the Tile stages 2 and 4 use labelled SVG diagrams, not project photos.
- **Material swatches:** the tile style cards on Behind the Tile are CSS simulations, not manufacturer samples.
- **Map:** the contact page embeds a Google Map. Confirm the pin and address are correct.

## Accessibility and motion

- Skip link, semantic landmarks, visible focus styles, labelled form fields, fieldsets and error text.
- The gallery lightbox supports keyboard arrows, Escape, focus return and swipe; filters update the URL.
- Behind the Tile layers, hotspots and stages are keyboard-operable; stage changes are announced.
- `prefers-reduced-motion` disables reveal transforms, smooth scrolling and swipe-like transitions.
- With JavaScript unavailable, a `scripting: none` stylesheet reveals the wrapped mobile navigation and keeps reveal content visible.
- At 320 px the header switches to the compact mark/actions and the mobile quick-action bar is fixed to the bottom.
- The mobile quick-action bar is visible from page load so Call, Text and Free Estimate are always reachable.

## QA performed during development

There is no build step or shipped test runner. These checks were run while building the site; repeat them manually after future content changes.

- JavaScript syntax: `node --check` on `main.js`, `site-data.js`, `craft.js` and `estimate-form.js`.
- Static QA: a temporary local checker (not shipped, to keep the publish root clean) verified local links/assets, internal anchors, duplicate IDs, title/description/canonical tags, required form attributes and image `alt` attributes across all nine pages.
- Browser checks: homepage section order, Before & After slider, mobile menu, contact service prefill, required-field validation, three single-file photo fields, the 7.5 MB total limit, local-preview refusal, a headerless-200 failure and a simulated Netlify success; Behind the Tile layer switching, hotspot links and generated stage controls; kitchen and bathroom gallery lightboxes.
- Responsive: no horizontal overflow at 320, 390, 1181 and 1440 px on the pages checked; shared layouts cover the remaining pages.
- Not performed: a real Netlify submission (no site deployed), a live Google Maps/font load test, screen-reader testing, and full visual review at every breakpoint.

## Known limitations

- The form needs Netlify (or a replacement endpoint with equivalent spam/upload handling). It deliberately refuses to fake success on a static preview.
- Google Fonts and the Google Map require a network connection. There is no analytics or advertising script.
- There is no CMS. Content changes are file edits followed by a deploy.
- Project pages are built in the browser from `projects-data.js`, so each project page shares one URL pattern (`project.html?id=…`) and is not listed in `sitemap.xml`. Search engines that run JavaScript can still read them.
- `assets/*` is cached for an hour, so a newly added project can take up to an hour to appear for returning visitors.
- Photography and copy should be reviewed by the business before launch; see the confirmation list above.

## Future idea: Google Drive photo folder (not implemented)

A possible later enhancement is to let the owner drop finished-project photos into a shared Google Drive folder and have them appear in the gallery. This is documented as an idea only. Nothing connects to Google Drive: there are no Google APIs or Google credentials. (The site admin uses Netlify Functions and Netlify Blobs, described above, not Google Drive.)

If it is approved later, a simple path would be: export photos from Drive, optimize them to WebP (~1600 px long edge), and drop them into a project folder under `/projects` as described above. Any automated sync would need a separate decision on cost, privacy and who maintains it.
