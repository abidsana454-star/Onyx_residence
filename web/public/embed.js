/*!
 * Onyx Renders website widget (P8 week 29).
 * Paste on any website:
 *   <div data-onyx-embed data-project="magnolia-trace" data-mode="masterplan"></div>
 *   <script src="https://app.onyxrenders.com/embed.js" async></script>
 * data-mode: full | masterplan | finder   ·   data-min-height: starting height in px (default 480)
 * The iframe grows / shrinks with its content (the widget posts its height; only messages from our own origin count).
 */
(function () {
  "use strict";
  if (window.OnyxEmbed) return window.OnyxEmbed.scan();
  var script = document.currentScript || document.querySelector('script[src*="/embed.js"]');
  var base = new URL(script ? script.src : "/embed.js", location.href).origin;
  var MODES = { full: 1, masterplan: 1, finder: 1 };
  var frames = [];

  function mount(el) {
    if (!el || el.getAttribute("data-onyx-mounted")) return;
    var slug = (el.getAttribute("data-project") || "").replace(/[^a-z0-9-]/gi, "");
    if (!slug) return console.warn("[onyx] data-project is missing on", el);
    var mode = el.getAttribute("data-mode");
    if (!MODES[mode]) mode = "full";
    var min = parseInt(el.getAttribute("data-min-height") || "480", 10) || 480;
    var f = document.createElement("iframe");
    f.src = base + "/embed/" + slug + "?mode=" + mode;
    f.title = el.getAttribute("data-title") || (mode === "finder" ? "Unit finder" : mode === "masterplan" ? "Interactive masterplan" : "Project");
    f.loading = "lazy";
    f.setAttribute("allow", "fullscreen; clipboard-write");
    f.setAttribute("allowfullscreen", "");
    f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    f.style.cssText = "display:block;width:100%;border:0;overflow:hidden;height:" + min + "px;transition:height .2s ease";
    el.setAttribute("data-onyx-mounted", "1");
    el.appendChild(f);
    frames.push(f);
  }

  function scan(root) {
    var list = (root || document).querySelectorAll("[data-onyx-embed]");
    for (var i = 0; i < list.length; i++) mount(list[i]);
  }

  window.addEventListener("message", function (e) {
    if (e.origin !== base) return;
    var d = e.data;
    if (!d || d.type !== "onyx:embed:height" || !(d.height > 0)) return;
    for (var i = 0; i < frames.length; i++) {
      if (frames[i].contentWindow === e.source) frames[i].style.height = Math.min(Math.ceil(d.height), 20000) + "px";
    }
  });

  window.OnyxEmbed = { scan: scan, mount: mount, version: "1.0.0" };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { scan(); });
  else scan();
  // site builders (Webflow, Wix, WordPress page builders) sometimes add the box after the script ran
  if (window.MutationObserver) {
    new MutationObserver(function () { scan(); }).observe(document.documentElement, { childList: true, subtree: true });
  }
})();
