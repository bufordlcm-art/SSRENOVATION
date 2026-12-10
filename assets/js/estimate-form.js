/* Estimate form — Netlify Forms submission with validation and photo handling. */
(function () {
  "use strict";

  var form = document.querySelector("[data-estimate-form]");
  if (!form) return;

  var statusEl = form.querySelector("[data-form-status]");
  var submitButton = form.querySelector("[data-submit]");
  var servicesBoxes = Array.prototype.slice.call(form.querySelectorAll('input[name="services"]'));
  var servicesSummary = form.querySelector("[data-services-summary]");
  var servicesError = form.querySelector("[data-services-error]");
  var photoInputs = Array.prototype.slice.call(form.querySelectorAll("[data-photo-input]"));
  var photoError = form.querySelector("[data-photo-error]");
  var successPanel = document.querySelector("[data-estimate-success]");
  var resetButton = document.querySelector("[data-reset-form]");
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  /* Netlify Forms accepts one file per field and an 8 MB request total. */
  var maxTotalPhotoBytes = 7.5 * 1024 * 1024;
  var submitting = false;

  if (statusEl) statusEl.tabIndex = -1;
  if (servicesError) servicesError.tabIndex = -1;

  var setStatus = function (message, isError) {
    if (!statusEl) return;
    statusEl.textContent = message || "";
    statusEl.classList.toggle("is-visible", Boolean(message));
    statusEl.classList.toggle("is-error", Boolean(isError));
  };

  var setPhotoError = function (message) {
    if (!photoError) return;
    photoError.textContent = message || "";
    photoError.hidden = !message;
    photoInputs.forEach(function (input) {
      input.setAttribute("aria-invalid", message ? "true" : "false");
    });
  };

  var pickedServices = function () {
    return servicesBoxes
      .filter(function (box) {
        return box.checked;
      })
      .map(function (box) {
        return box.value;
      });
  };

  var syncServices = function () {
    var picked = pickedServices();
    if (servicesSummary) servicesSummary.value = picked.join("; ");
    if (servicesError) servicesError.hidden = picked.length > 0;
    return picked;
  };

  servicesBoxes.forEach(function (box) {
    box.addEventListener("change", syncServices);
  });

  /* Pre-select from a kitchen/bathroom CTA. */
  try {
    var requested = (new URLSearchParams(window.location.search).get("service") || "").toLowerCase();
    var wanted = {
      kitchen: "Kitchen renovation",
      bathrooms: "Bathroom renovation",
      bathroom: "Bathroom renovation",
      bath: "Bathroom renovation",
      shower: "Custom shower installation",
      "tub-to-shower": "Tub-to-shower conversion",
      tile: "Tile installation",
      backsplash: "Backsplash installation",
    }[requested];

    if (wanted) {
      servicesBoxes.forEach(function (box) {
        if (box.value === wanted) box.checked = true;
      });
    }
  } catch (err) {
    /* Older browser: no query-string prefill. */
  }
  syncServices();

  var validatePhotos = function () {
    var files = [];
    var total = 0;

    for (var i = 0; i < photoInputs.length; i += 1) {
      var input = photoInputs[i];
      var selected = Array.prototype.slice.call(input.files || []);
      if (selected.length > 1) {
        setPhotoError("Choose one photo per field.");
        return false;
      }
      files = files.concat(selected);
    }

    for (var j = 0; j < files.length; j += 1) {
      var file = files[j];
      var nameLooksLikeImage = /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name || "");
      if (file.type && file.type.indexOf("image/") !== 0 && !nameLooksLikeImage) {
        setPhotoError("“" + file.name + "” does not look like an image. Choose JPG, PNG, WebP or HEIC photos.");
        return false;
      }
      total += file.size;
    }

    if (total > maxTotalPhotoBytes) {
      setPhotoError("Those photos total more than 7.5 MB. Netlify accepts up to 8 MB for the whole request, so please choose smaller copies or fewer photos.");
      return false;
    }

    setPhotoError("");
    return true;
  };

  photoInputs.forEach(function (input) {
    input.addEventListener("change", validatePhotos);
  });

  var fallbackUsed = false;

  var isLocalPreview = function () {
    var host = window.location.hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
  };

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (submitting) return;
    setStatus("");

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    var picked = syncServices();
    if (!picked.length) {
      if (servicesError) {
        servicesError.hidden = false;
        servicesError.focus();
      }
      setStatus("Choose at least one service so we can route your request.", true);
      return;
    }

    if (!validatePhotos()) {
      if (photoInputs[0]) photoInputs[0].focus();
      return;
    }

    /* A static preview server answers POST with the site itself, which can look
       like a successful Netlify submission. Never show a false success. */
    if (isLocalPreview()) {
      setStatus(
        (window.SS_LIVE && SS_LIVE.phoneText || String)("This local preview is not connected to Netlify, so the request was not sent. On the live site it is delivered to the company. You can still call or text (541) 220-8617."),
        true
      );
      if (statusEl) statusEl.focus();
      return;
    }

    var data = new FormData(form);
    data.set("form-name", "estimate");
    /* Questions added in the dashboard travel together in one field. */
    var extra = Array.prototype.map.call(form.querySelectorAll("[data-q]"), function (q) {
      var v = q.type === "checkbox" ? (q.checked ? "Yes" : "") : String(q.value || "").trim();
      return v ? q.getAttribute("data-q-label") + ": " + v : "";
    }).filter(Boolean).join("\n");
    data.set("extra_answers", extra);
    data.set("services_summary", picked.join("; "));
    /* Leave out photo fields the visitor left empty, so the request only
       carries real files. */
    photoInputs.forEach(function (input) {
      if (!input.files || !input.files.length) data.delete(input.name);
    });

    var originalButton = submitButton ? submitButton.innerHTML : "";
    submitting = true;
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.classList.add("is-loading");
      submitButton.textContent = "Sending…";
    }
    form.setAttribute("aria-busy", "true");

    /* Post to this page's own address; Netlify accepts form posts on any path. */
    fetch(window.location.pathname || "/", {
      method: "POST",
      body: data,
    })
      .then(function (response) {
        var server = (response.headers.get("server") || "").toLowerCase();
        var netlifySignal = server.indexOf("netlify") > -1 || response.headers.has("x-nf-request-id");
        /* Fail closed: a plain static host can answer POST / with a 200. */
        if (!response.ok || !netlifySignal) {
          /* For the site owner: 404 here usually means Netlify form detection
             is off for this site (Site configuration > Forms). */
          if (window.console) console.warn("Estimate form: server answered " + response.status + (netlifySignal ? "" : " (not Netlify)"));
          throw new Error("Form endpoint did not accept the submission");
        }
        return response;
      })
      .then(function () {
        form.hidden = true;
        if (successPanel) {
          successPanel.hidden = false;
          try {
            successPanel.focus({ preventScroll: true });
          } catch (err) {
            successPanel.focus();
          }
          successPanel.scrollIntoView({
            behavior: reduceMotion ? "auto" : "smooth",
            block: "center",
          });
        }
        setStatus("");
      })
      .catch(function (err) {
        if (window.console) console.warn("Estimate form: background send failed (" + (err && err.message) + "). Sending the normal way instead.");
        /* Plan B: send the form the ordinary browser way. Netlify then shows its
           own "Thank you" page with a link back to the site. */
        if (!fallbackUsed) {
          fallbackUsed = true;
          try {
            HTMLFormElement.prototype.submit.call(form);
            return;
          } catch (e) {
            /* fall through to the message below */
          }
        }
        setStatus(
          (window.SS_LIVE && SS_LIVE.phoneText || String)("We could not send the form just now. Please try again, or call or text (541) 220-8617."),
          true
        );
        if (statusEl) statusEl.focus();
      })
      .finally(function () {
        submitting = false;
        if (submitButton) {
          submitButton.disabled = false;
          submitButton.classList.remove("is-loading");
          submitButton.innerHTML = originalButton;
        }
        form.removeAttribute("aria-busy");
      });
  });

  if (resetButton) {
    resetButton.addEventListener("click", function () {
      form.reset();
      form.hidden = false;
      if (successPanel) successPanel.hidden = true;
      if (servicesSummary) servicesSummary.value = "";
      if (servicesError) servicesError.hidden = true;
      setPhotoError("");
      setStatus("");
      var firstField = form.querySelector("#first-name");
      if (firstField) firstField.focus();
    });
  }
})();
