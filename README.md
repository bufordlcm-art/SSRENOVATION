# Shower & Space Renovation — website

A static, framework-free website for Shower and Space Renovation LLC (Suwanee, Georgia): bathroom and kitchen remodeling, custom tile showers, and an educational “Behind the Tile” section.

Everything is HTML, CSS, vanilla JavaScript and SVG. There is no build step, package manager, database or server code.

## Run it locally

From this folder, serve the files over HTTP:

```bash
python -m http.server 4173
# or: bunx serve . -l 4173
```

Then open <http://127.0.0.1:4173/>.

A local HTTP server is needed to exercise the estimate form's submission guard, and it is the better way to test the gallery filters and lightbox; opening the pages directly as `file://` documents is not a substitute for testing on Netlify.

**Local form behaviour is intentional.** The estimate form only reports success when Netlify accepts the submission. It refuses to send from localhost, and it treats a plain `200 OK` without a positive Netlify signal as a failure. A static preview server can answer `POST /` with a normal page; that response is not proof of delivery. Test the real submission on the deployed Netlify site.

## Pages

| File | Purpose |
| --- | --- |
| `index.html` | Home: positioning, services, selected work, before/after, process, reviews and a Behind the Tile pathway |
| `services.html` | Bathroom remodeling, showers, vanities, tile, layout changes and repairs (nav label: Bathrooms) |
| `kitchens.html` | Kitchen landing page: remodeling, backsplash, floors, counters, cabinets, islands, lighting, finishing, gallery, materials, process, FAQ |
| `projects.html` | Filterable project gallery and accessible lightbox |
| `behind-the-tile.html` | Interactive six-layer assembly, seven-stage project viewer, craftsmanship hotspots, questions to ask |
| `about.html` | Company, values, process |
| `reviews.html` | The three Google reviews currently displayed on the site |
| `contact.html` | Contact details and the Netlify estimate form (services and photos) |
| `privacy.html` | Plain-language privacy note for the form and photos |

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
│       ├── main.js
│       ├── site-data.js
│       ├── craft.js
│       └── estimate-form.js
└── images/
    ├── before-after/
    │   ├── bath-before.webp
    │   ├── bath-after.webp
    │   ├── bath-before-slider.webp
    │   └── bath-after-slider.webp
    ├── projects/
    │   ├── bathroom-before-after-1.webp
    │   ├── bathroom-before-after-2.webp
    │   ├── bathroom-floor-install.webp
    │   ├── custom-shower.webp
    │   ├── double-vanity.webp
    │   ├── freestanding-tub.webp
    │   ├── glass-shower.webp
    │   ├── kitchen-before-after-1.webp
    │   ├── kitchen-before-after-2.webp
    │   ├── kitchen-before-after-3.webp
    │   ├── kitchen-mosaic-detail.webp
    │   ├── kitchen-mosaic.webp
    │   ├── kitchen-tile-floor.webp
    │   ├── marble-shower-tub.webp
    │   ├── niche-detail.webp
    │   └── white-kitchen.webp
    └── stages/
        ├── demolition.svg
        └── waterproofing.svg
```

Upload the files above to a GitHub repository. Deploy the repository through Netlify rather than GitHub Pages if the estimate form needs to deliver submissions — GitHub Pages can serve the static pages but does not process Netlify Forms.

## Netlify setup

`netlify.toml` is included. It sets the publish directory to the repository root, adds basic security headers and redirects the retired `/designer.html` URL to the shower services section; there is no build command.

1. Create a Netlify site from this folder (drag-and-drop) or connect the Git repository. Leave the build command empty and the publish directory as `.`.
2. Deploy once. Netlify scans the HTML during deployment and should list a form named **estimate** under **Forms**.
3. If the form is not listed, confirm that `contact.html` still has `data-netlify="true"`, `name="estimate"`, the hidden `form-name` input and `enctype="multipart/form-data"`, then trigger a new deploy. Form detection must be enabled for the site.
4. Add an email notification under **Forms → estimate → Settings → Form notifications** to the address that should receive requests. The site does not choose a recipient for you.
5. Submit a test request on the live URL with a photo in each photo field. Confirm the email arrives, the submission appears in Netlify, and the browser response includes either a Netlify `Server` header or `x-nf-request-id`. Then test the error state by temporarily blocking the request, and confirm the form does not claim success.
6. Netlify Forms accepts one file per field and an 8 MB maximum for the whole request. The form provides three single-file fields (`photo_1`, `photo_2`, `photo_3`) and validates a 7.5 MB total so the other fields fit inside the request. Netlify’s plan limits for form submissions and uploads still apply.

### Form fields

`first_name`, `last_name`, `email`, `phone`, `zip`, `contact_method`, `services` (checkboxes), `services_summary` (hidden, joined values), `project_size`, `renovation_scope`, `budget`, `start_date`, `own_property`, `materials_selected`, `details`, `photo_1`, `photo_2`, `photo_3`, `consent`, plus the `bot-field` honeypot.

The form posts to `/` with `FormData`; success is only shown when the response is OK **and** it carries a positive Netlify signal (the `Server` header identifies Netlify or the response has Netlify's `x-nf-request-id` header). If a future Netlify response omits both, replace the check with another positive Netlify signal rather than weakening it to a bare `response.ok`.

### Links and domain

Canonical URLs, the sitemap and the Open Graph URLs use `https://www.showerandspace.com`. Confirm that `www` is the preferred domain; if the live site uses the bare domain, update the canonical/OG tags in every page, plus `sitemap.xml` and `robots.txt`.

