(function () {
  "use strict";

  var CLICKID_TIMEOUT_MS = 5000;
  var STORAGE_KEY = "rt_clickid";
  var CTA_SELECTOR = ".cta";

  function trackingHost() {
    var host = (window.location.hostname || "").replace(/^www\./i, "");
    return host || "localhost";
  }

  function trackedUrl(clickid) {
    var base = "https://trk." + trackingHost() + "/click";
    if (clickid) {
      return base + "?clickid=" + encodeURIComponent(clickid);
    }
    return base;
  }

  function urlClickid() {
    try {
      return new URLSearchParams(window.location.search).get("clickid") || "";
    } catch (e) {
      return "";
    }
  }

  function storedClickid() {
    try {
      return window.localStorage.getItem(STORAGE_KEY) || "";
    } catch (e) {
      return "";
    }
  }

  function saveClickid(clickid) {
    if (!clickid) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, clickid);
    } catch (e) {
      /* ignore quota / private mode */
    }
  }

  function fetchClickid(useFallback) {
    var controller =
      typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = null;
    var body = new URLSearchParams({
      referrer: window.location.href
    });

    if (useFallback) {
      body.set("use_fallback", "1");
    }

    var options = {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
      },
      body: body
    };

    if (controller) {
      options.signal = controller.signal;
      timer = window.setTimeout(function () {
        controller.abort();
      }, CLICKID_TIMEOUT_MS);
    }

    return fetch("./clickid.php", options)
      .then(function (response) {
        if (!response.ok) {
          throw new Error("clickid http " + response.status);
        }
        return response.json();
      })
      .then(function (data) {
        if (!data || !data.ok || !data.clickid) {
          throw new Error((data && data.error) || "no clickid");
        }
        return String(data.clickid);
      })
      .finally(function () {
        if (timer) {
          window.clearTimeout(timer);
        }
      });
  }

  function resolveClickid() {
    return fetchClickid(false)
      .catch(function () {
        return fetchClickid(true);
      })
      .catch(function () {
        var fromUrl = urlClickid();
        if (fromUrl) return fromUrl;

        var fromStore = storedClickid();
        if (fromStore) return fromStore;

        return fetchClickid(true);
      });
  }

  function ctaButtons() {
    return Array.prototype.slice.call(document.querySelectorAll(CTA_SELECTOR));
  }

  function setCtasLoading() {
    ctaButtons().forEach(function (cta) {
      cta.href = "#";
      cta.classList.add("is-loading");
      cta.style.pointerEvents = "none";
      cta.setAttribute("aria-busy", "true");
    });
  }

  function enableCtas(href) {
    ctaButtons().forEach(function (cta) {
      cta.href = href;
      cta.classList.remove("is-loading");
      cta.style.pointerEvents = "";
      cta.removeAttribute("aria-busy");
    });
  }

  function initClickidTracking() {
    setCtasLoading();

    resolveClickid()
      .then(function (clickid) {
        saveClickid(clickid);
        enableCtas(trackedUrl(clickid));
      })
      .catch(function () {
        enableCtas(trackedUrl(""));
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initClickidTracking);
  } else {
    initClickidTracking();
  }
})();
