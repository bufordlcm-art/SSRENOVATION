/* ==========================================================================
   Behind the Tile — interactions
   --------------------------------------------------------------------------
   Data comes from window.SS_DATA (assets/js/site-data.js):
     - SS_DATA.layers   construction layers
     - SS_CRAFT         craftsmanship photos and markers (assets/js/craft-data.js,
                        built from the /craftsmanship folders)
           - SS_DATA.stages   project stages (photo or clearly labeled diagram)

   Markers are edited in the site admin (/admin > Behind the Tile); the live
   version arrives through assets/js/live.js. The /craftsmanship folders are
   the fallback. No changes are needed here.
   ========================================================================== */

(window.SS_LIVE ? window.SS_LIVE.ready : function (fn) { fn(); })(function () {
  "use strict";

  var data = window.SS_DATA || {};
  var esc = function (v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var layers = data.layers || [];
  var projects = window.SS_CRAFT || data.hotspots || [];
  var stages = data.stages || [];

  /* Deep links can land early, before fonts/images settle. Re-align the
     target once the page has loaded so the sticky header never covers it. */
  (function realignHash() {
    if (!window.location.hash) return;
    var target = document.querySelector(window.location.hash);
    if (!target) return;
    window.addEventListener("load", function () {
      window.setTimeout(function () {
        try {
          target.scrollIntoView({ block: "start", behavior: "instant" });
        } catch (err) {
          target.scrollIntoView({ block: "start" });
        }
      }, 80);
    });
  })();

  /* ------------------------------------------------------------------
     Construction layers
     ------------------------------------------------------------------ */

  (function initLayers() {
    var list = document.querySelector("[data-layer-list]");
    var svg = document.querySelector(".layers-svg");
    if (!list || !svg || !layers.length) return;

    var groups = {};
    svg.querySelectorAll("[data-layer]").forEach(function (group) {
      groups[group.getAttribute("data-layer")] = group;
    });

    var el = {
      step: document.querySelector("[data-layer-step]"),
      title: document.querySelector("[data-layer-title]"),
      summary: document.querySelector("[data-layer-summary]"),
      detail: document.querySelector("[data-layer-detail-text]"),
    };

    var buttons = [];
    var active = -1;

    var setLayer = function (index) {
      index = (index + layers.length) % layers.length;
      if (index === active) return;
      active = index;
      var layer = layers[index];

      if (el.step) el.step.textContent = "Layer " + (index + 1) + " of " + layers.length;
      if (el.title) el.title.textContent = layer.label;
      if (el.summary) el.summary.textContent = layer.summary;
      if (el.detail) el.detail.textContent = layer.detail;

      buttons.forEach(function (button, i) {
        button.setAttribute("aria-pressed", i === index ? "true" : "false");
      });

      Object.keys(groups).forEach(function (id) {
        var group = groups[id];
        var on = id === layer.id;
        group.classList.toggle("is-active", on);
        group.classList.toggle("is-dim", !on);
      });

      /* Keep the real build order (studs at the back, grout at the front).
         Layers in front of the selected one fade further so it shows through. */
      layers.forEach(function (other, n) {
        var g = groups[other.id];
        if (g) g.classList.toggle("is-front", n > index);
      });
    };

    layers.forEach(function (layer, index) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "layer-btn";
      button.setAttribute("aria-pressed", "false");
      button.innerHTML =
        '<span class="n">' +
        String(index + 1).padStart(2, "0") +
        '</span><span class="t">' +
        esc(layer.label) +
        "</span>";
      button.addEventListener("click", function () {
        setLayer(index);
      });
      list.appendChild(button);
      buttons.push(button);
    });

    Object.keys(groups).forEach(function (id) {
      groups[id].addEventListener("click", function () {
        var index = layers.findIndex(function (layer) {
          return layer.id === id;
        });
        if (index > -1) setLayer(index);
      });
    });

    setLayer(0);
  })();

  /* ------------------------------------------------------------------
     Craftsmanship hotspots
     ------------------------------------------------------------------ */

  (function initHotspots() {
    var tabsBox = document.querySelector("[data-hotspot-tabs]");
    var image = document.querySelector("[data-hotspot-img]");
    var markersBox = document.querySelector("[data-hotspot-markers]");
    if (!tabsBox || !image || !markersBox || !projects.length) return;

    var el = {
      caption: document.querySelector("[data-hotspot-caption]"),
      project: document.querySelector("[data-hotspot-project]"),
      count: document.querySelector("[data-hotspot-count]"),
      title: document.querySelector("[data-hotspot-title]"),
      body: document.querySelector("[data-hotspot-body]"),
      detail: document.querySelector("[data-hotspot-detail]"),
      link: document.querySelector("[data-hotspot-link]"),
    };

    var projectIndex = 0;
    var markerIndex = 0;
    var tabs = [];

    var renderMarker = function (index) {
      var project = projects[projectIndex];
      if (!project || !project.markers || !project.markers.length) return;

      markerIndex = (index + project.markers.length) % project.markers.length;
      var marker = project.markers[markerIndex];

      markersBox.querySelectorAll(".hotspot-marker").forEach(function (button, i) {
        button.setAttribute("aria-pressed", i === markerIndex ? "true" : "false");
      });

      if (el.project) el.project.textContent = project.title;
      if (el.count) el.count.textContent = markerIndex + 1 + " / " + project.markers.length;
      if (el.title) el.title.textContent = marker.title;
      if (el.body) el.body.textContent = marker.body;
      if (el.detail) el.detail.textContent = marker.detail || "";
      if (el.link) {
        var linkLabel = marker.detail || project.service || "this detail";
        el.link.href = marker.link || project.serviceHref || "contact.html";
        el.link.textContent = "Explore " + linkLabel.charAt(0).toLowerCase() + linkLabel.slice(1);
      }
    };

    var renderProject = function (index) {
      projectIndex = (index + projects.length) % projects.length;
      var project = projects[projectIndex];

      tabs.forEach(function (tab, i) {
        tab.setAttribute("aria-pressed", i === projectIndex ? "true" : "false");
      });

      image.src = project.image;
      image.alt = project.alt || project.title;
      if (el.caption) el.caption.textContent = project.title;

      markersBox.innerHTML = "";
      (project.markers || []).forEach(function (marker, i) {
        var button = document.createElement("button");
        button.type = "button";
        button.className = "hotspot-marker";
        button.style.left = marker.x + "%";
        button.style.top = marker.y + "%";
        button.setAttribute("aria-pressed", "false");
        button.setAttribute(
          "aria-label",
          "Detail " + (i + 1) + ": " + marker.title
        );
        button.textContent = i + 1;
        button.addEventListener("click", function () {
          renderMarker(i);
        });
        markersBox.appendChild(button);
      });

      renderMarker(0);
    };

    projects.forEach(function (project, index) {
      var tab = document.createElement("button");
      tab.type = "button";
      tab.className = "hotspot-tab";
      tab.setAttribute("aria-pressed", "false");
      tab.textContent = project.title;
      tab.addEventListener("click", function () {
        renderProject(index);
      });
      tabsBox.appendChild(tab);
      tabs.push(tab);
    });

    var prev = document.querySelector("[data-hotspot-prev]");
    var next = document.querySelector("[data-hotspot-next]");
    if (prev) {
      prev.addEventListener("click", function () {
        renderMarker(markerIndex - 1);
      });
    }
    if (next) {
      next.addEventListener("click", function () {
        renderMarker(markerIndex + 1);
      });
    }

    renderProject(0);
  })();

  /* ------------------------------------------------------------------
     Project stages
     ------------------------------------------------------------------ */

  (function initStages() {
    var timeline = document.querySelector("[data-stage-timeline]");
    var frame = document.querySelector("[data-stage-frame]");
    var image = document.querySelector("[data-stage-img]");
    var placeholder = document.querySelector("[data-stage-placeholder]");
    var badge = document.querySelector("[data-stage-badge]");
    if (!timeline || !frame || !image || !stages.length) return;

    var el = {
      step: document.querySelector("[data-stage-step]"),
      title: document.querySelector("[data-stage-title]"),
      note: document.querySelector("[data-stage-note]"),
      caption: document.querySelector(".stage-caption"),
    };

    if (el.caption) el.caption.setAttribute("aria-live", "polite");

    var buttons = [];
    var active = -1;

    var show = function (index) {
      index = (index + stages.length) % stages.length;
      active = index;
      var stage = stages[index];

      buttons.forEach(function (button, i) {
        button.setAttribute("aria-pressed", i === index ? "true" : "false");
      });

      if (el.step) el.step.textContent = "Stage " + (index + 1) + " of " + stages.length;
      if (el.title) el.title.textContent = stage.label;
      if (el.note) el.note.textContent = stage.note || "";

      var hasImage = Boolean(stage.image);
      image.hidden = !hasImage;
      if (hasImage) {
        image.src = stage.image;
        image.alt = stage.label + " — " + (stage.note || "project photograph");
      } else {
        image.removeAttribute("src");
      }
      if (placeholder) placeholder.hidden = hasImage;
      if (badge) {
        badge.textContent = hasImage ? (stage.placeholder ? "Diagram" : "Project photo") : "Illustrative stage";
      }
    };

    stages.forEach(function (stage, index) {
      var li = document.createElement("li");
      var button = document.createElement("button");
      button.type = "button";
      button.className = "stage-btn";
      button.setAttribute("aria-pressed", "false");

      var thumb = '<span class="stage-thumb">';
      if (stage.image) {
        thumb += '<img src="' + esc(stage.image) + '" alt="" loading="lazy">';
      } else {
        thumb += "No photo";
      }
      thumb += "</span>";

      button.innerHTML =
        thumb +
        '<span><span class="stage-index">Stage ' +
        (index + 1) +
        '</span><span class="stage-label">' +
        esc(stage.label) +
        "</span></span>";

      button.addEventListener("click", function () {
        show(index);
      });

      li.appendChild(button);
      timeline.appendChild(li);
      buttons.push(button);
    });

    var prev = document.querySelector("[data-stage-prev]");
    var next = document.querySelector("[data-stage-next]");
    if (prev) {
      prev.addEventListener("click", function () {
        show(active - 1);
      });
    }
    if (next) {
      next.addEventListener("click", function () {
        show(active + 1);
      });
    }

    var startX = null;
    frame.addEventListener(
      "touchstart",
      function (event) {
        startX = event.touches[0].clientX;
      },
      { passive: true }
    );
    frame.addEventListener(
      "touchend",
      function (event) {
        if (startX === null) return;
        var delta = event.changedTouches[0].clientX - startX;
        startX = null;
        if (Math.abs(delta) > 45) show(active + (delta < 0 ? 1 : -1));
      },
      { passive: true }
    );

    show(0);
  })();
});