## Editing content

| What | Where |
| --- | --- |
| Hotspots, layers and stages | `assets/js/site-data.js` |
| Phone, email, hours, service area and page copy shown on the site | the relevant `.html` files (shared header/footer blocks and the contact page) |
| Shared design system | `assets/css/styles.css` |
| Kitchen-specific layout | `assets/css/kitchens.css` |
| Behind the Tile layout | `assets/css/behind-the-tile.css` |
| Gallery lightbox, filters, before/after, mobile bar, reveals | `assets/js/main.js` |
| Estimate form submission | `assets/js/estimate-form.js` |
| Behind the Tile behaviour | `assets/js/craft.js` |

### Add a gallery project

1. Put the image in `images/projects/`.
2. Copy a `<figure data-cat="…">` block in `projects.html` and update the image, `alt`, caption, width/height and `data-full`.
3. Categories are `bathrooms`, `showers`, `kitchens` and `details`; the filter buttons read from `data-filter`.
4. Keep images reasonably sized (WebP recommended, around 1600 px on the long edge).

### Move a hotspot

Edit `x` and `y` in `SS_DATA.hotspots` (percentages of the image area, 0–100). Recheck the marker positions if the image is replaced or cropped. The marker copy should describe only what is visible in that photograph.

### Add a stage photo

Add the image path to the stage in `SS_DATA.stages` and set `placeholder: false` for a real project photograph. Stages 2 and 4 currently use labeled SVG diagrams and keep `placeholder: true`; the viewer badges them “Illustrative image” rather than presenting them as project photos. Leave `image: ""` only if a future stage has neither a photo nor a diagram; the viewer shows a labeled fallback rather than inventing one.

## Before launch: confirmations and assets

These need a decision from the business owner; the site does not invent them.

- **Domain:** confirm `www.showerandspace.com` is canonical, and that the email address and phone number are correct.
- **Form recipient:** set the Netlify notification address and test it. Confirm who monitors submissions.
- **Services:** the kitchen page describes cabinet, countertop, lighting and finishing work. Confirm the company performs or coordinates all of it, and adjust scope language where needed.
- **Photos:** confirm ownership and project accuracy for every image. Kitchen before/after composites and any image not supplied by the company are representative concept images. Captions currently identify locations; change them if that is not accurate.
- **Reviews:** confirm the three quoted Google reviews, names and rating are current and may be displayed.
- **Privacy:** review `privacy.html` for the company’s actual retention and deletion practice. It describes current website behaviour, not a legal policy.
- **Hours and service area:** Mon–Sat, 9am–7pm and the listed North Atlanta cities.
- **Response expectation:** the site deliberately does not promise a response time. Add one only if the company will meet it.
- **Licensing/insurance:** no license, insurance or certification claims are made. Add only verified wording.
- **Permits:** FAQ copy says permits are discussed where required; confirm the company’s actual process.
- **Stage diagrams:** Behind the Tile stages 2 (demolition) and 4 (waterproofing) use labeled SVG diagrams, not project photos. Replace them with real construction photos when available; keep `placeholder: false` only when the image is genuinely from the project.
- **Material swatches:** the kitchen material cards are CSS simulations, not samples from a manufacturer. The page says so; keep that note.
- **Map:** the contact page embeds a Google Map. Confirm the pin and address are correct.

## Accessibility and motion

- Skip link, semantic landmarks, visible focus styles, labelled form fields, fieldsets and error text.
- The gallery lightbox supports keyboard arrows, Escape, focus return and swipe; filters update the URL.
- Behind the Tile layers, hotspots and stages are keyboard-operable; stage changes are announced.
- `prefers-reduced-motion` disables reveal transforms, smooth scrolling and swipe-like transitions.
- With JavaScript unavailable, a `scripting: none` stylesheet reveals the wrapped mobile navigation and keeps reveal content visible.
- At 320 px the header switches to the compact mark/actions and the mobile quick-action bar is fixed to the bottom. The layout is checked for horizontal overflow at 320, 390 and desktop widths.

## QA performed during development

There is no build step or shipped test runner. These checks were run while building the site; repeat them manually after future content changes.

- JavaScript syntax: `node --check` on `main.js`, `site-data.js`, `craft.js` and `estimate-form.js`.
- Static QA: a temporary local checker (not shipped, to keep the publish root clean) verified local links/assets, internal anchors, duplicate IDs, title/description/canonical tags, required form attributes and image `alt` attributes across all nine pages.
- Browser checks: contact service prefill, required-field validation, three single-file photo fields, the 7.5 MB total limit, local-preview refusal, a headerless-200 failure and a simulated Netlify success; Behind the Tile layer switching, hotspot links and generated stage controls; kitchen and bathroom gallery lightboxes.
- Responsive: no horizontal overflow at 390 px or 320 px on the home, kitchens, Behind the Tile and contact pages; shared layouts cover the remaining pages.
- Not performed: a real Netlify submission (no site deployed), a live Google Maps/font load test, screen-reader testing, and full visual review at every breakpoint.

## Known limitations

- The form needs Netlify (or a replacement endpoint with equivalent spam/upload handling). It deliberately refuses to fake success on a static preview.
- Google Fonts and the Google Map require a network connection. There is no analytics or advertising script.
- There is no CMS. Content changes are file edits followed by a deploy.
- Photography and copy should be reviewed by the business before launch; see the confirmation list above.
