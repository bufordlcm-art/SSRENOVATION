/* Shower & Space Renovation — site interactions */
(window.SS_LIVE ? window.SS_LIVE.ready : function (fn) { fn(); })(function () {
  "use strict";

  var body = document.body;
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Sticky header shadow */
  var header = document.querySelector(".site-header");
  if (header) {
    var onHeaderScroll = function () {
      header.classList.toggle("scrolled", window.scrollY > 8);
    };
    onHeaderScroll();
    window.addEventListener("scroll", onHeaderScroll, { passive: true });
  }

  /* Reading progress */
  var progressBar = document.createElement("div");
  progressBar.className = "scroll-progress";
  progressBar.setAttribute("aria-hidden", "true");
  body.appendChild(progressBar);

  var updateProgress = function () {
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var value = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    progressBar.style.transform = "scaleX(" + value + ")";
  };
  updateProgress();
  window.addEventListener("scroll", updateProgress, { passive: true });
  window.addEventListener("resize", updateProgress);

  /* Mobile navigation */
  var navToggle = document.querySelector(".nav-toggle");
  if (navToggle) {
    var nav = document.querySelector(".nav");

    var setNav = function (open, refocus) {
      body.classList.toggle("nav-open", open);
      navToggle.setAttribute("aria-expanded", open ? "true" : "false");
      navToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      body.style.overflow = open ? "hidden" : "";

      if (open) {
        var first = nav && nav.querySelector("a");
        if (first) {
          window.setTimeout(function () {
            first.focus();
          }, 40);
        }
      } else if (refocus) {
        navToggle.focus();
      }
    };

    navToggle.addEventListener("click", function () {
      setNav(!body.classList.contains("nav-open"), true);
    });

    document.querySelectorAll(".nav a").forEach(function (link) {
      link.addEventListener("click", function () {
        setNav(false, false);
      });
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && body.classList.contains("nav-open")) {
        setNav(false, true);
      }
    });
  }

  /* Scroll reveals */
  var revealItems = document.querySelectorAll(".reveal");
  if (revealItems.length) {
    if ("IntersectionObserver" in window && !reduceMotion) {
      var observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add("in");
              observer.unobserve(entry.target);
            }
          });
        },
        { rootMargin: "0px 0px -6% 0px", threshold: 0.06 }
      );
      revealItems.forEach(function (item) {
        observer.observe(item);
      });
    } else {
      revealItems.forEach(function (item) {
        item.classList.add("in");
      });
    }
  }

  /* Before / after slider */
  document.querySelectorAll("[data-ba]").forEach(function (ba) {
    var range = ba.querySelector(".ba-range");
    if (!range) return;

    var update = function (value) {
      ba.style.setProperty("--pos", value + "%");
      range.setAttribute("aria-valuetext", value + "% before, " + (100 - value) + "% after");
    };

    update(range.value);
    range.addEventListener("input", function () {
      update(range.value);
    });
  });

  /* Mobile quick actions */
  var quick = document.createElement("div");
  quick.className = "quick-actions";
  quick.setAttribute("role", "region");
  quick.setAttribute("aria-label", "Quick contact");
  quick.setAttribute("aria-hidden", "true");

  var phoneIcon =
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M3.2 2.4h2.3l1.1 2.9-1.5 1.1a8.4 8.4 0 0 0 4.5 4.5l1.1-1.5 2.9 1.1v2.3c0 .8-.6 1.4-1.4 1.4A11.1 11.1 0 0 1 1.8 3.8c0-.8.6-1.4 1.4-1.4Z"/></svg>';
  var textIcon =
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M2.6 3.1h10.8v7.4H7.4L4.1 13.1v-2.6H2.6Z"/></svg>';
  var arrowIcon =
    '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M3 9 9 3M4 3h5v5"/></svg>';

  var estimateHref = document.querySelector("[data-estimate-form]") ? "#estimate" : "contact.html";
  quick.innerHTML =
    '<a href="tel:+15412208617">' + phoneIcon + "Call</a>" +
    '<a href="sms:+15412208617">' + textIcon + "Text</a>" +
    '<a class="quick-est" href="' + estimateHref + '">Free estimate' + arrowIcon + "</a>";
  body.appendChild(quick);

  var footer = document.querySelector(".site-footer");
  var quickShown = false;
  var setQuick = function (show) {
    if (show === quickShown) return;
    quickShown = show;
    quick.classList.toggle("is-visible", show);
    quick.setAttribute("aria-hidden", show ? "false" : "true");
  };

  var quickTicking = false;
  var onQuickScroll = function () {
    if (quickTicking) return;
    quickTicking = true;
    window.requestAnimationFrame(function () {
      quickTicking = false;
      var footerTop = footer ? footer.getBoundingClientRect().top : window.innerHeight * 2;
      setQuick(footerTop > window.innerHeight * 0.55);
    });
  };
  onQuickScroll();
  setQuick(window.innerWidth <= 760);
  window.addEventListener("scroll", onQuickScroll, { passive: true });
  window.addEventListener("resize", onQuickScroll);

  /* Project gallery filters */
  var filterButtons = Array.prototype.slice.call(document.querySelectorAll("[data-filter]"));
  if (filterButtons.length) {
    var figures = Array.prototype.slice.call(document.querySelectorAll(".gallery figure"));
    var countEl = document.querySelector("[data-filter-count]");

    var updateCount = function () {
      if (!countEl) return;
      var visible = figures.filter(function (figure) {
        return !figure.hidden;
      }).length;
      countEl.textContent = visible + (visible === 1 ? " project" : " projects");
    };

    var applyFilter = function (category, syncUrl) {
      filterButtons.forEach(function (button) {
        var active = button.getAttribute("data-filter") === category;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", active ? "true" : "false");
      });

      figures.forEach(function (figure) {
        var cats = (figure.getAttribute("data-cat") || "").split(" ");
        figure.hidden = category !== "all" && cats.indexOf(category) === -1;
      });

      updateCount();

      if (syncUrl && window.history.replaceState) {
        var next = category === "all" ? location.pathname : location.pathname + "?filter=" + encodeURIComponent(category);
        window.history.replaceState(null, "", next + location.hash);
      }
    };

    filterButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        applyFilter(button.getAttribute("data-filter"), true);
      });
    });

    var requested = "all";
    try {
      requested = new URLSearchParams(window.location.search).get("filter") || "all";
    } catch (err) {
      requested = "all";
    }
    if (!document.querySelector('[data-filter="' + requested + '"]')) requested = "all";
    applyFilter(requested, false);
  }

  /* Lightbox */
  var lightbox = document.querySelector(".lightbox");
  if (lightbox) {
    var lightboxImg = lightbox.querySelector("img");
    var lightboxCap = lightbox.querySelector("figcaption");
    var lightboxCount = lightbox.querySelector("[data-lightbox-count]");
    var closeButton = lightbox.querySelector(".lightbox-close");
    var prevButton = lightbox.querySelector("[data-lightbox-prev]");
    var nextButton = lightbox.querySelector("[data-lightbox-next]");
    var allTriggers = Array.prototype.slice.call(document.querySelectorAll("[data-lightbox]"));
    var triggers = [];
    var current = 0;
    var lastTrigger = null;

    var activeGroup = null;
    var availableTriggers = function () {
      return allTriggers.filter(function (trigger) {
        /* Photos of one project share data-lightbox-group, so the arrows
           step through that project only. */
        if (activeGroup !== null && trigger.getAttribute("data-lightbox-group") !== activeGroup) return false;
        var figure = trigger.closest("figure");
        return !figure || !figure.hidden;
      });
    };

    var showPhoto = function (index) {
      triggers = availableTriggers();
      if (!triggers.length) return;
      current = (index + triggers.length) % triggers.length;
      var trigger = triggers[current];
      var img = trigger.querySelector("img");
      if (!img) return;

      lightboxImg.src = trigger.getAttribute("data-full") || img.src;
      lightboxImg.alt = img.alt;
      if (lightboxCap) {
        lightboxCap.textContent = trigger.getAttribute("data-caption") || img.alt;
      }
      if (lightboxCount) {
        lightboxCount.textContent = current + 1 + " / " + triggers.length;
      }
    };

    var openLightbox = function (trigger) {
      lastTrigger = trigger;
      activeGroup = trigger.getAttribute("data-lightbox-group");
      triggers = availableTriggers();
      current = Math.max(0, triggers.indexOf(trigger));
      showPhoto(current);
      lightbox.classList.add("open");
      lightbox.setAttribute("aria-hidden", "false");
      body.classList.add("lb-open");
      body.style.overflow = "hidden";
      if (closeButton) closeButton.focus();
    };

    var closeLightbox = function () {
      lightbox.classList.remove("open");
      lightbox.setAttribute("aria-hidden", "true");
      body.classList.remove("lb-open");
      body.style.overflow = "";
      if (lastTrigger) lastTrigger.focus();
      document.dispatchEvent(new CustomEvent("ss:lightbox-closed"));
    };

    allTriggers.forEach(function (trigger) {
      trigger.addEventListener("click", function () {
        openLightbox(trigger);
      });
    });

    if (closeButton) closeButton.addEventListener("click", closeLightbox);
    if (prevButton) {
      prevButton.addEventListener("click", function () {
        showPhoto(current - 1);
      });
    }
    if (nextButton) {
      nextButton.addEventListener("click", function () {
        showPhoto(current + 1);
      });
    }

    lightbox.addEventListener("click", function (e) {
      if (e.target === lightbox) closeLightbox();
    });

    document.addEventListener("keydown", function (e) {
      if (!lightbox.classList.contains("open")) return;

      if (e.key === "Escape") {
        closeLightbox();
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        showPhoto(current + 1);
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        showPhoto(current - 1);
        return;
      }
      if (e.key === "Tab") {
        var focusable = [closeButton, prevButton, nextButton].filter(Boolean);
        var active = focusable.indexOf(document.activeElement);
        if (e.shiftKey && active <= 0) {
          e.preventDefault();
          focusable[focusable.length - 1].focus();
        } else if (!e.shiftKey && active === focusable.length - 1) {
          e.preventDefault();
          focusable[0].focus();
        }
      }
    });

    var touchStartX = null;
    lightbox.addEventListener(
      "touchstart",
      function (e) {
        touchStartX = e.touches[0].clientX;
      },
      { passive: true }
    );
    lightbox.addEventListener(
      "touchend",
      function (e) {
        if (touchStartX === null) return;
        var delta = e.changedTouches[0].clientX - touchStartX;
        touchStartX = null;
        if (Math.abs(delta) > 45) showPhoto(current + (delta < 0 ? 1 : -1));
      },
      { passive: true }
    );
  }

  /* Footer year */
  document.querySelectorAll("[data-year]").forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });
});
