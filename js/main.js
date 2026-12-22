/*
 * Le Premier Goûter — site script (plain JavaScript, no framework).
 *
 * The page content lives in index.html (in French). This file adds:
 *   - language switching (FR / EN / PL) using js/translations.js
 *   - the pop-ups: search, settings, reservation form, menu ("la carte"), photo lightbox
 *   - the mobile menu, the FAQ accordion, scroll progress and reveal animations
 */
(function () {
  "use strict";

  var I18N = window.LPG_I18N;
  var LANGS = [
    { code: "fr", name: "Français", short: "FR" },
    { code: "en", name: "English", short: "EN" },
    { code: "pl", name: "Polski", short: "PL" },
  ];
  var LANG_KEY = "lpg-lang";
  var MOTION_KEY = "lpg-reduce-motion";

  // Google Form that receives reservations
  var FORM_ID = "1FAIpQLSfpAjkbQaGLe3CDy53ukY0gQu8zLBLe7NycNqpQFtr6o9TQMw";
  var FORM_URL = "https://docs.google.com/forms/d/e/" + FORM_ID + "/formResponse";
  var FORM_ENTRY_ALL = "entry.1061715029";
  var FORM_ENTRY_DRINKS = "entry.1983391653";
  var FORM_OTHER = "__other_option__";

  var GALLERY_ORDER = ["crepes", "mocktails", "latte", "dessert"];
  var GALLERY_IMAGES = {
    crepes: "images/crepes.jpg",
    mocktails: "images/mocktails.jpg",
    latte: "images/latte.jpg",
    dessert: "images/panna-cotta.jpg",
  };
  var MENU_ICONS = ["Croissant", "CupSoda", "Coffee"];

  /* ------------------------------------------------------------------ */
  /* Helpers                                                            */
  /* ------------------------------------------------------------------ */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function kebab(s) { return s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase(); }

  // Lucide icon (same markup as the original site)
  function icon(name, size, opts) {
    opts = opts || {};
    size = size || 24;
    var cls = "lucide lucide-" + kebab(name) + (opts.className ? " " + opts.className : "");
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (opts.strokeWidth || 2) +
      '" stroke-linecap="round" stroke-linejoin="round" class="' + cls + '"' +
      (opts.hidden ? ' aria-hidden="true"' : "") + ">" + ICONS[name] + "</svg>";
  }

  function eyebrow(text, extraClass) {
    return '<p class="eyebrow' + (extraClass ? " " + extraClass : "") +
      '"><span class="eyebrow-line" aria-hidden="true"></span>' + esc(text) + "</p>";
  }

  function pad2(n) { return String(n).padStart(2, "0"); }

  function normalize(s) {
    return String(s).toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function guestsLabel(n, lang) {
    if (lang === "en") return n + " " + (n === 1 ? "guest" : "guests");
    if (lang === "pl") {
      if (n === 1) return "1 osoba";
      var a = n % 10, b = n % 100;
      return a >= 2 && a <= 4 && (b < 12 || b > 14) ? n + " osoby" : n + " osób";
    }
    return n + " " + (n > 1 ? "personnes" : "personne");
  }

  function resultsLabel(n, lang) {
    if (lang === "en") return n + " " + (n === 1 ? "result" : "results");
    if (lang === "pl") {
      if (n === 1) return "1 wynik";
      var a = n % 10, b = n % 100;
      return a >= 2 && a <= 4 && (b < 12 || b > 14) ? n + " wyniki" : n + " wyników";
    }
    return n + " " + (n > 1 ? "résultats" : "résultat");
  }

  function flag(code) {
    if (code === "fr") {
      return '<svg class="flag" viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" rx="3" fill="#FFFFFF"></rect><path d="M0 0h10v20H0z" fill="#2E4A8F"></path><path d="M20 0h10v20H20z" fill="#D94843"></path><rect x=".5" y=".5" width="29" height="19" rx="2.5" fill="none" stroke="rgba(28,37,65,.2)"></rect></svg>';
    }
    if (code === "pl") {
      return '<svg class="flag" viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" rx="3" fill="#FFFFFF"></rect><path d="M0 10h30v7a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3z" fill="#D94843"></path><rect x=".5" y="1.5" width="29" height="17" rx="2.5" fill="none" stroke="rgba(28,37,65,.2)" transform="translate(0 1)"></rect></svg>';
    }
    return '<svg class="flag" viewBox="0 0 30 20" aria-hidden="true"><clipPath id="flag-en-clip"><rect width="30" height="20" rx="3"></rect></clipPath><g clip-path="url(#flag-en-clip)"><rect width="30" height="20" fill="#21386F"></rect><path d="M0 0l30 20M30 0L0 20" stroke="#FFFFFF" stroke-width="4.4"></path><path d="M0 0l30 20M30 0L0 20" stroke="#D94843" stroke-width="1.8"></path><path d="M15 0v20M0 10h30" stroke="#FFFFFF" stroke-width="6.2"></path><path d="M15 0v20M0 10h30" stroke="#D94843" stroke-width="3.4"></path></g><rect x=".5" y=".5" width="29" height="19" rx="2.5" fill="none" stroke="rgba(28,57,111,.35)"></rect></svg>';
  }

  // Copy of the footer emblem (light version) for the reservation pop-up
  var emblemCount = 0;
  function emblem(size, className) {
    var src = $(".footer-emblem svg");
    if (!src) return "";
    var svg = src.cloneNode(true);
    var suffix = "-m" + (++emblemCount);
    svg.setAttribute("width", size);
    svg.setAttribute("height", (size * 360) / 400);
    svg.setAttribute("class", className);
    svg.removeAttribute("role");
    svg.removeAttribute("aria-label");
    svg.setAttribute("aria-hidden", "true");
    var html = svg.outerHTML;
    $$("[id]", svg).forEach(function (el) {
      html = html.split('id="' + el.id + '"').join('id="' + el.id + suffix + '"')
        .split("#" + el.id + '"').join("#" + el.id + suffix + '"')
        .split("#" + el.id + ")").join("#" + el.id + suffix + ")");
    });
    return html;
  }

  /* ------------------------------------------------------------------ */
  /* State                                                              */
  /* ------------------------------------------------------------------ */

  function readLang() {
    try {
      var l = localStorage.getItem(LANG_KEY);
      if (LANGS.some(function (x) { return x.code === l; })) return l;
    } catch (e) {}
    return "fr";
  }

  function readMotion() {
    try {
      var v = localStorage.getItem(MOTION_KEY);
      if (v !== null) return v === "1";
    } catch (e) {}
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  var state = {
    lang: readLang(),
    reduceMotion: readMotion(),
    overlay: null, // "search" | "menu" | "settings" | "reserve" | null
    mobileMenu: false,
    lightbox: null, // index or null
    menuTab: 0,
    faq: "gratuit",
  };

  function t() { return I18N.ui[state.lang] || I18N.ui.fr; }

  function prefersReduced() {
    return state.reduceMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function scrollToId(id) {
    var el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: prefersReduced() ? "auto" : "smooth", block: "start" });
  }

  function scrollTop() {
    closeMobileMenu();
    window.scrollTo({ top: 0, behavior: prefersReduced() ? "auto" : "smooth" });
  }

  /* ------------------------------------------------------------------ */
  /* Page translation                                                   */
  /* ------------------------------------------------------------------ */

  var frText = {};
  var frAttr = {};

  function textNodes(el) {
    return Array.prototype.filter.call(el.childNodes, function (n) {
      return n.nodeType === 3 && n.data.trim() !== "";
    });
  }

  function captureFrench() {
    $$("[data-i18n]").forEach(function (el) {
      frText[el.getAttribute("data-i18n")] = textNodes(el).map(function (n) { return n.data; });
    });
    $$("[data-i18n-attr]").forEach(function (el) {
      el.getAttribute("data-i18n-attr").split(";").forEach(function (pair) {
        var p = pair.split(":");
        frAttr[p[1]] = el.getAttribute(p[0]);
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Settings saved from the admin panel (admin.html)                   */
  /* ------------------------------------------------------------------ */
  /*
   * The admin panel stores only what was changed, in this shape:
   *   page:     { "t20": { fr: [..], en: [..], pl: [..] }, "a61": { fr: "..", en: "..", pl: ".." } }
   *   ui:       { "fr.reserve.title": "...", "en.menu.note": "..." }
   *   products: { croquer: [{ fr, en, pl, age }], siroter: [...], partager: [...] }
   *   images:   { "images/crepes.jpg": "https://..." }
   */

  var CONFIG_FILE = "site-config.json";
  var SITE_CONFIG = {};
  var CONFIG_CACHE_KEY = "lpg-site-config";
  var DEFAULTS = null;
  var IMAGES = {};

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function rememberDefaults() {
    DEFAULTS = { page: clone(I18N.page), ui: clone(I18N.ui), frText: clone(frText), frAttr: clone(frAttr) };
    $$("img[src]").forEach(function (img) { img.setAttribute("data-default-src", img.getAttribute("src")); });
  }

  function imageUrl(path) {
    var url = IMAGES[path];
    return url && /^(https:\/\/|images\/)/.test(url) ? url : path;
  }

  function setPath(obj, path, value) {
    var parts = path.split(".");
    for (var i = 0; i < parts.length - 1; i++) {
      if (obj == null || typeof obj !== "object" || !(parts[i] in obj)) return;
      obj = obj[parts[i]];
    }
    var last = parts[parts.length - 1];
    if (obj && typeof obj === "object" && typeof obj[last] === "string" && typeof value === "string") obj[last] = value;
  }

  function applyConfig(cfg) {
    cfg = cfg || {};
    SITE_CONFIG = cfg;
    I18N.page = clone(DEFAULTS.page);
    I18N.ui = clone(DEFAULTS.ui);
    frText = clone(DEFAULTS.frText);
    frAttr = clone(DEFAULTS.frAttr);
    IMAGES = cfg.images && typeof cfg.images === "object" ? cfg.images : {};

    var page = cfg.page || {};
    Object.keys(page).forEach(function (key) {
      var v = page[key] || {};
      var isAttr = key in frAttr;
      if (!isAttr && !(key in frText)) return;
      if (v.fr != null) { if (isAttr) frAttr[key] = String(v.fr); else frText[key] = [].concat(v.fr).map(String); }
      I18N.page[key] = I18N.page[key] || {};
      ["en", "pl"].forEach(function (l) {
        if (v[l] != null) I18N.page[key][l] = isAttr ? String(v[l]) : [].concat(v[l]).map(String);
      });
    });

    var ui = cfg.ui || {};
    Object.keys(ui).forEach(function (path) { setPath(I18N.ui, path, ui[path]); });

    var products = cfg.products || {};
    LANGS.forEach(function (l) {
      var cats = I18N.ui[l.code] && I18N.ui[l.code].menu.categories;
      (cats || []).forEach(function (cat) {
        if (!Array.isArray(products[cat.id])) return;
        cat.items = products[cat.id].filter(function (p) { return p && (p.fr || p[l.code]); }).map(function (p) {
          return { name: String(p[l.code] || p.fr), age: !!p.age };
        });
      });
    });

    $$("img[data-default-src]").forEach(function (img) {
      var src = imageUrl(img.getAttribute("data-default-src"));
      if (img.getAttribute("src") !== src) {
        // If a new photo is not online yet (or is broken), show the original one
        img.onerror = function () { img.onerror = null; img.setAttribute("src", img.getAttribute("data-default-src")); };
        img.setAttribute("src", src);
      }
    });

    translatePage(state.lang);
    updateCartBadges();
    if (state.mobileMenu) renderMobileMenu();
    if (state.overlay && state.overlay !== "reserve") renderOverlay();
    if (state.lightbox !== null) renderLightbox();
  }

  function loadConfig() {
    // The time stamp makes sure we get the latest file, not an old cached copy
    fetch(CONFIG_FILE + "?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (cfg) {
        if (!cfg || typeof cfg !== "object") return;
        var text = JSON.stringify(cfg);
        var before = null;
        try { before = localStorage.getItem(CONFIG_CACHE_KEY); localStorage.setItem(CONFIG_CACHE_KEY, text); } catch (e) {}
        if (before !== text) applyConfig(cfg);
      })
      .catch(function () {});
  }

  function translatePage(lang) {
    var dict = I18N.page;
    $$("[data-i18n]").forEach(function (el) {
      var key = el.getAttribute("data-i18n");
      var value = lang === "fr" ? frText[key] : (dict[key] && dict[key][lang]) || frText[key];
      if (value == null) return;
      if (!Array.isArray(value)) value = [value];
      var nodes = textNodes(el);
      if (!nodes.length) { el.textContent = value.join(""); return; }
      nodes.forEach(function (n, i) { if (value[i] != null) n.data = value[i]; });
    });
    $$("[data-i18n-attr]").forEach(function (el) {
      el.getAttribute("data-i18n-attr").split(";").forEach(function (pair) {
        var p = pair.split(":");
        var v = lang === "fr" ? frAttr[p[1]] : (dict[p[1]] && dict[p[1]][lang]) || frAttr[p[1]];
        if (v != null) el.setAttribute(p[0], v);
      });
    });
    $$(".footer-langs [data-lang]").forEach(function (b) {
      var on = b.getAttribute("data-lang") === lang;
      b.className = on ? "is-active" : "";
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var T = t();
    document.documentElement.lang = lang;
    document.title = T.meta.title;
    var meta = $('meta[name="description"]');
    if (meta) meta.setAttribute("content", T.meta.description);
    updateMenuToggle();
  }

  function setLang(lang) {
    state.lang = lang;
    try { localStorage.setItem(LANG_KEY, lang); } catch (e) {}
    translatePage(lang);
    if (state.mobileMenu) renderMobileMenu();
    if (state.overlay) renderOverlay();
    if (state.lightbox !== null) renderLightbox();
  }

  function setReduceMotion(on) {
    state.reduceMotion = on;
    document.documentElement.classList.toggle("reduce-motion", on);
    try { localStorage.setItem(MOTION_KEY, on ? "1" : "0"); } catch (e) {}
    setupReveal();
  }

  /* ------------------------------------------------------------------ */
  /* Scroll: progress bar + header shadow                               */
  /* ------------------------------------------------------------------ */

  var raf = 0;
  function onScroll() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      var y = window.scrollY;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      $(".site-header").classList.toggle("is-scrolled", y > 24);
      $(".progress-bar span").style.transform = "scaleX(" + (max > 0 ? Math.min(1, Math.max(0, y / max)) : 0) + ")";
    });
  }

  /* ------------------------------------------------------------------ */
  /* Reveal-on-scroll animations                                        */
  /* ------------------------------------------------------------------ */

  var observer = null;
  function setupReveal() {
    if (observer) { observer.disconnect(); observer = null; }
    var els = $$("[data-reveal]");
    if (state.reduceMotion || !("IntersectionObserver" in window)) {
      els.forEach(function (el) { el.classList.add("is-visible"); });
      return;
    }
    observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("is-visible"); observer.unobserve(e.target); }
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -6% 0px" });
    els.forEach(function (el) { if (!el.classList.contains("is-visible")) observer.observe(el); });
  }

  /* ------------------------------------------------------------------ */
  /* Body scroll lock + mobile bar visibility                           */
  /* ------------------------------------------------------------------ */

  function syncLayers() {
    var anyOpen = !!state.overlay || state.lightbox !== null || state.mobileMenu;
    document.body.style.overflow = anyOpen ? "hidden" : "";
    var bar = $(".mobile-bar");
    if (bar) bar.hidden = anyOpen;
  }

  /* ------------------------------------------------------------------ */
  /* Mobile menu                                                        */
  /* ------------------------------------------------------------------ */

  function navItems() {
    var T = t();
    return [
      { id: "maison", label: T.nav.maison },
      { id: "experience", label: T.nav.experience },
      { id: "galerie", label: T.nav.galerie },
      { id: "faq", label: T.nav.faq },
      { id: "trouver", label: T.nav.trouver },
    ];
  }

  function updateMenuToggle() {
    var btn = $(".menu-toggle");
    if (!btn) return;
    var T = t();
    btn.setAttribute("aria-label", state.mobileMenu ? T.nav.closeMenu : T.nav.openMenu);
    btn.setAttribute("aria-expanded", state.mobileMenu ? "true" : "false");
    btn.innerHTML = state.mobileMenu ? icon("X", 21) : icon("Menu", 21);
  }

  function renderMobileMenu() {
    var T = t();
    var el = $("#mobile-menu");
    if (!el) {
      el = document.createElement("div");
      el.className = "mobile-menu";
      el.id = "mobile-menu";
      $(".site-header").insertAdjacentElement("afterend", el);
    }
    el.innerHTML =
      '<nav aria-label="' + esc(T.nav.primary) + '">' +
      navItems().map(function (item, i) {
        return '<a href="#' + item.id + '" style="--i: ' + i + '"><span class="mobile-index">0' + (i + 1) + "</span>" +
          esc(item.label) + icon("ArrowUpRight", 20, { hidden: true }) + "</a>";
      }).join("") +
      "</nav>" +
      '<div class="mobile-menu-actions">' +
      '<button type="button" class="btn btn-primary" data-action="reserve">' + esc(T.nav.reserve) + icon("ArrowRight", 17, { hidden: true }) + "</button>" +
      '<button type="button" class="btn btn-outline" data-action="settings">' + icon("Settings", 17, { hidden: true }) + esc(T.nav.settings) + "</button>" +
      "</div>" +
      '<p class="mobile-menu-note">' + icon("Gift", 15, { hidden: true }) + esc(T.hero.cardText) + "</p>";
  }

  function openMobileMenu() {
    state.mobileMenu = true;
    renderMobileMenu();
    updateMenuToggle();
    syncLayers();
  }

  function closeMobileMenu() {
    if (!state.mobileMenu) return;
    state.mobileMenu = false;
    var el = $("#mobile-menu");
    if (el) el.remove();
    updateMenuToggle();
    syncLayers();
  }

  /* ------------------------------------------------------------------ */
  /* Overlays (search / settings / reserve / menu)                      */
  /* ------------------------------------------------------------------ */

  var overlayEl = null;
  var search = { query: "", active: 0 };
  var reserve = null;

  /* ---------- Order (cart) ----------
   * cart: { "croquer:0": 2, "siroter:3": 1 } — category id and item position in the menu, with the quantity.
   * Kept on this device, so the order survives closing the pop-up or reloading the page.
   */
  var CART_KEY = "lpg-cart";
  var CUSTOMER_KEY = "lpg-customer";
  var TIME_SLOTS = ["14:00", "15:00", "16:00", "17:00", "18:00"];
  var cart = {};
  try { cart = JSON.parse(localStorage.getItem(CART_KEY)) || {}; } catch (e) { cart = {}; }

  function cartLines(lang) {
    var ui = I18N.ui[lang || state.lang] || I18N.ui.fr;
    var lines = [];
    ui.menu.categories.forEach(function (cat) {
      (cat.items || []).forEach(function (it, i) {
        var q = cart[cat.id + ":" + i];
        if (q > 0) lines.push({ key: cat.id + ":" + i, cat: cat.id, name: it.name, qty: q });
      });
    });
    return lines;
  }
  function cartCount() { return cartLines().reduce(function (n, l) { return n + l.qty; }, 0); }
  function qtyOf(key) { return cart[key] || 0; }

  function setQty(key, q) {
    q = Math.max(0, Math.min(20, q));
    if (q) cart[key] = q; else delete cart[key];
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) {}
    updateCartBadges();
  }
  function clearCart() { cart = {}; try { localStorage.removeItem(CART_KEY); } catch (e) {} updateCartBadges(); }

  // Small number on the "Commander" buttons of the header and the mobile bar
  function updateCartBadges() {
    var n = cartCount();
    $$(".header-cta, .mobile-bar .btn").forEach(function (b) {
      if (n) b.setAttribute("data-count", n > 99 ? "99+" : String(n)); else b.removeAttribute("data-count");
    });
  }

  function itemsLabel(n, lang) {
    if (lang === "en") return n + " " + (n === 1 ? "item" : "items");
    if (lang === "pl") {
      if (n === 1) return "1 produkt";
      var a = n % 10, b = n % 100;
      return a >= 2 && a <= 4 && (b < 12 || b > 14) ? n + " produkty" : n + " produktów";
    }
    return n + " " + (n > 1 ? "articles" : "article");
  }

  // "−  2  +" control, or a single "+" when the item is not in the order yet
  function qtyControl(key, name, T) {
    var q = qtyOf(key);
    if (!q) return '<button type="button" class="qty-add" data-qty="' + esc(key) + '" data-delta="1" aria-label="' + esc(T.reserve.add + " : " + name) + '">' + icon("Plus", 16) + "</button>";
    return '<span class="qty" role="group" aria-label="' + esc(name) + '">' +
      '<button type="button" data-qty="' + esc(key) + '" data-delta="-1" aria-label="' + esc(T.reserve.removeOne + " : " + name) + '">' + icon("Minus", 14) + "</button>" +
      '<output aria-live="polite">' + q + "</output>" +
      '<button type="button" data-qty="' + esc(key) + '" data-delta="1" aria-label="' + esc(T.reserve.add + " : " + name) + '">' + icon("Plus", 14) + "</button></span>";
  }

  function newOrderNumber() {
    var d = new Date(), p = function (n) { return String(n).padStart(2, "0"); };
    return p(d.getDate()) + p(d.getMonth() + 1) + "-" + String(Math.floor(100 + Math.random() * 900));
  }

  function newReserveState() {
    var who = {};
    try { who = JSON.parse(localStorage.getItem(CUSTOMER_KEY)) || {}; } catch (e) {}
    return { cat: 0, guests: 2, when: 0, time: 0, name: who.name || "", email: who.email || "", order: "", sent: false, error: "", receipt: null };
  }

  function openOverlay(name) {
    closeMobileMenu();
    state.overlay = name;
    if (name === "search") search = { query: "", active: 0 };
    if (name === "reserve") reserve = newReserveState();
    renderOverlay(true);
    syncLayers();
  }

  function closeOverlay() {
    state.overlay = null;
    if (overlayEl) { overlayEl.remove(); overlayEl = null; }
    syncLayers();
    renderTrackPill();
  }

  function renderOverlay(focus) {
    if (overlayEl) overlayEl.remove();
    var html = "";
    if (state.overlay === "search") html = searchHTML();
    else if (state.overlay === "settings") html = settingsHTML();
    else if (state.overlay === "reserve") html = reserveHTML();
    else if (state.overlay === "menu") html = menuHTML();
    var wrap = document.createElement("div");
    wrap.innerHTML = html;
    overlayEl = wrap.firstElementChild;
    // click on the dark backdrop closes the pop-up
    overlayEl.addEventListener("mousedown", function (e) { if (e.target === overlayEl) closeOverlay(); });
    $(".app").appendChild(overlayEl);
    if (state.overlay === "search") bindSearch(focus);
    else if (state.overlay === "settings") bindSettings(focus);
    else if (state.overlay === "reserve") bindReserve(focus);
    else if (state.overlay === "menu") bindMenu(focus);
  }

  /* ---------- Search ---------- */

  function searchIndex() {
    var p = t();
    var gallery = GALLERY_ORDER.map(function (id) {
      return p.gallery.items.filter(function (g) { return g.id === id; })[0];
    }).filter(Boolean);
    var s = p.search;
    var list = [
      { id: "section-maison", kind: "section", typeKey: "typeSection", title: p.nav.maison, subtitle: p.story.title, text: p.story.p1 + " " + p.story.p2, action: "section", target: "maison" },
      { id: "section-experience", kind: "section", typeKey: "typeSection", title: p.nav.experience, subtitle: p.experience.title,
        text: p.experience.intro + " " + p.experience.items.map(function (x) { return x.title + " " + x.text; }).join(" ") + " " + p.experience.ritual.title + " " +
          p.experience.ritual.steps.map(function (x) { return x.title + " " + x.text; }).join(" "),
        action: "section", target: "experience" },
    ];
    p.experience.items.forEach(function (x) {
      list.push({ id: "exp-" + x.id, kind: "experience", typeKey: "typeExperience", title: x.title, subtitle: p.experience.title, text: x.text, action: "section", target: "experience" });
    });
    p.menu.categories.forEach(function (c, i) {
      list.push({ id: "menu-" + c.id, kind: "menu", typeKey: "typeMenu", title: p.menu.title + " · " + c.label, subtitle: c.text,
        text: c.keywords + " " + p.menu.subtitle + " " + p.menu.emptyTitle, action: "menu", target: "menu", index: i });
    });
    list.push({ id: "section-galerie", kind: "section", typeKey: "typeSection", title: p.nav.galerie, subtitle: p.gallery.title,
      text: p.gallery.intro + " " + p.gallery.items.map(function (x) { return x.title + " " + x.subtitle; }).join(" "), action: "section", target: "galerie" });
    gallery.forEach(function (g, i) {
      list.push({ id: "gal-" + g.id, kind: "gallery", typeKey: "typeGallery", title: g.title, subtitle: g.subtitle, text: p.gallery.title, action: "gallery", target: "galerie", index: i });
    });
    list.push({ id: "section-faq", kind: "section", typeKey: "typeSection", title: p.nav.faq, subtitle: p.faq.title,
      text: p.faq.intro + " " + p.faq.items.map(function (x) { return x.q + " " + x.a; }).join(" "), action: "section", target: "faq" });
    p.faq.items.forEach(function (x) {
      list.push({ id: "faq-" + x.id, kind: "faq", typeKey: "typeFaq", title: x.q, subtitle: p.nav.faq, text: x.a, action: "faq", target: x.id });
    });
    list.push({ id: "section-trouver", kind: "section", typeKey: "typeSection", title: p.nav.trouver, subtitle: p.find.title,
      text: p.find.text + " " + p.find.addressLabel + " " + p.find.addressValue + " " + p.find.hoursLabel + " " + p.find.hoursValue, action: "section", target: "trouver" });
    list.push({ id: "action-reserve", kind: "action", typeKey: "typeAction", title: s.actionReserve, subtitle: s.actionReserveSub,
      text: p.reserve.eyebrow + " " + p.reserve.notice + " " + p.reserve.title + " book booking reserve reservation réserver réservation rezerwacja rezerwacje rezerwuj zarezerwuj order commander commande panier zamów zamówienie",
      action: "reserve", target: "reserve" });
    list.push({ id: "action-settings", kind: "action", typeKey: "typeAction", title: s.actionSettings, subtitle: s.actionSettingsSub,
      text: "langue language jezyk francais english polski ustawienia settings reglages", action: "settings", target: "settings" });
    return list;
  }

  function score(entry, words) {
    var title = normalize(entry.title), sub = normalize(entry.subtitle || ""), text = normalize(entry.text || "");
    var all = title + " " + sub + " " + text;
    if (!words.every(function (w) { return all.indexOf(w) !== -1; })) return -1;
    var sc = 0;
    words.forEach(function (w) {
      if (title.indexOf(w) === 0) sc += 7; else if (title.indexOf(w) !== -1) sc += 4;
      if (sub.indexOf(w) !== -1) sc += 2;
      if (text.indexOf(w) !== -1) sc += 1;
    });
    return sc;
  }

  function searchResults() {
    var index = searchIndex();
    var q = search.query.trim();
    if (!q) {
      return index.filter(function (e) {
        return e.kind === "section" || (e.kind === "action" && (e.action === "reserve" || e.action === "settings"));
      });
    }
    var words = normalize(q).split(/\s+/).filter(Boolean);
    return index.map(function (e) { return { entry: e, score: score(e, words) }; })
      .filter(function (x) { return x.score >= 0; })
      .sort(function (a, b) { return b.score - a.score; })
      .slice(0, 8)
      .map(function (x) { return x.entry; });
  }

  function resultIcon(e) {
    if (e.action === "reserve") return icon("Gift", 18);
    if (e.action === "settings") return icon("Settings", 18);
    if (e.kind === "menu") return icon("CupSoda", 18);
    if (e.kind === "experience") return icon("Croissant", 18);
    if (e.kind === "gallery") return icon("Image", 18);
    if (e.kind === "faq") return icon("FileText", 18);
    return icon("Layers", 18);
  }

  function resultsListHTML(list, label) {
    var T = t();
    return '<div id="search-results" role="listbox" aria-label="' + esc(label) + '">' +
      list.map(function (e, i) {
        var on = i === search.active;
        return '<button id="search-opt-' + e.id + '" type="button" role="option" aria-selected="' + on +
          '" class="search-result' + (on ? " is-active" : "") + '" data-index="' + i + '">' +
          '<span class="search-result-icon">' + resultIcon(e) + "</span>" +
          '<span class="search-result-text"><strong>' + esc(e.title) + "</strong><span>" + esc(e.subtitle) + "</span></span>" +
          '<span class="search-result-type">' + esc(T.search[e.typeKey]) + "</span>" +
          icon("ArrowRight", 16, { className: "search-result-arrow" }) + "</button>";
      }).join("") + "</div>";
  }

  function chipsHTML(list) {
    return '<div class="chips">' + list.map(function (s) {
      return '<button type="button" class="chip" data-suggest="' + esc(s) + '">' + esc(s) + "</button>";
    }).join("") + "</div>";
  }

  function searchBodyHTML() {
    var T = t();
    var q = search.query.trim();
    var list = searchResults();
    if (!q) {
      return '<div class="search-suggest"><span>' + esc(T.search.suggestionsTitle) + "</span>" + chipsHTML(T.search.suggestions) + "</div>" +
        '<p class="search-group-label">' + esc(T.search.browseTitle) + "</p>" + resultsListHTML(list, T.search.browseTitle);
    }
    if (list.length) {
      return '<p class="search-group-label" aria-live="polite">' + esc(resultsLabel(list.length, state.lang)) + "</p>" +
        resultsListHTML(list, T.search.title);
    }
    return '<div class="search-empty" role="status"><span class="search-empty-icon">' + icon("Search", 24) + "</span>" +
      '<p class="search-empty-title">' + esc(T.search.noResults.replace("{query}", q)) + "</p>" +
      "<p>" + esc(T.search.noResultsHint) + "</p>" + chipsHTML(T.search.suggestions) + "</div>";
  }

  function searchHTML() {
    var T = t();
    return '<div class="modal-backdrop search-backdrop"><div class="search-dialog" role="dialog" aria-modal="true" aria-labelledby="search-title">' +
      '<div class="search-top">' + icon("Search", 21, { hidden: true }) +
      '<h2 id="search-title" class="sr-only">' + esc(T.search.title) + "</h2>" +
      '<input class="search-input" type="text" role="combobox" aria-expanded="true" aria-controls="search-results" aria-autocomplete="list" placeholder="' +
      esc(T.search.placeholder) + '" value="' + esc(search.query) + '" autocomplete="off" spellcheck="false">' +
      '<button type="button" class="key-btn" aria-label="' + esc(T.search.close) + '" data-close><span class="key-cap key-label">ESC</span>' +
      icon("X", 18, { className: "key-x", hidden: true }) + "</button></div>" +
      '<div class="search-body">' + searchBodyHTML() + "</div>" +
      '<div class="search-foot" aria-hidden="true"><span>' + icon("ArrowUp", 13) + icon("ArrowDown", 13) + esc(T.search.hintNavigate) + "</span>" +
      "<span>" + icon("CornerDownLeft", 13) + esc(T.search.hintEnter) + "</span>" +
      '<span><span class="key-cap">ESC</span>' + esc(T.search.hintClose) + "</span></div></div></div>";
  }

  function refreshSearch() {
    var body = $(".search-body", overlayEl);
    body.innerHTML = searchBodyHTML();
    var list = searchResults();
    var input = $(".search-input", overlayEl);
    if (list[search.active]) input.setAttribute("aria-activedescendant", "search-opt-" + list[search.active].id);
    else input.removeAttribute("aria-activedescendant");
  }

  function setActive(i) {
    search.active = i;
    $$(".search-result", overlayEl).forEach(function (b, j) {
      b.classList.toggle("is-active", j === i);
      b.setAttribute("aria-selected", j === i ? "true" : "false");
    });
    var list = searchResults();
    if (list[i]) $(".search-input", overlayEl).setAttribute("aria-activedescendant", "search-opt-" + list[i].id);
  }

  function bindSearch(focus) {
    var input = $(".search-input", overlayEl);
    if (focus) input.focus();
    refreshSearch();
    $(".search-dialog", overlayEl).addEventListener("mousedown", function (e) { e.stopPropagation(); });
    input.addEventListener("input", function () {
      search.query = input.value;
      search.active = 0;
      refreshSearch();
    });
    input.addEventListener("keydown", function (e) {
      var list = searchResults();
      if (!list.length) return;
      if (e.key === "ArrowDown") { e.preventDefault(); setActive((search.active + 1) % list.length); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setActive((search.active - 1 + list.length) % list.length); }
      else if (e.key === "Enter") { e.preventDefault(); if (list[search.active]) selectResult(list[search.active]); }
    });
    overlayEl.addEventListener("click", function (e) {
      if (e.target.closest("[data-close]")) { closeOverlay(); return; }
      var chip = e.target.closest("[data-suggest]");
      if (chip) {
        search.query = chip.getAttribute("data-suggest");
        search.active = 0;
        input.value = search.query;
        refreshSearch();
        input.focus();
        return;
      }
      var res = e.target.closest(".search-result");
      if (res) selectResult(searchResults()[+res.getAttribute("data-index")]);
    });
    overlayEl.addEventListener("mouseover", function (e) {
      var res = e.target.closest(".search-result");
      if (res) setActive(+res.getAttribute("data-index"));
    });
  }

  function selectResult(e) {
    if (!e) return;
    if (e.action === "reserve") { openOverlay("reserve"); return; }
    if (e.action === "settings") { openOverlay("settings"); return; }
    if (e.action === "menu") { state.menuTab = e.index || 0; openOverlay("menu"); return; }
    closeOverlay();
    if (e.action === "faq") {
      setFaq(e.target);
      setTimeout(function () { scrollToId("faq"); }, 90);
    } else if (e.action === "gallery") {
      setTimeout(function () { scrollToId("galerie"); openLightbox(e.index); }, 90);
    } else {
      setTimeout(function () { scrollToId(e.target); }, 90);
    }
  }

  /* ---------- Settings ---------- */

  function settingsHTML() {
    var T = t();
    return '<div class="modal-backdrop drawer-backdrop"><aside tabindex="-1" class="settings-panel" role="dialog" aria-modal="true" aria-labelledby="settings-title">' +
      '<div class="settings-head"><div>' + eyebrow(T.nav.settings) +
      '<h2 id="settings-title">' + esc(T.settings.title) + "</h2>" +
      '<p class="settings-subtitle">' + esc(T.settings.subtitle) + "</p></div>" +
      '<button type="button" class="icon-btn" aria-label="' + esc(T.settings.close) + '" data-close>' + icon("X", 20) + "</button></div>" +
      '<div class="settings-body">' +
      '<section class="settings-group" aria-labelledby="settings-lang-title"><div class="settings-group-head"><span class="settings-group-icon">' + icon("Languages", 18) + "</span>" +
      '<div><h3 id="settings-lang-title">' + esc(T.settings.languageTitle) + "</h3><p>" + esc(T.settings.languageText) + "</p></div></div>" +
      '<div class="lang-list">' + LANGS.map(function (l) {
        var on = l.code === state.lang;
        return '<button type="button" class="lang-option' + (on ? " is-selected" : "") + '" aria-pressed="' + on + '" data-lang="' + l.code + '">' +
          flag(l.code) + '<span class="lang-name">' + l.name + '</span><span class="lang-code">' + l.short + "</span>" +
          '<span class="lang-radio' + (on ? " is-selected" : "") + '" aria-hidden="true">' + (on ? icon("Check", 14, { strokeWidth: 3 }) : "") + "</span></button>";
      }).join("") + "</div>" +
      '<p class="settings-saved">' + icon("Check", 13, { hidden: true }) + esc(T.settings.saved) + "</p></section>" +
      '<section class="settings-group" aria-labelledby="settings-comfort-title"><div class="settings-group-head"><span class="settings-group-icon">' + icon("Sparkles", 18) + "</span>" +
      '<div><h3 id="settings-comfort-title">' + esc(T.settings.comfortTitle) + "</h3><p>" + esc(T.settings.reduceMotionText) + "</p></div></div>" +
      '<button type="button" role="switch" aria-checked="' + state.reduceMotion + '" class="switch-row" data-motion><span class="switch-label">' + esc(T.settings.reduceMotion) +
      '</span><span class="switch' + (state.reduceMotion ? " is-on" : "") + '" aria-hidden="true"><span class="switch-thumb"></span></span></button></section>' +
      '<div class="settings-preview"><span class="settings-preview-icon">' + icon("Info", 18) + "</span><div><h3>" + esc(T.settings.previewTitle) + "</h3><p>" +
      esc(T.settings.previewText) + "</p></div></div></div></aside></div>";
  }

  function bindSettings(focus) {
    var panel = $(".settings-panel", overlayEl);
    if (focus) panel.focus();
    panel.addEventListener("mousedown", function (e) { e.stopPropagation(); });
    overlayEl.addEventListener("click", function (e) {
      if (e.target.closest("[data-close]")) { closeOverlay(); return; }
      var lang = e.target.closest("[data-lang]");
      if (lang) { setLang(lang.getAttribute("data-lang")); $(".settings-panel", overlayEl).focus(); return; }
      if (e.target.closest("[data-motion]")) {
        setReduceMotion(!state.reduceMotion);
        var sw = $("[data-motion]", overlayEl);
        sw.setAttribute("aria-checked", state.reduceMotion ? "true" : "false");
        $(".switch", sw).classList.toggle("is-on", state.reduceMotion);
      }
    });
  }

  /* ---------- Reservation form ---------- */

  function reserveCartHTML(T) {
    var cats = T.menu.categories;
    var ci = reserve.cat < cats.length ? reserve.cat : 0;
    var cat = cats[ci];
    var lines = cartLines();
    var count = lines.reduce(function (n, l) { return n + l.qty; }, 0);
    return '<div class="field order-field"><div class="order-head"><span class="field-label">' + esc(T.reserve.cartLabel) + "</span>" +
      (count ? '<span class="order-count">' + esc(itemsLabel(count, state.lang)) + ' · <button type="button" class="order-clear" data-clear>' + esc(T.reserve.clear) + "</button></span>" : "") + "</div>" +
      (count
        ? '<ul class="order-summary">' + lines.map(function (l) { return "<li><strong>" + l.qty + " ×</strong> " + esc(l.name) + "</li>"; }).join("") + "</ul>"
        : '<p class="order-empty">' + esc(T.reserve.cartEmpty) + "</p>") +
      '<div class="chips order-tabs" role="tablist">' + cats.map(function (c, i) {
        var n = cartLines().filter(function (l) { return l.cat === c.id; }).reduce(function (a, l) { return a + l.qty; }, 0);
        return '<button type="button" role="tab" aria-selected="' + (i === ci) + '" class="chip' + (i === ci ? " is-active" : "") + '" data-cat="' + i + '">' +
          esc(c.label) + (n ? ' <span class="chip-count">' + n + "</span>" : "") + "</button>";
      }).join("") + "</div>" +
      ((cat.items || []).length
        ? '<ul class="order-items">' + cat.items.map(function (it, i) {
            var key = cat.id + ":" + i;
            return '<li class="order-item' + (qtyOf(key) ? " is-picked" : "") + '"><span class="order-item-name">' + esc(it.name) +
              (it.age ? ' <span class="menu-item-age" title="' + esc(T.menu.ageNote) + '">+18</span>' : "") + "</span>" + qtyControl(key, it.name, T) + "</li>";
          }).join("") + "</ul>"
        : '<p class="order-empty">' + esc(T.menu.emptyTitle) + "</p>") +
      "</div>";
  }

  function reserveFormHTML() {
    var T = t();
    var r = reserve;
    var opt = " <em>" + esc(T.reserve.optionalLabel) + "</em>";
    var slots = [T.reserve.asap].concat(TIME_SLOTS);
    return eyebrow(T.reserve.eyebrow, "reserve-eyebrow") +
      '<h2 id="reserve-title" class="reserve-title">' + esc(T.reserve.title) + "</h2>" +
      '<div class="reserve-notice" role="note"><span>' + icon("Info", 17) + "</span><p>" + esc(T.reserve.notice) + "</p></div>" +
      '<form class="reserve-form" novalidate>' +
      '<div class="order-cart">' + reserveCartHTML(T) + "</div>" +
      '<div class="field-row"><div class="field"><span class="field-label" id="guests-label">' + esc(T.reserve.peopleLabel) + "</span>" +
      '<div class="stepper" role="group" aria-labelledby="guests-label">' +
      '<button type="button" data-step="-1" aria-label="' + esc(T.reserve.decrease) + '"' + (r.guests <= 1 ? " disabled" : "") + ">" + icon("Minus", 16) + "</button>" +
      '<output aria-live="polite">' + esc(guestsLabel(r.guests, state.lang)) + "</output>" +
      '<button type="button" data-step="1" aria-label="' + esc(T.reserve.increase) + '"' + (r.guests >= 8 ? " disabled" : "") + ">" + icon("Plus", 16) + "</button>" +
      "</div></div>" +
      '<div class="field"><span class="field-label">' + esc(T.reserve.whenLabel) + '</span><div class="chips">' +
      T.reserve.when.map(function (w, i) {
        return '<button type="button" class="chip' + (r.when === i ? " is-active" : "") + '" aria-pressed="' + (r.when === i) + '" data-when="' + i + '">' + esc(w) + "</button>";
      }).join("") + "</div></div></div>" +
      '<div class="field"><span class="field-label">' + esc(T.reserve.timeLabel) + '</span><div class="chips time-chips">' +
      slots.map(function (w, i) {
        return '<button type="button" class="chip' + (r.time === i ? " is-active" : "") + '" aria-pressed="' + (r.time === i) + '" data-time="' + i + '">' + esc(w) + "</button>";
      }).join("") + "</div></div>" +
      '<label class="field"><span class="field-label">' + esc(T.reserve.orderLabel) + opt + "</span>" +
      '<textarea name="order" placeholder="' + esc(T.reserve.orderPlaceholder) + '" rows="2">' + esc(r.order) + "</textarea></label>" +
      '<div class="field-row"><label class="field"><span class="field-label">' + esc(T.reserve.nameLabel) + "</span>" +
      '<input type="text" name="name" value="' + esc(r.name) + '" placeholder="' + esc(T.reserve.namePlaceholder) + '" autocomplete="given-name" required></label>' +
      '<label class="field"><span class="field-label">' + esc(T.reserve.emailLabel) + opt + "</span>" +
      '<input type="email" name="email" value="' + esc(r.email) + '" placeholder="' + esc(T.reserve.emailPlaceholder) + '" autocomplete="email"></label></div>' +
      '<input type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0">' +
      (r.error ? '<p class="reserve-error" role="alert">' + esc(r.error) + "</p>" : "") +
      '<button type="submit" class="btn btn-primary reserve-submit"><span>' + esc(submitLabel(T)) + "</span>" + icon("ArrowRight", 18, { hidden: true }) + "</button>" +
      '<p class="reserve-footnote">' + icon("CreditCard", 14, { hidden: true }) + esc(T.reserve.footnote) + "</p></form>";
  }

  function reserveSentHTML() {
    var T = t();
    var rc = reserve.receipt || { lines: [] };
    return '<div class="reserve-soon" role="status" aria-live="polite"><span class="reserve-soon-icon">' + icon("Check", 30) + "</span>" +
      eyebrow(T.reserve.eyebrow, "reserve-eyebrow") +
      '<h2 id="reserve-title" class="reserve-title">' + esc(T.reserve.soonTitle) + "</h2>" +
      '<p class="reserve-soon-text">' + esc(T.reserve.soonText) + "</p>" +
      (rc.topic ? '<div class="track-box" data-track="' + esc(rc.topic) + '">' + trackStepsHTML(rc.topic) + "</div>" : "") +
      '<div class="receipt"><div class="receipt-head"><span>' + esc(T.reserve.summary) + "</span><strong>" + esc(T.reserve.orderNumber) + " " + esc(rc.number) + "</strong></div>" +
      (rc.lines.length ? '<ul class="receipt-lines">' + rc.lines.map(function (l) { return "<li><span>" + esc(l.name) + "</span><strong>× " + l.qty + "</strong></li>"; }).join("") + "</ul>" : "") +
      (rc.note ? '<p class="receipt-note">“' + esc(rc.note) + "”</p>" : "") +
      '<p class="receipt-meta">' + esc([rc.name, rc.guests, rc.when].filter(Boolean).join(" · ")) + "</p></div>" +
      '<div class="reserve-soon-actions"><button type="button" class="btn btn-primary" data-back>' + icon("Plus", 17, { hidden: true }) + esc(T.reserve.back) + "</button>" +
      '<button type="button" class="btn btn-ghost" data-close>' + esc(T.reserve.close) + "</button></div></div>";
  }

  function reserveMainHTML() {
    var T = t();
    return '<button type="button" class="icon-btn reserve-close" aria-label="' + esc(T.reserve.close) + '" data-close>' + icon("X", 20) + "</button>" +
      (reserve.sent ? reserveSentHTML() : reserveFormHTML());
  }

  function reserveHTML() {
    var T = t();
    var perkIcons = ["Gift", "CreditCard", "CalendarClock"];
    return '<div class="modal-backdrop reserve-backdrop"><div class="reserve-dialog" role="dialog" aria-modal="true" aria-labelledby="reserve-title">' +
      '<aside class="reserve-aside">' + emblem(186, "reserve-emblem") +
      '<div class="reserve-aside-copy">' + eyebrow(T.reserve.panelCaption) + "<h3>" + esc(T.reserve.leftTitle) + "</h3><p>" + esc(T.reserve.leftText) + "</p></div>" +
      '<ul class="reserve-perks">' + T.reserve.perks.map(function (p, i) {
        return "<li><span>" + icon(perkIcons[i], 16) + "</span>" + esc(p) + "</li>";
      }).join("") + "</ul>" + emblem(270, "reserve-watermark") + "</aside>" +
      '<div class="reserve-main">' + reserveMainHTML() + "</div></div></div>";
  }

  function rerenderReserveMain(focusSelector) {
    var main = $(".reserve-main", overlayEl);
    main.innerHTML = reserveMainHTML();
    var f = focusSelector && $(focusSelector, main);
    if (f) f.focus();
  }

  // The order, as lines of text (French, for the house)
  function orderLines(d) {
    var clip = function (v, n) { return String(v == null ? "" : v).trim().slice(0, n || 200); };
    return [
      ["Commande n°", d.number],
      ["👉 En préparation / Prête", d.trackUrl || "—"],
      ["Articles", d.items || "—"],
      ["Précisions", clip(d.order, 1000) || "—"],
      ["Personnes", clip(d.guests) || "—"],
      ["Quand", clip(d.when) || "—"],
      ["Prénom", clip(d.name) || "—"],
      ["E-mail", clip(d.email) || "—"],
      ["Langue", clip(d.lang, 8)],
      ["Envoyé depuis", location.href],
    ];
  }

  function buildMessage(d) {
    return ["Nouvelle commande — Le Premier Goûter", ""].concat(orderLines(d).map(function (l) {
      return l[0] + " : " + (String(l[1]).indexOf("\n") !== -1 ? "\n" + l[1] : l[1]);
    })).join("\n");
  }

  // E-mails the reservation with Web3Forms (js/mail.js) to the addresses set in the admin panel.
  // Resolves to true if at least one e-mail went out, null if no address has a key.
  var SEND_TEXT = {
    fr: { sending: "Envoi en cours…", failed: "L’envoi a échoué. Vérifiez votre connexion et réessayez." },
    en: { sending: "Sending…", failed: "Sending failed. Please check your connection and try again." },
    pl: { sending: "Wysyłanie…", failed: "Wysyłanie nie powiodło się. Sprawdź połączenie i spróbuj ponownie." },
  };

  function sendByEmail(d) {
    var recipients = (SITE_CONFIG.orders && SITE_CONFIG.orders.recipients) || [];
    if (!window.LPG_MAIL || !recipients.length) return Promise.resolve(null);
    var clip = function (v, n) { return String(v == null ? "" : v).trim().slice(0, n || 200); };
    var name = clip(d.name);
    return window.LPG_MAIL.send(recipients, {
      subject: "Commande n° " + d.number + (name ? " — " + name : "") + " · Le Premier Goûter",
      name: name || "Client",
      replyTo: clip(d.email),
      honey: ($('input[name="website"]', overlayEl) || {}).value || "",
      lines: orderLines(d),
    }).then(function (results) {
      var tried = results.filter(function (r) { return !r.noKey; });
      return tried.length ? tried.some(function (r) { return r.ok; }) : null;
    });
  }

  // Posts the reservation to the Google Form through a hidden iframe
  function sendToGoogleForm(d) {
    var message = buildMessage(d);
    var name = "gf_" + Date.now();
    var iframe = document.createElement("iframe");
    iframe.name = name;
    iframe.style.display = "none";
    document.body.appendChild(iframe);
    var form = document.createElement("form");
    form.method = "POST";
    form.action = FORM_URL;
    form.target = name;
    function add(k, v) {
      var i = document.createElement("input");
      i.type = "hidden"; i.name = k; i.value = v;
      form.appendChild(i);
    }
    add(FORM_ENTRY_ALL, FORM_OTHER);
    add(FORM_ENTRY_ALL + ".other_option_response", message);
    // Drinks entry: skipped when the order is only things to bite
    if (d.hasDrinks) {
      add(FORM_ENTRY_DRINKS, FORM_OTHER);
      add(FORM_ENTRY_DRINKS + ".other_option_response", message);
    }
    document.body.appendChild(form);
    form.submit();
    setTimeout(function () {
      try { form.remove(); } catch (e) {}
      try { iframe.remove(); } catch (e) {}
    }, 2000);
  }

  function submitLabel(T) {
    var n = cartCount();
    return T.reserve.submit + (n ? " · " + itemsLabel(n, state.lang) : "");
  }

  function refreshCart() {
    var T = t();
    var box = $(".order-cart", overlayEl);
    if (box) box.innerHTML = reserveCartHTML(T);
    var label = $(".reserve-submit span", overlayEl);
    if (label) label.textContent = submitLabel(T);
  }

  function bindReserve(focus) {
    if (focus) $(".reserve-close", overlayEl).focus();
    $(".reserve-dialog", overlayEl).addEventListener("mousedown", function (e) { e.stopPropagation(); });
    overlayEl.addEventListener("input", function (e) {
      var n = e.target.name;
      if (n === "order" || n === "name" || n === "email") reserve[n] = e.target.value;
    });
    overlayEl.addEventListener("submit", function (e) {
      e.preventDefault();
      var T = t();
      var lines = cartLines("fr");
      reserve.error = "";
      if (!lines.length && !reserve.order.trim()) reserve.error = T.reserve.errorEmpty;
      else if (!reserve.name.trim()) reserve.error = T.reserve.errorName;
      if (reserve.error) {
        rerenderReserveMain();
        var f = !lines.length && !reserve.order.trim() ? $(".order-tabs .chip.is-active", overlayEl) : $('input[name="name"]', overlayEl);
        if (f) f.focus();
        return;
      }
      var slots = [T.reserve.asap].concat(TIME_SLOTS);
      var frSlots = [I18N.ui.fr.reserve.asap].concat(TIME_SLOTS);
      unlockAudio();
      var topic = newTopic();
      var number = newOrderNumber();
      var order = {
        number: number,
        topic: topic,
        trackUrl: kitchenUrl(topic, number, reserve.name.trim()),
        items: lines.map(function (l) { return l.qty + " × " + l.name; }).join("\n"),
        hasDrinks: !lines.length || lines.some(function (l) { return l.cat !== "croquer"; }),
        order: reserve.order,
        guests: guestsLabel(reserve.guests, "fr"),
        when: I18N.ui.fr.reserve.when[reserve.when] + " · " + frSlots[reserve.time],
        name: reserve.name.trim(),
        email: reserve.email.trim(),
        lang: state.lang,
      };
      var btn = $(".reserve-submit", overlayEl);
      var label = btn.innerHTML;
      var texts = SEND_TEXT[state.lang] || SEND_TEXT.fr;
      var oldError = $(".reserve-error", overlayEl);
      if (oldError) oldError.remove();
      btn.disabled = true;
      btn.innerHTML = "<span>" + esc(texts.sending) + "</span>";
      sendToGoogleForm(order);
      sendByEmail(order).then(function (ok) {
        if (ok === false) {
          btn.disabled = false;
          btn.innerHTML = label;
          btn.insertAdjacentHTML("beforebegin", '<p class="reserve-error" role="alert">' + esc(texts.failed) + "</p>");
          return;
        }
        try { localStorage.setItem(CUSTOMER_KEY, JSON.stringify({ name: order.name, email: order.email })); } catch (er) {}
        reserve.receipt = {
          number: order.number,
          lines: cartLines(),
          note: reserve.order.trim(),
          name: order.name,
          guests: guestsLabel(reserve.guests, state.lang),
          when: T.reserve.when[reserve.when] + " · " + slots[reserve.time],
        };
        reserve.receipt.topic = topic;
        trackOrder({ topic: topic, number: order.number, at: Date.now(), status: "received", receipt: reserve.receipt });
        clearCart();
        reserve.sent = true;
        rerenderReserveMain();
        showKeepOpen();
      });
    });
    overlayEl.addEventListener("click", function (e) {
      var b;
      if (e.target.closest("[data-close]")) { closeOverlay(); return; }
      if (e.target.closest("[data-back]")) { var keep = { name: reserve.name, email: reserve.email }; reserve = newReserveState(); reserve.name = keep.name; reserve.email = keep.email; rerenderReserveMain(); return; }
      if ((b = e.target.closest("[data-qty]"))) {
        var key = b.getAttribute("data-qty"), delta = +b.getAttribute("data-delta");
        setQty(key, qtyOf(key) + delta);
        if (reserve.error && cartCount()) { reserve.error = ""; var er = $(".reserve-error", overlayEl); if (er) er.remove(); }
        refreshCart();
        var again = $('[data-qty="' + key + '"][data-delta="' + delta + '"]', overlayEl) || $('[data-qty="' + key + '"]', overlayEl);
        if (again) again.focus();
        return;
      }
      if (e.target.closest("[data-clear]")) { clearCart(); refreshCart(); $(".order-tabs .chip.is-active", overlayEl).focus(); return; }
      if ((b = e.target.closest("[data-cat]"))) {
        reserve.cat = +b.getAttribute("data-cat");
        refreshCart();
        $('.order-tabs [data-cat="' + reserve.cat + '"]', overlayEl).focus();
        return;
      }
      if ((b = e.target.closest("[data-when]"))) {
        reserve.when = +b.getAttribute("data-when");
        rerenderReserveMain('[data-when="' + reserve.when + '"]');
        return;
      }
      if ((b = e.target.closest("[data-time]"))) {
        reserve.time = +b.getAttribute("data-time");
        rerenderReserveMain('[data-time="' + reserve.time + '"]');
        return;
      }
      if ((b = e.target.closest("[data-step]"))) {
        var step = +b.getAttribute("data-step");
        reserve.guests = Math.min(8, Math.max(1, reserve.guests + step));
        var sel = '[data-step="' + step + '"]';
        rerenderReserveMain(sel);
        var again2 = $(sel, overlayEl);
        if (again2 && again2.disabled) $('[data-step="' + -step + '"]', overlayEl).focus();
      }
    });
  }

  /* ---------- Order tracking: "Reçue" → "En préparation" → "Prête" ----------
   * Each order gets its own secret channel on ntfy.sh (free, no account). The order e-mail links to
   * pret.html, where the house taps "En préparation" or "Prête": that posts the word "preparing" or
   * "ready" to the channel, and the customer's page (listening while it is open) updates, rings,
   * vibrates and shows a notification. Orders are kept on the device for 24 hours.
   */
  var NTFY = "https://ntfy.sh/";
  var ORDERS_KEY = "lpg-orders";
  var STEPS = ["received", "preparing", "ready"];
  var tracked = [];
  try { tracked = JSON.parse(localStorage.getItem(ORDERS_KEY)) || []; } catch (e) { tracked = []; }
  var streams = {};
  var pillEl = null;

  function saveTracked() { try { localStorage.setItem(ORDERS_KEY, JSON.stringify(tracked)); } catch (e) {} }
  function findOrder(topic) { return tracked.filter(function (o) { return o.topic === topic; })[0]; }
  function tr(key, n) { var v = t().track[key]; return n != null ? v.replace("{n}", n) : v; }

  function newTopic() {
    var a = new Uint8Array(12);
    crypto.getRandomValues(a);
    return "lpg-" + Array.prototype.map.call(a, function (b) { return (b % 36).toString(36); }).join("");
  }

  function kitchenUrl(topic, number, name) {
    return new URL("pret.html?o=" + topic + "&n=" + encodeURIComponent(number) + (name ? "&p=" + encodeURIComponent(name) : ""), location.href).href;
  }

  function trackStepsHTML(topic) {
    var o = findOrder(topic);
    var cur = STEPS.indexOf(o ? o.status : "ready");
    var notif = "Notification" in window;
    return '<p class="track-title">' + esc(tr("statusTitle")) + "</p>" +
      '<ol class="track-steps">' + STEPS.map(function (st, i) {
        var cls = i < cur ? "is-done" : i === cur ? "is-current" : "";
        return '<li class="' + cls + '"><span class="track-dot">' + (i < cur || st === "ready" && i === cur ? icon("Check", 12) : "") + "</span>" + esc(tr(st)) + "</li>";
      }).join("") + "</ol>" +
      (cur < 2 ? '<p class="track-wait">' + icon("Smartphone", 15, { hidden: true }) + "<span>" + esc(tr("waiting")) + "</span></p>" +
        (notif && Notification.permission === "default" ? '<button type="button" class="chip track-notif" data-notif>' + icon("Bell", 14, { hidden: true }) + " " + esc(tr("notifBtn")) + "</button>" : "") : "");
  }

  function parseNtfy(text) {
    try { var d = JSON.parse(text); if (d.event === "message") return String(d.message || "").trim(); } catch (e) {}
    return "";
  }

  function applyStatus(topic, status) {
    var o = findOrder(topic);
    if (!o || STEPS.indexOf(status) <= STEPS.indexOf(o.status)) return;
    o.status = status;
    saveTracked();
    if (status === "ready") {
      stopListening(topic);
      chime(true);
      buzz([250, 120, 250, 120, 400]);
      showNotification(tr("readyTitle"), tr("readyText", o.number));
      showReady(o);
    } else {
      chime(false);
      buzz([150]);
      showNotification(tr("preparingNotif"), tr("pill", o.number));
    }
    renderTrackUI();
  }

  function pollOrder(o) {
    if (!o || o.status === "ready") return;
    fetch(NTFY + o.topic + "/json?poll=1&since=all", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.text() : ""; })
      .then(function (text) {
        text.split("\n").forEach(function (line) {
          var m = parseNtfy(line);
          if (STEPS.indexOf(m) !== -1) applyStatus(o.topic, m);
        });
      })
      .catch(function () {});
  }

  function listen(o) {
    if (!window.EventSource || streams[o.topic] || o.status === "ready") return;
    var es = new EventSource(NTFY + o.topic + "/sse");
    es.onmessage = function (e) { var m = parseNtfy(e.data); if (STEPS.indexOf(m) !== -1) applyStatus(o.topic, m); };
    streams[o.topic] = es;
  }
  function stopListening(topic) { if (streams[topic]) { streams[topic].close(); delete streams[topic]; } }

  function trackOrder(o) {
    tracked = tracked.filter(function (x) { return x.topic !== o.topic; }).concat([o]);
    saveTracked();
    listen(o);
    requestWake();
  }

  function forgetOrder(topic) {
    stopListening(topic);
    tracked = tracked.filter(function (x) { return x.topic !== topic; });
    saveTracked();
    renderTrackUI();
  }

  function startTracking() {
    var dayAgo = Date.now() - 24 * 3600 * 1000;
    tracked = tracked.filter(function (o) { return o && o.topic && o.at > dayAgo; });
    saveTracked();
    tracked.forEach(function (o) { listen(o); pollOrder(o); });
    tracked.forEach(function (o) { if (o.status === "ready") showReady(o); });
    renderTrackUI();
    requestWake();
  }

  // The live parts on screen: the steps in the confirmation, and the small pill when it is closed
  function renderTrackUI() {
    $$(".track-box[data-track]", overlayEl || document).forEach(function (box) { box.innerHTML = trackStepsHTML(box.getAttribute("data-track")); });
    renderTrackPill();
    if (!tracked.some(function (o) { return o.status !== "ready"; })) releaseWake();
  }

  function renderTrackPill() {
    var o = tracked.slice().reverse()[0];
    var showing = state.overlay === "reserve" && reserve && reserve.sent && reserve.receipt && o && reserve.receipt.topic === o.topic;
    if (!o || showing) { if (pillEl) { pillEl.remove(); pillEl = null; } return; }
    if (!pillEl) {
      pillEl = document.createElement("button");
      pillEl.type = "button";
      pillEl.className = "track-pill";
      pillEl.addEventListener("click", function () {
        var last = tracked.slice().reverse()[0];
        if (!last) return;
        openOverlay("reserve");
        reserve.sent = true;
        reserve.receipt = last.receipt;
        rerenderReserveMain();
        renderTrackPill();
      });
      $(".app").appendChild(pillEl);
    }
    pillEl.className = "track-pill is-" + o.status;
    pillEl.innerHTML = '<span class="track-pill-dot">' + (o.status === "ready" ? icon("Check", 13) : o.status === "preparing" ? icon("ChefHat", 13) : icon("Hourglass", 13)) + "</span>" +
      "<span><strong>" + esc(tr("pill", o.number)) + "</strong>" + esc(tr(o.status)) + "</span>";
  }

  /* Little centred pop-up above everything (keep the app open / order ready) */
  function popup(html, onClose) {
    var wrap = document.createElement("div");
    wrap.className = "lpg-popup-backdrop";
    wrap.innerHTML = '<div class="lpg-popup" role="dialog" aria-modal="true">' + html + "</div>";
    function close() { wrap.remove(); document.removeEventListener("keydown", onKey, true); if (onClose) onClose(); }
    function onKey(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
    document.addEventListener("keydown", onKey, true);
    wrap.addEventListener("click", function (e) {
      if (e.target === wrap || e.target.closest("[data-popup-close]")) close();
      if (e.target.closest("[data-notif]")) askNotifications(wrap);
    });
    $(".app").appendChild(wrap);
    var first = $("button", wrap);
    if (first) first.focus();
    return close;
  }

  function showKeepOpen() {
    var notif = "Notification" in window && Notification.permission === "default";
    popup('<span class="lpg-popup-icon">' + icon("Smartphone", 26) + "</span>" +
      "<h3>" + esc(tr("keepTitle")) + "</h3><p>" + esc(tr("keepText")) + "</p>" +
      '<div class="lpg-popup-actions">' +
      (notif ? '<button type="button" class="btn btn-primary" data-notif>' + icon("Bell", 17, { hidden: true }) + esc(tr("notifBtn")) + "</button>" : "") +
      '<button type="button" class="btn ' + (notif ? "btn-ghost" : "btn-primary") + '" data-popup-close>' + esc(tr("ok")) + "</button></div>" +
      '<p class="lpg-popup-note" hidden></p>');
  }

  var readyShown = {};
  function showReady(o) {
    if (readyShown[o.topic]) return;
    readyShown[o.topic] = true;
    popup('<span class="lpg-popup-icon is-ready">🎉</span>' +
      "<h3>" + esc(tr("readyTitle")) + "</h3><p>" + esc(tr("readyText", o.number)) + "</p>" +
      '<div class="lpg-popup-actions"><button type="button" class="btn btn-primary" data-popup-close>' + esc(tr("readyBtn")) + "</button></div>",
      function () { forgetOrder(o.topic); if (state.overlay === "reserve" && reserve && reserve.sent) rerenderReserveMain(); });
  }

  function askNotifications(scope) {
    if (!("Notification" in window)) return;
    Notification.requestPermission().then(function (p) {
      var note = $(".lpg-popup-note", scope);
      if (note) { note.hidden = false; note.textContent = p === "granted" ? "✓ " + tr("notifOn") : tr("notifBlocked"); }
      $$("[data-notif]", scope).forEach(function (b) { b.remove(); });
      var ok = $("[data-popup-close]", scope);
      if (ok) { ok.className = "btn btn-primary"; ok.focus(); }
      renderTrackUI();
    });
  }
  document.addEventListener("click", function (e) {
    if (e.target.closest(".track-box [data-notif]")) askNotifications(document);
  });

  function showNotification(title, body) {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    var opts = { body: body, icon: "icons/icon-192.png", badge: "icons/icon-192.png", tag: "lpg-order", renotify: true, vibrate: [200, 100, 200] };
    var viaWorker = function () {
      return navigator.serviceWorker && navigator.serviceWorker.getRegistration().then(function (reg) { if (reg) return reg.showNotification(title, opts); throw new Error("no worker"); });
    };
    (viaWorker() || Promise.reject()).catch(function () { try { new Notification(title, opts); } catch (e) {} });
  }

  // Sound (made by the browser, no file) and vibration
  var audioCtx = null;
  function unlockAudio() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch (e) {}
  }
  function chime(big) {
    if (!audioCtx) unlockAudio();
    if (!audioCtx) return;
    var notes = big ? [784, 988, 1175, 1568] : [880, 1175];
    notes.forEach(function (f, i) {
      var o = audioCtx.createOscillator(), g = audioCtx.createGain(), t0 = audioCtx.currentTime + i * 0.16;
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
      o.connect(g).connect(audioCtx.destination);
      o.start(t0);
      o.stop(t0 + 0.55);
    });
  }
  function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }

  // Keeps the screen on while an order is being prepared (phones that allow it)
  var wakeLock = null;
  function requestWake() {
    if (wakeLock || document.hidden || !navigator.wakeLock || !tracked.some(function (o) { return o.status !== "ready"; })) return;
    navigator.wakeLock.request("screen").then(function (l) {
      wakeLock = l;
      l.addEventListener("release", function () { wakeLock = null; });
    }).catch(function () {});
  }
  function releaseWake() { if (wakeLock) { wakeLock.release().catch(function () {}); wakeLock = null; } }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) return;
    tracked.forEach(function (o) { listen(o); pollOrder(o); });
    requestWake();
  });

  /* ---------- Installable app ---------- */

  var INSTALL_KEY = "lpg-install-later";
  var installEvent = null;
  var installEl = null;
  function isStandalone() { return (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true; }
  function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); }

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    installEvent = e;
    scheduleInstall();
  });
  window.addEventListener("appinstalled", function () { hideInstall(); try { localStorage.setItem(INSTALL_KEY, String(Date.now() + 3650 * 864e5)); } catch (e) {} });

  var installTimer = null;
  function scheduleInstall() {
    if (installTimer || installEl || isStandalone()) return;
    var later = 0;
    try { later = +localStorage.getItem(INSTALL_KEY) || 0; } catch (e) {}
    if (Date.now() < later) return;
    if (!installEvent && !isIOS()) return;
    installTimer = setTimeout(function tryShow() {
      if (state.overlay || state.lightbox !== null || state.mobileMenu || $(".lpg-popup-backdrop")) { installTimer = setTimeout(tryShow, 3000); return; }
      showInstall();
    }, 4000);
  }

  function showInstall() {
    var T = t().install;
    var ios = !installEvent && isIOS();
    installEl = document.createElement("div");
    installEl.className = "install-card";
    installEl.setAttribute("role", "dialog");
    installEl.setAttribute("aria-label", T.title);
    installEl.innerHTML = '<img src="icons/icon-192.png" alt="" width="52" height="52">' +
      '<div class="install-copy"><strong>' + esc(T.title) + "</strong><p>" + esc(T.text) + "</p>" +
      (ios ? '<p class="install-ios">' + esc(T.ios).replace("{share}", '<span class="install-share">' + icon("Share", 14) + "</span>") + "</p>" : "") +
      '<div class="install-actions">' +
      (ios ? '<button type="button" class="btn btn-primary btn-sm" data-install-later>' + esc(T.iosOk) + "</button>"
        : '<button type="button" class="btn btn-primary btn-sm" data-install>' + icon("Smartphone", 15, { hidden: true }) + esc(T.btn) + "</button>" +
          '<button type="button" class="btn btn-ghost btn-sm" data-install-later>' + esc(T.later) + "</button>") +
      "</div></div>" +
      '<button type="button" class="install-close" aria-label="' + esc(T.later) + '" data-install-later>' + icon("X", 16) + "</button>";
    installEl.addEventListener("click", function (e) {
      if (e.target.closest("[data-install]") && installEvent) {
        installEvent.prompt();
        installEvent.userChoice.then(function () { installEvent = null; hideInstall(); });
        return;
      }
      if (e.target.closest("[data-install-later]")) {
        try { localStorage.setItem(INSTALL_KEY, String(Date.now() + 7 * 864e5)); } catch (er) {}
        hideInstall();
      }
    });
    $(".app").appendChild(installEl);
  }
  function hideInstall() { if (installEl) { installEl.remove(); installEl = null; } }

  /* ---------- Menu ("La carte") ---------- */

  function menuBodyHTML() {
    var T = t();
    var cats = T.menu.categories;
    var i = state.menuTab >= 0 && state.menuTab < cats.length ? state.menuTab : 0;
    var cat = cats[i];
    var items = cat.items || [];
    var html = '<div class="menu-category"><span class="menu-category-icon">' + icon(MENU_ICONS[i] || "Croissant", 22, { hidden: true }) + "</span>" +
      "<div><h3>" + esc(cat.label) + "</h3><p>" + esc(cat.text) + "</p></div></div>";
    if (items.length) {
      html += '<ul class="menu-list">' + items.map(function (it, n) {
        var key = cat.id + ":" + n;
        return '<li class="menu-item' + (qtyOf(key) ? " is-picked" : "") + '"><span class="menu-item-name">' + esc(it.name) +
          (it.age ? '<span class="menu-item-age" title="' + esc(T.menu.ageNote) + '">+18</span>' : "") +
          '</span><span class="menu-item-side"><span class="menu-item-tag">' + esc(T.menu.freeTag) + "</span>" + qtyControl(key, it.name, T) + "</span></li>";
      }).join("") + "</ul>";
    } else {
      html += '<ul class="menu-placeholder" aria-hidden="true">' + [0, 1, 2, 3].map(function () {
        return '<li><span class="menu-placeholder-dot"></span><span class="menu-placeholder-line"></span><span class="menu-placeholder-tag"></span></li>';
      }).join("") + "</ul>" +
        '<div class="menu-empty" role="status"><span class="menu-empty-icon">' + icon("Hourglass", 20, { hidden: true }) + "</span>" +
        "<div><strong>" + esc(T.menu.emptyTitle) + "</strong><p>" + esc(T.menu.emptyText) + "</p></div></div>";
    }
    if (items.some(function (it) { return it.age; })) {
      html += '<p class="menu-age-note"><span class="menu-item-age">+18</span>' + esc(T.menu.ageNote) + "</p>";
    }
    return html;
  }

  function menuTabsHTML() {
    var T = t();
    return T.menu.categories.map(function (c, i) {
      var on = i === state.menuTab;
      return '<button type="button" role="tab" id="menu-tab-' + c.id + '" aria-selected="' + on + '" aria-controls="menu-panel" tabindex="' + (on ? 0 : -1) +
        '" class="menu-tab' + (on ? " is-active" : "") + '" data-tab="' + i + '">' + icon(MENU_ICONS[i] || "Croissant", 17, { hidden: true }) +
        "<span>" + esc(c.label) + "</span></button>";
    }).join("");
  }

  function menuHTML() {
    var T = t();
    var cat = T.menu.categories[state.menuTab] || T.menu.categories[0];
    return '<div class="modal-backdrop menu-backdrop"><div tabindex="-1" class="menu-dialog" role="dialog" aria-modal="true" aria-labelledby="menu-title">' +
      '<div class="menu-head"><div>' + eyebrow(T.menu.eyebrow) + '<h2 id="menu-title">' + esc(T.menu.title) + "</h2>" +
      '<p class="menu-subtitle">' + esc(T.menu.subtitle) + "</p></div>" +
      '<button type="button" class="icon-btn" aria-label="' + esc(T.menu.close) + '" data-close>' + icon("X", 20) + "</button></div>" +
      '<div class="menu-tabs" role="tablist" aria-label="' + esc(T.menu.tabsLabel) + '">' + menuTabsHTML() + "</div>" +
      '<div class="menu-body" id="menu-panel" role="tabpanel" aria-labelledby="menu-tab-' + cat.id + '">' + menuBodyHTML() + "</div>" +
      '<div class="menu-foot">' + menuFootHTML() + "</div></div></div>";
  }

  function menuFootHTML() {
    var T = t(), n = cartCount();
    return icon("Gift", 15, { hidden: true }) + "<span>" + esc(T.menu.note) + "</span>" +
      (n ? '<button type="button" class="btn btn-primary btn-sm menu-order" data-order>' + esc(T.menu.orderCta) + " · " + esc(itemsLabel(n, state.lang)) + icon("ArrowRight", 16, { hidden: true }) + "</button>" : "");
  }

  function setMenuTab(i, focus) {
    state.menuTab = i;
    var cat = t().menu.categories[i];
    $(".menu-tabs", overlayEl).innerHTML = menuTabsHTML();
    var body = $(".menu-body", overlayEl);
    body.innerHTML = menuBodyHTML();
    body.setAttribute("aria-labelledby", "menu-tab-" + cat.id);
    if (focus) $('[data-tab="' + i + '"]', overlayEl).focus();
  }

  function bindMenu(focus) {
    var dialog = $(".menu-dialog", overlayEl);
    if (focus) dialog.focus();
    dialog.addEventListener("mousedown", function (e) { e.stopPropagation(); });
    overlayEl.addEventListener("click", function (e) {
      if (e.target.closest("[data-close]")) { closeOverlay(); return; }
      if (e.target.closest("[data-order]")) { openOverlay("reserve"); return; }
      var q = e.target.closest("[data-qty]");
      if (q) {
        var key = q.getAttribute("data-qty"), delta = +q.getAttribute("data-delta");
        setQty(key, qtyOf(key) + delta);
        $(".menu-body", overlayEl).innerHTML = menuBodyHTML();
        $(".menu-foot", overlayEl).innerHTML = menuFootHTML();
        var again = $('[data-qty="' + key + '"][data-delta="' + delta + '"]', overlayEl) || $('[data-qty="' + key + '"]', overlayEl);
        if (again) again.focus();
        return;
      }
      var tab = e.target.closest("[data-tab]");
      if (tab) setMenuTab(+tab.getAttribute("data-tab"), true);
    });
    overlayEl.addEventListener("keydown", function (e) {
      var tab = e.target.closest("[data-tab]");
      if (!tab || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
      e.preventDefault();
      var n = t().menu.categories.length;
      var i = +tab.getAttribute("data-tab");
      setMenuTab((i + (e.key === "ArrowRight" ? 1 : -1) + n) % n, true);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Lightbox                                                           */
  /* ------------------------------------------------------------------ */

  var lightboxEl = null;

  function galleryItems() {
    var items = t().gallery.items;
    return GALLERY_ORDER.map(function (id) {
      return items.filter(function (g) { return g.id === id; })[0];
    }).filter(Boolean);
  }

  function renderLightbox(focus) {
    var T = t();
    var items = galleryItems();
    var n = items.length;
    var i = ((state.lightbox % n) + n) % n;
    var item = items[i];
    if (lightboxEl) lightboxEl.remove();
    var wrap = document.createElement("div");
    wrap.innerHTML = '<div class="lightbox" role="dialog" aria-modal="true" aria-label="' + esc(item.title) + '">' +
      '<div class="lightbox-top"><span class="lightbox-counter">' + pad2(i + 1) + " / " + pad2(n) + "</span>" +
      '<button type="button" class="lightbox-btn" aria-label="' + esc(T.gallery.close) + '" data-close>' + icon("X", 22) + "</button></div>" +
      '<button type="button" class="lightbox-nav lightbox-prev" aria-label="' + esc(T.gallery.prev) + '" data-prev>' + icon("ChevronLeft", 28) + "</button>" +
      '<figure class="lightbox-figure"><img src="' + esc(imageUrl(GALLERY_IMAGES[item.id])) + '" alt="' + esc(item.alt) + '">' +
      '<figcaption><span class="lightbox-caption-index">' + pad2(i + 1) + "</span>" +
      '<div class="lightbox-caption"><strong>' + esc(item.title) + "</strong><span>" + esc(item.subtitle) + "</span></div></figcaption></figure>" +
      '<button type="button" class="lightbox-nav lightbox-next" aria-label="' + esc(T.gallery.next) + '" data-next>' + icon("ChevronRight", 28) + "</button></div>";
    lightboxEl = wrap.firstElementChild;
    lightboxEl.addEventListener("mousedown", function (e) { if (e.target === lightboxEl) closeLightbox(); });
    lightboxEl.addEventListener("click", function (e) {
      if (e.target.closest("[data-close]")) closeLightbox();
      else if (e.target.closest("[data-prev]")) stepLightbox(-1);
      else if (e.target.closest("[data-next]")) stepLightbox(1);
    });
    // Phones: swipe left / right to change photo, swipe down to close
    var touch = null;
    lightboxEl.addEventListener("touchstart", function (e) {
      if (e.touches.length === 1) touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, { passive: true });
    lightboxEl.addEventListener("touchend", function (e) {
      if (!touch || !e.changedTouches.length) return;
      var dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y;
      touch = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) stepLightbox(dx < 0 ? 1 : -1);
      else if (dy > 90 && Math.abs(dy) > Math.abs(dx) * 1.3) closeLightbox();
    }, { passive: true });
    $(".app").appendChild(lightboxEl);
    if (focus) $("[data-close]", lightboxEl).focus();
  }

  function openLightbox(i) {
    state.lightbox = i;
    renderLightbox(true);
    syncLayers();
  }

  function stepLightbox(d) {
    var n = GALLERY_ORDER.length;
    state.lightbox = (state.lightbox + d + n) % n;
    var focused = document.activeElement;
    var key = focused && lightboxEl && lightboxEl.contains(focused)
      ? (focused.hasAttribute("data-prev") ? "[data-prev]" : focused.hasAttribute("data-next") ? "[data-next]" : "[data-close]")
      : "[data-close]";
    renderLightbox(false);
    $(key, lightboxEl).focus();
  }

  function closeLightbox() {
    state.lightbox = null;
    if (lightboxEl) { lightboxEl.remove(); lightboxEl = null; }
    syncLayers();
  }

  /* ------------------------------------------------------------------ */
  /* FAQ accordion                                                      */
  /* ------------------------------------------------------------------ */

  function setFaq(id) {
    state.faq = id;
    $$(".faq-item").forEach(function (item) {
      var open = item.getAttribute("data-faq") === id;
      item.classList.toggle("is-open", open);
      $("button", item).setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  /* ------------------------------------------------------------------ */
  /* Global events                                                      */
  /* ------------------------------------------------------------------ */

  document.addEventListener("click", function (e) {
    // Elements inside pop-ups handle their own clicks
    if ((overlayEl && overlayEl.contains(e.target)) || (lightboxEl && lightboxEl.contains(e.target))) return;

    var el = e.target.closest("[data-action]");
    if (el) {
      var a = el.getAttribute("data-action");
      e.preventDefault();
      if (a === "top") scrollTop();
      else if (a === "toggle-menu") { if (state.mobileMenu) closeMobileMenu(); else openMobileMenu(); }
      else openOverlay(a); // reserve / search / settings
      return;
    }

    var lang = e.target.closest(".footer-langs [data-lang]");
    if (lang) { setLang(lang.getAttribute("data-lang")); return; }

    var card = e.target.closest("[data-menu-index]");
    if (card) { state.menuTab = +card.getAttribute("data-menu-index"); openOverlay("menu"); return; }

    var photo = e.target.closest("[data-gallery-index]");
    if (photo) { openLightbox(+photo.getAttribute("data-gallery-index")); return; }

    var faqBtn = e.target.closest(".faq-item h3 button");
    if (faqBtn) {
      var id = faqBtn.closest(".faq-item").getAttribute("data-faq");
      setFaq(state.faq === id ? null : id);
      return;
    }

    // In-page links (navigation menus, "Découvrir la maison", footer)
    var link = e.target.closest('a[href^="#"]');
    if (link && !link.classList.contains("skip-link")) {
      var target = link.getAttribute("href").slice(1);
      if (!document.getElementById(target)) return;
      e.preventDefault();
      var wasOpen = state.mobileMenu;
      closeMobileMenu();
      setTimeout(function () { scrollToId(target); }, wasOpen ? 40 : 0);
    }
  });

  // Keyboard access for the experience cards (they act as buttons)
  document.addEventListener("keydown", function (e) {
    var card = e.target.closest && e.target.closest("[data-menu-index]");
    if (card && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      state.menuTab = +card.getAttribute("data-menu-index");
      openOverlay("menu");
    }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      if (state.lightbox !== null) { closeLightbox(); return; }
      if (state.overlay) { closeOverlay(); return; }
      if (state.mobileMenu) closeMobileMenu();
      return;
    }
    if (state.lightbox !== null) {
      if (e.key === "ArrowRight") stepLightbox(1);
      if (e.key === "ArrowLeft") stepLightbox(-1);
      return;
    }
    var tg = e.target;
    var typing = tg instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT"].indexOf(tg.tagName) !== -1 || tg.isContentEditable);
    var cmdK = e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey);
    if (cmdK || (e.key === "/" && !typing)) {
      e.preventDefault();
      openOverlay("search");
    }
  });

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);

  /* ------------------------------------------------------------------ */
  /* Start                                                              */
  /* ------------------------------------------------------------------ */

  var ICONS = window.LPG_ICONS;
  captureFrench();
  rememberDefaults();
  document.documentElement.classList.toggle("reduce-motion", state.reduceMotion);
  var cachedConfig = null;
  try { cachedConfig = JSON.parse(localStorage.getItem(CONFIG_CACHE_KEY) || "null"); } catch (e) {}
  if (cachedConfig) applyConfig(cachedConfig);
  else translatePage(state.lang);
  setupReveal();
  onScroll();
  loadConfig();
  updateCartBadges();
  startTracking();
  if (isIOS()) scheduleInstall();
  if ("serviceWorker" in navigator && /^https?:/.test(location.protocol)) {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  }
})();
