/* Everything site-specific about the dashboard lives here, so the same
   admin (admin/, netlify/, assets/js/live.js) can be reused for another
   website by changing this file and tagging that site's HTML
   (data-edit / data-img / data-section, see README "Reusing the admin"). */
window.SS_SITE = {
  name: "Shower & Space Renovation",
  pages: [
    ["index", "Home"],
    ["services", "Bathrooms"],
    ["kitchens", "Kitchens"],
    ["projects", "Projects"],
    ["behind-the-tile", "Behind the Tile"],
    ["about", "About"],
    ["reviews", "Reviews"],
    ["contact", "Contact"],
    ["project", "Single project page"],
  ],
  links: [
    ["", "(none)"],
    ["services.html#bathrooms", "Bathrooms page — remodels"],
    ["services.html#showers", "Bathrooms page — showers"],
    ["services.html#vanities", "Bathrooms page — vanities"],
    ["kitchens.html", "Kitchens page"],
    ["projects.html", "Projects page"],
    ["behind-the-tile.html", "Behind the Tile (top)"],
    ["behind-the-tile.html#layers", "Behind the Tile — layers"],
    ["behind-the-tile.html#tile-work", "Behind the Tile — tile in any room"],
    ["about.html", "About page"],
    ["contact.html", "Contact / free estimate"],
  ],
  categories: { bathrooms: "Bathrooms", kitchens: "Kitchens", other: "Other" },
  /* The site's own colors (assets/css/styles.css :root), shown as "original". */
  colors: [
    ["background", "Page background", "#f8f3ea"],
    ["surface", "Cards and panels", "#fffdf9"],
    ["surface-alt", "Alternate sections", "#e9ddcc"],
    ["surface-warm", "Warm accents", "#d6c3aa"],
    ["heading", "Headings", "#503126"],
    ["text", "Body text", "#292723"],
    ["text-secondary", "Secondary text", "#5d5147"],
    ["primary", "Buttons and links", "#4c5535"],
    ["primary-hover", "Button hover", "#394129"],
    ["accent", "Accent", "#98543d"],
    ["border", "Lines and borders", "#c5b5a1"],
    ["dark", "Dark areas (footer)", "#30241e"],
    ["on-dark", "Text on dark areas", "#fffdf9"],
  ],
  fonts: ["Lora", "Playfair Display", "Merriweather", "Libre Baskerville", "Cormorant Garamond", "DM Serif Display",
    "Source Sans 3", "Open Sans", "Lato", "Nunito Sans", "Inter", "Roboto", "Montserrat", "Raleway", "Poppins", "Work Sans"],
  originalFonts: { heading: "Lora", body: "Source Sans 3" },
  originalRadius: 8,
};
