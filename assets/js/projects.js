/* Renders the project gallery (projects.html) and single project pages
   (project.html) from window.SS_PROJECTS, which scripts/build-projects.js
   generates from the /projects folders. Loaded before main.js so the
   existing filters and lightbox pick up the rendered photos. */
(window.SS_LIVE ? window.SS_LIVE.ready : function (fn) { fn(); })(function () {
  var data = window.SS_PROJECTS || [];
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  var link = function (p) {
    return "project.html?id=" + encodeURIComponent(p.id);
  };
  var paragraphs = function (text) {
    return String(text || "")
      .split(/\n\s*\n/)
      .map(function (para) { return para.trim(); })
      .filter(Boolean)
      .map(function (para) { return "<p>" + esc(para).replace(/\n/g, "<br>") + "</p>"; })
      .join("");
  };

  /* Projects page: one card per project folder */
  var grid = document.querySelector("[data-project-grid]");
  if (grid) {
    /* data-category="kitchens" (Kitchens page) shows only that category. */
    var only = grid.getAttribute("data-category");
    if (only) data = data.filter(function (p) { return p.category === only; });
    /* Projects filed under "Other renovations" get their own filter button. */
    var filterGroup = document.querySelector(".filters");
    if (!only && filterGroup && data.some(function (p) { return p.category === "other"; }) && !filterGroup.querySelector('[data-filter="other"]')) {
      var otherBtn = document.createElement("button");
      otherBtn.className = "filter";
      otherBtn.type = "button";
      otherBtn.setAttribute("data-filter", "other");
      otherBtn.setAttribute("aria-pressed", "false");
      otherBtn.textContent = "Other";
      var countSpan = filterGroup.querySelector("[data-filter-count]");
      filterGroup.insertBefore(otherBtn, countSpan);
    }
    if (!data.length) {
      grid.outerHTML = '<p class="gallery-note">Project photos are coming soon.</p>';
    } else {
      grid.classList.add("project-grid");
      grid.innerHTML = data
        .map(function (p) {
          var count = p.photos.length;
          var sub = p.label || p.location || "";
          var photos = p.photos
            .map(function (ph, n) {
              return (
                '<img class="project-photo' + (n === 0 ? " is-shown" : "") + '" src="' + esc(ph.src) + '"' +
                ' alt="' + (n === 0 ? esc(p.title) : "") + '"' + (n === 0 ? "" : ' aria-hidden="true"') + ' loading="lazy">'
              );
            })
            .join("");
          return (
            '<figure data-cat="' + esc(p.category) + '" class="reveal project-card">' +
            '<a class="project-media" href="' + link(p) + '"' + (count > 1 ? " data-rotator" : "") + ">" +
            photos +
            (count > 1 ? '<span class="project-count" aria-hidden="true">' + count + " photos</span>" : "") +
            '<span class="sr-only">View project: </span>' +
            "</a>" +
            "<figcaption><span><strong>" + esc(p.title) + (p.draft ? ' <em class="draft-tag">(draft)</em>' : "") + "</strong>" + esc(sub) +
            '<a class="project-more" href="' + link(p) + '" tabindex="-1" aria-hidden="true">See all photos <span>→</span></a>' +
            "</span><span>" + esc(p.categoryLabel) + "</span></figcaption>" +
            "</figure>"
          );
        })
        .join("");
      watchBroken(grid, function (img) {
        var card = img.closest(".project-card");
        var media = img.parentNode;
        img.classList.add("is-broken");
        img.classList.remove("is-shown");
        var good = media.querySelectorAll(".project-photo:not(.is-broken)");
        if (!good.length) {
          /* Every photo in this folder is gone: drop the card, never show an empty box. */
          if (card && card.parentNode) card.parentNode.removeChild(card);
          if (!grid.querySelector(".project-card")) {
            grid.outerHTML = '<p class="gallery-note">Project photos are coming soon.</p>';
          }
          return;
        }
        if (!media.querySelector(".project-photo.is-shown")) {
          good[0].classList.add("is-shown");
          good[0].alt = (card.querySelector("strong") || {}).textContent || "";
          good[0].removeAttribute("aria-hidden");
        }
        var countEl = media.querySelector(".project-count");
        if (countEl) {
          if (good.length > 1) countEl.textContent = good.length + " photos";
          else countEl.parentNode.removeChild(countEl);
        }
      });
      startRotators(grid);
    }
  }

  /* Calls onBroken(img) for every photo in root that fails to load (for
     example a photo deleted from its folder before the lists were updated). */
  function watchBroken(root, onBroken) {
    root.addEventListener("error", function (e) {
      if (e.target && e.target.tagName === "IMG") onBroken(e.target);
    }, true);
    Array.prototype.forEach.call(root.querySelectorAll("img"), function (img) {
      if (img.complete && img.getAttribute("src") && !img.naturalWidth) onBroken(img);
    });
  }

  /* Single project page */
  var view = document.querySelector("[data-project-view]");
  if (view) {
    var id = new URLSearchParams(window.location.search).get("id") || "";
    var project = null;
    for (var i = 0; i < data.length; i++) if (data[i].id === id) project = data[i];

    var titleEl = view.querySelector("[data-project-title]");
    var metaEl = view.querySelector("[data-project-meta]");
    var descEl = view.querySelector("[data-project-description]");
    var photosEl = document.querySelector("[data-project-photos]");
    var navEl = document.querySelector("[data-project-nav]");

    if (!project) {
      titleEl.textContent = "Project not found";
      descEl.innerHTML = '<p>This project may have been moved or renamed. <a class="text-link" href="projects.html">See all projects <span aria-hidden="true">→</span></a></p>';
      if (photosEl) photosEl.parentNode.removeChild(photosEl);
      return;
    }

    document.title = project.title + " — " + project.categoryLabel + " Project | Shower & Space Renovation";
    var metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && project.description) metaDesc.setAttribute("content", project.description.slice(0, 155));

    titleEl.textContent = project.title;
    var bits = ['<a href="projects.html?filter=' + esc(project.category) + '">' + esc(project.categoryLabel) + "</a>"];
    if (project.location) bits.push("<span>" + esc(project.location) + "</span>");
    if (project.label) bits.push("<span>" + esc(project.label) + "</span>");
    bits.push("<span>" + project.photos.length + (project.photos.length === 1 ? " photo" : " photos") + "</span>");
    metaEl.innerHTML = bits.join('<span class="dot" aria-hidden="true"></span>');
    descEl.innerHTML = paragraphs(project.description);
    if (project.draft) {
      titleEl.insertAdjacentHTML("beforeend", ' <em class="draft-tag">(draft, not public yet)</em>');
    }

    /* Before & after pair chosen in the dashboard: a drag slider above the photos. */
    if (project.beforeAfter && photosEl) {
      var baBox = document.createElement("div");
      baBox.className = "project-ba reveal";
      baBox.innerHTML =
        '<div class="ba" data-ba>' +
        '<img class="ba-after" src="' + esc(project.beforeAfter.after) + '" alt="' + esc(project.title) + ' after">' +
        '<img class="ba-before" src="' + esc(project.beforeAfter.before) + '" alt="' + esc(project.title) + ' before">' +
        '<span class="ba-tag before">Before</span><span class="ba-tag after">After</span>' +
        '<div class="ba-handle" aria-hidden="true"><span class="ba-knob"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M9.5 7 4.5 12l5 5M14.5 7l5 5-5 5"/></svg></span></div>' +
        '<input class="ba-range" type="range" min="0" max="100" value="50" step="1" aria-label="Compare ' + esc(project.title) + ' before and after">' +
        "</div>" +
        '<p class="project-ba-note">Drag the handle to compare before and after.</p>';
      photosEl.parentNode.insertBefore(baBox, photosEl);
    }

    photosEl.innerHTML = project.photos
      .map(function (ph, n) {
        return (
          '<figure class="reveal">' +
          '<button type="button" data-lightbox data-caption="' + esc(project.title + " · photo " + (n + 1)) + '" data-full="' + esc(ph.src) + '">' +
          '<img src="' + esc(ph.src) + '" alt="' + esc(ph.alt) + '"' + (n > 2 ? ' loading="lazy"' : "") + ">" +
          "</button></figure>"
        );
      })
      .join("");
    watchBroken(photosEl, function (img) {
      var fig = img.closest("figure");
      if (fig && fig.parentNode) fig.parentNode.removeChild(fig);
      if (!photosEl.querySelector("figure")) {
        photosEl.innerHTML = '<p class="gallery-note">Photos for this project are being updated.</p>';
      }
    });

    if (navEl) {
      var same = data.filter(function (p) { return p.category === project.category; });
      var at = same.indexOf(project);
      var prev = same[at - 1], next = same[at + 1];
      navEl.innerHTML =
        (prev ? '<a class="text-link" href="' + link(prev) + '"><span aria-hidden="true">←</span> ' + esc(prev.title) + "</a>" : "<span></span>") +
        '<a class="text-link" href="projects.html">All projects</a>' +
        (next ? '<a class="text-link" href="' + link(next) + '">' + esc(next.title) + ' <span aria-hidden="true">→</span></a>' : "<span></span>");
    }
  }

  /* Cards with several photos fade through them, first photo first.
     Clicking a card opens the project page with every photo.
     Pauses on hover or keyboard focus, off-screen, while a photo is open,
     and never runs for visitors who ask for reduced motion. */
  function startRotators(root) {
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    var boxes = Array.prototype.slice.call(root.querySelectorAll("[data-rotator]"));
    var visible = new Set();
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) visible.add(e.target); else visible.delete(e.target); });
      }, { threshold: 0.4 });
      boxes.forEach(function (b) { io.observe(b); });
    } else {
      boxes.forEach(function (b) { visible.add(b); });
    }
    var paused = function (box) {
      return !visible.has(box) || box.matches(":hover") || box.contains(document.activeElement) ||
        document.body.classList.contains("lb-open") || document.hidden || box.closest("figure").hidden;
    };
    boxes.forEach(function (box, n) {
      /* Photos that failed to load are skipped. */
      var next = function () {
        var shots = Array.prototype.slice.call(box.querySelectorAll(".project-photo:not(.is-broken)"));
        if (shots.length < 2) return;
        var cur = box.querySelector(".project-photo.is-shown");
        var at = Math.max(0, shots.indexOf(cur));
        if (cur) cur.classList.remove("is-shown");
        shots[(at + 1) % shots.length].classList.add("is-shown");
      };
      /* Stagger the cards so they don't all change at once. */
      window.setTimeout(function () {
        window.setInterval(function () {
          if (box.isConnected && !paused(box)) next();
        }, 4500);
      }, 1200 + (n % 4) * 900);
    });
  }
});
