/*
 * Le Premier Goûter — admin panel (admin.html).
 *
 * Reads the default content from index.html and js/translations.js and lets you change it.
 * No key is needed to save: "Enregistrer" opens the GitHub website with an update file already
 * filled in (updates/…); you click "Commit changes". The workflow .github/workflows/publish.yml
 * then copies it into site-config.json (and images/uploads/) and republishes the site.
 * The public site (js/main.js) downloads site-config.json every time a visitor opens it.
 */
(function () {
  "use strict";

  // Repository that holds the site. Found from the address on GitHub Pages (user.github.io/repo).
  var REPO = (function () {
    var m = /^([\w-]+)\.github\.io$/i.exec(location.hostname);
    var first = location.pathname.split("/").filter(Boolean)[0];
    if (m && first && !/\.html$/.test(first)) return { owner: m[1], name: first };
    return { owner: "PlumedeParis", name: "LePremierGouter2026" };
  })();
  // Branch of the site (the repository's default branch, read from GitHub when possible)
  var BRANCH = "claude/relaxed-heisenberg-gqdcbz";
  // Longest GitHub address we use to pass the changes; above that (or with new photos) we use a file
  var MAX_URL = 7000;
  var CONFIG_PATH = "site-config.json";
  var KDF_ITERATIONS = 600000;
  // Order e-mails (js/mail.js) go through Web3Forms (free): each address has its own key, created on web3forms.com
  var ORIGINAL_RECIPIENTS = [
    { email: "llorenz.oliver.fouchet@gmail.com", key: "4de633fe-65e2-4a3f-bd13-d02d50620c67" },
    { email: "ayfouchet@gmail.com", key: "" },
  ];
  function isKey(k) { return window.LPG_MAIL.isKey(k); }
  function normRecipients(list) {
    return (list || []).map(function (r) {
      return typeof r === "string" ? { email: r, key: "" } : { email: String(r.email || "").trim(), key: String(r.key || "").trim() };
    });
  }
  var I18N = window.LPG_I18N;
  var LANGS = ["fr", "en", "pl"];
  var LANG_LABEL = { fr: "FR", en: "EN", pl: "PL" };
  var SESSION_KEY = "lpg-admin-code";
  var SITE_CACHE_KEY = "lpg-site-config";

  var IMAGES = [
    { path: "images/hero-croissant.jpg", label: "Grande photo de l’accueil", where: "Accueil (croissant)" },
    { path: "images/story-macarons.jpg", label: "Photo « La maison »", where: "Section La maison (macarons)" },
    { path: "images/crepes.jpg", label: "Crêpes", where: "Carte « À croquer » et galerie" },
    { path: "images/mocktails.jpg", label: "Boissons", where: "Carte « À siroter » et galerie" },
    { path: "images/coffee-toast.jpg", label: "Cafés qui trinquent", where: "Carte « À partager »" },
    { path: "images/latte.jpg", label: "Café latte", where: "Galerie" },
    { path: "images/panna-cotta.jpg", label: "Panna cotta", where: "Galerie" },
  ];

  var UI_AREAS = {
    meta: "Référencement (titre de l’onglet, description Google)",
    announce: "Bandeau du haut",
    nav: "En-tête et menu",
    hero: "Accueil",
    marquee: "Bandeau défilant",
    story: "La maison",
    experience: "L’expérience",
    menu: "Fenêtre « La carte »",
    gallery: "En images (galerie)",
    quote: "Citation",
    faq: "Questions",
    find: "Nous trouver",
    footer: "Pied de page",
    search: "Fenêtre « Recherche »",
    settings: "Fenêtre « Réglages »",
    reserve: "Fenêtre « Réservation »",
  };
  var AREA_ORDER = Object.keys(UI_AREAS).map(function (k) { return UI_AREAS[k]; });

  var state = {
    code: null,
    admin: null, // { salt, iter, check } saved in site-config.json
    previews: {},
    pendingImages: {}, // photos chosen but not saved yet: { "images/uploads/x.jpg": dataURL }
    config: {},
    recipients: [],
    snapshot: "",
    tab: "products",
    filter: "",
  };
  var D = null; // defaults

  /* ------------------------------------------------------------------ */
  /* Helpers                                                            */
  /* ------------------------------------------------------------------ */

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function norm(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }
  function isEmail(s) { return /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(String(s)); }
  function getPath(o, path) {
    return path.split(".").reduce(function (x, k) { return x == null ? undefined : x[k]; }, o);
  }
  function isEmpty(o) { return !o || Object.keys(o).length === 0; }

  function sha256(text) {
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
    });
  }
  /*
   * The admin code is never stored. From the code we derive (PBKDF2, slow on purpose) a "check" value,
   * saved in site-config.json, to know if a typed code is right. Saving still needs a GitHub login,
   * so only the owners of the repository can really change the site.
   */
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, "0"); }).join(""); }
  function unhex(h) { var a = new Uint8Array(h.length / 2); for (var i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return a; }

  function deriveCheck(code, saltHex, iter) {
    return crypto.subtle.importKey("raw", new TextEncoder().encode(code), "PBKDF2", false, ["deriveBits"])
      .then(function (base) {
        return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unhex(saltHex), iterations: iter }, base, 512);
      })
      .then(function (bits) { return hex(new Uint8Array(bits).slice(32)); });
  }

  function newAdmin(code) {
    var salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    return deriveCheck(code, salt, KDF_ITERATIONS).then(function (check) {
      return { salt: salt, iter: KDF_ITERATIONS, check: check };
    });
  }

  function setStatus(text, kind) {
    var el = $("#status");
    el.textContent = text || "";
    el.className = "adm-status" + (kind ? " is-" + kind : "");
  }

  function errorText(code) {
    return {
      wrong_code: "Code incorrect.",
      locked: "Trop d’essais. Réessayez dans 15 minutes.",
      no_admin_code: "Le code admin n’est pas encore configuré dans Google Apps Script (propriété ADMIN_CODE).",
      config_too_big: "Trop de contenu à enregistrer.",
      bad_image: "Ce fichier n’est pas une image valide.",
      image_too_big: "Image trop lourde.",
      code_too_short: "Le code doit faire au moins 4 caractères.",
    }[code] || "Erreur du serveur (" + code + ").";
  }

  /* ------------------------------------------------------------------ */
  /* Default content                                                    */
  /* ------------------------------------------------------------------ */

  function sectionOf(el) {
    if (el.closest(".announce")) return UI_AREAS.announce;
    if (el.closest(".site-header")) return UI_AREAS.nav;
    if (el.closest(".mobile-bar")) return "Barre du bas (mobile)";
    if (el.closest(".site-footer")) return UI_AREAS.footer;
    if (el.closest(".marquee")) return UI_AREAS.marquee;
    if (el.closest(".quote-band")) return UI_AREAS.quote;
    var s = el.closest("section[id]");
    var ids = { top: "hero", maison: "story", experience: "experience", galerie: "gallery", faq: "faq", trouver: "find" };
    if (s && ids[s.id]) return UI_AREAS[ids[s.id]];
    return "Autres";
  }

  function pieces(el) {
    return Array.prototype.filter.call(el.childNodes, function (n) { return n.nodeType === 3 && n.data.trim() !== ""; })
      .map(function (n) { return n.data; });
  }

  function edgesOf(s) { return { l: /^\s/.test(s), r: /\s$/.test(s) }; }

  function buildDefaults(html) {
    var doc = new DOMParser().parseFromString(html, "text/html");
    var entries = [];
    var groups = {};
    var order = 0;

    function addToGroup(def, member, section) {
      var id = "g" + norm(def.fr) + "\u0001" + norm(def.en) + "\u0001" + norm(def.pl);
      if (!groups[id]) {
        groups[id] = { id: "e" + entries.length, kind: "group", def: { fr: norm(def.fr), en: norm(def.en), pl: norm(def.pl) }, members: [], section: section, order: order++ };
        entries.push(groups[id]);
      }
      groups[id].members.push(member);
      if (groups[id].section == null && section) groups[id].section = section;
    }

    $$(".app [data-i18n]", doc).forEach(function (el) {
      var key = el.getAttribute("data-i18n");
      var dict = I18N.page[key];
      var fr = pieces(el);
      if (!fr.length) return;
      var def = { fr: fr };
      ["en", "pl"].forEach(function (l) { def[l] = dict && dict[l] != null ? [].concat(dict[l]) : fr.slice(); });
      var section = sectionOf(el);
      var tag = el.tagName.toLowerCase();
      if (fr.length === 1) {
        var edges = {};
        LANGS.forEach(function (l) { edges[l] = edgesOf(def[l][0] || ""); });
        addToGroup({ fr: fr[0], en: def.en[0], pl: def.pl[0] }, { type: "text", key: key, edges: edges, tag: tag }, section);
      } else {
        var pe = {};
        LANGS.forEach(function (l) { pe[l] = def[l].map(edgesOf); });
        entries.push({ id: "e" + entries.length, kind: "pieces", key: key, def: def, edges: pe, section: section, order: order++, tag: tag });
      }
    });

    $$(".app [data-i18n-attr]", doc).forEach(function (el) {
      el.getAttribute("data-i18n-attr").split(";").forEach(function (pair) {
        var p = pair.split(":");
        var dict = I18N.page[p[1]] || {};
        var fr = el.getAttribute(p[0]) || "";
        addToGroup({ fr: fr, en: dict.en != null ? dict.en : fr, pl: dict.pl != null ? dict.pl : fr },
          { type: "attr", key: p[1], attr: p[0] }, sectionOf(el));
      });
    });

    // Texts of the pop-ups (and page texts that also appear there)
    (function walk(obj, path) {
      if (typeof obj === "string") {
        if (/(^|\.)(id|keywords)$/.test(path) || /^menu\.categories\.\d+\.items\./.test(path)) return;
        var en = getPath(I18N.ui.en, path), pl = getPath(I18N.ui.pl, path);
        addToGroup({ fr: obj, en: typeof en === "string" ? en : obj, pl: typeof pl === "string" ? pl : obj },
          { type: "ui", path: path }, null);
        return;
      }
      if (obj && typeof obj === "object") Object.keys(obj).forEach(function (k) { walk(obj[k], path ? path + "." + k : k); });
    })(I18N.ui.fr, "");

    entries.forEach(function (e) {
      if (e.section) return;
      var ui = e.members.filter(function (m) { return m.type === "ui"; })[0];
      e.section = UI_AREAS[ui.path.split(".")[0]] || "Autres";
      e.order = 100000 + AREA_ORDER.indexOf(e.section) * 1000 + e.order;
    });
    entries.forEach(function (e) {
      if (e.order < 100000) e.order = AREA_ORDER.indexOf(e.section) * 1000 + e.order;
    });
    entries.sort(function (a, b) { return a.order - b.order; });

    var products = {};
    I18N.ui.fr.menu.categories.forEach(function (cat, ci) {
      products[cat.id] = cat.items.map(function (it, i) {
        var p = { fr: it.name, age: !!it.age };
        ["en", "pl"].forEach(function (l) {
          var other = I18N.ui[l].menu.categories[ci].items[i];
          p[l] = other ? other.name : it.name;
        });
        return p;
      });
    });

    return { entries: entries, byId: entries.reduce(function (m, e) { m[e.id] = e; return m; }, {}), products: products };
  }

  /* ------------------------------------------------------------------ */
  /* Reading / writing values in the config                             */
  /* ------------------------------------------------------------------ */

  function cfgPage() { return (state.config.page = state.config.page || {}); }
  function cfgUi() { return (state.config.ui = state.config.ui || {}); }

  function groupValue(e, l) {
    var page = state.config.page || {}, ui = state.config.ui || {};
    for (var i = 0; i < e.members.length; i++) {
      var m = e.members[i];
      if (m.type === "ui" && ui[l + "." + m.path] != null) return ui[l + "." + m.path];
      if (m.type !== "ui" && page[m.key] && page[m.key][l] != null) return norm([].concat(page[m.key][l]).join(" "));
    }
    return e.def[l];
  }

  function setGroupValue(e, l, value) {
    var v = norm(value);
    var isDefault = v === e.def[l];
    e.members.forEach(function (m) {
      if (m.type === "ui") {
        if (isDefault) delete cfgUi()[l + "." + m.path];
        else cfgUi()[l + "." + m.path] = v;
        return;
      }
      var page = cfgPage();
      if (isDefault) {
        if (page[m.key]) { delete page[m.key][l]; if (isEmpty(page[m.key])) delete page[m.key]; }
        return;
      }
      page[m.key] = page[m.key] || {};
      if (m.type === "attr") page[m.key][l] = v;
      else page[m.key][l] = [(m.edges[l].l ? " " : "") + v + (m.edges[l].r ? " " : "")];
    });
    cleanup();
  }

  function piecesValue(e, l) {
    var o = (state.config.page || {})[e.key];
    var arr = o && o[l] ? o[l] : e.def[l];
    return e.def[l].map(function (_, i) { return norm(arr[i] != null ? arr[i] : e.def[l][i]); });
  }

  function setPieceValue(e, l, i, value) {
    var cur = piecesValue(e, l);
    cur[i] = norm(value);
    var page = cfgPage();
    var same = cur.every(function (x, j) { return x === norm(e.def[l][j]); });
    if (same) {
      if (page[e.key]) { delete page[e.key][l]; if (isEmpty(page[e.key])) delete page[e.key]; }
    } else {
      page[e.key] = page[e.key] || {};
      page[e.key][l] = cur.map(function (x, j) { return (e.edges[l][j].l ? " " : "") + x + (e.edges[l][j].r ? " " : ""); });
    }
    cleanup();
  }

  function products(catId) {
    var p = state.config.products && state.config.products[catId];
    return p ? p : D.products[catId];
  }

  function setProducts(catId, list) {
    state.config.products = state.config.products || {};
    if (JSON.stringify(list) === JSON.stringify(D.products[catId])) delete state.config.products[catId];
    else state.config.products[catId] = list;
    cleanup();
  }

  function cleanup() {
    ["page", "ui", "products", "images"].forEach(function (k) { if (isEmpty(state.config[k])) delete state.config[k]; });
    refreshSaveButton();
  }

  function currentSnapshot() { return JSON.stringify({ c: state.config, r: state.recipients, a: state.admin }); }
  function isDirty() { return currentSnapshot() !== state.snapshot; }

  function refreshSaveButton() {
    var dirty = isDirty();
    $("#save-btn").disabled = !dirty;
    if (dirty) setStatus("Modifications non enregistrées");
  }

  /* ------------------------------------------------------------------ */
  /* Tabs                                                               */
  /* ------------------------------------------------------------------ */

  function render() {
    $$("#tabs [data-tab]").forEach(function (b) { b.classList.toggle("is-active", b.getAttribute("data-tab") === state.tab); });
    var main = $("#main");
    if (state.tab === "products") main.innerHTML = productsHTML();
    else if (state.tab === "texts") { main.innerHTML = textsShellHTML(); renderTexts(); }
    else if (state.tab === "images") main.innerHTML = imagesHTML();
    else if (state.tab === "emails") main.innerHTML = emailsHTML();
    else if (state.tab === "security") main.innerHTML = securityHTML();
  }

  /* ---------- Products ---------- */

  function productsHTML() {
    var cats = I18N.ui.fr.menu.categories;
    return "<h2>Produits</h2><p class=\"adm-intro\">Les produits de « La carte » (la fenêtre qui s’ouvre quand on touche une carte de « L’expérience »). " +
      "Ajoutez, supprimez, renommez ou changez l’ordre, puis cliquez sur <strong>Enregistrer</strong>. " +
      "Si vous laissez EN ou PL vide, le nom français est utilisé.</p>" +
      cats.map(function (cat) {
        var list = products(cat.id);
        var label = groupLabel("menu.categories." + I18N.ui.fr.menu.categories.indexOf(cat) + ".label") || cat.label;
        return '<section class="adm-card" data-cat="' + cat.id + '"><div class="adm-card-head"><h3>' + esc(label) + "</h3>" +
          '<button type="button" class="adm-small-btn" data-add-product>+ Ajouter un produit</button></div>' +
          (list.length
            ? '<div class="adm-products"><div class="adm-product adm-product-head"><span>Nom (FR)</span><span>English</span><span>Polski</span><span></span><span></span></div>' +
              list.map(function (p, i) {
                return '<div class="adm-product" data-index="' + i + '">' +
                  '<input type="text" data-field="fr" value="' + esc(p.fr) + '" placeholder="Nom du produit" aria-label="Nom en français">' +
                  '<input type="text" data-field="en" value="' + esc(p.en === p.fr ? "" : p.en) + '" placeholder="' + esc(p.fr) + '" aria-label="Name in English">' +
                  '<input type="text" data-field="pl" value="' + esc(p.pl === p.fr ? "" : p.pl) + '" placeholder="' + esc(p.fr) + '" aria-label="Nazwa po polsku">' +
                  '<label class="adm-age"><input type="checkbox" data-field="age"' + (p.age ? " checked" : "") + "> +18</label>" +
                  '<span class="adm-row-actions"><button type="button" class="adm-icon-btn" data-move="-1" title="Monter"' + (i === 0 ? " disabled" : "") + ">↑</button>" +
                  '<button type="button" class="adm-icon-btn" data-move="1" title="Descendre"' + (i === list.length - 1 ? " disabled" : "") + ">↓</button>" +
                  '<button type="button" class="adm-icon-btn is-danger" data-remove title="Supprimer">✕</button></span></div>';
              }).join("") + "</div>"
            : '<p class="adm-empty">Aucun produit : le site affiche « La liste arrive bientôt ». Cliquez sur « Ajouter un produit ».</p>') +
          "</section>";
      }).join("");
  }

  function groupLabel(uiPath) {
    var e = D.entries.filter(function (x) { return x.kind === "group" && x.members.some(function (m) { return m.type === "ui" && m.path === uiPath; }); })[0];
    return e ? groupValue(e, "fr") : null;
  }

  function readProductRow(row) {
    var fr = norm($('[data-field="fr"]', row).value);
    var en = norm($('[data-field="en"]', row).value) || fr;
    var pl = norm($('[data-field="pl"]', row).value) || fr;
    return { fr: fr, age: $('[data-field="age"]', row).checked, en: en, pl: pl };
  }

  function productsFromCard(card) {
    return $$(".adm-product[data-index]", card).map(readProductRow);
  }

  /* ---------- Texts ---------- */

  function textsShellHTML() {
    return "<h2>Textes du site</h2><p class=\"adm-intro\">Tous les textes du site, en français, anglais et polonais. " +
      "Un même texte utilisé à plusieurs endroits n’apparaît qu’une fois : le changer le modifie partout. " +
      "Les champs modifiés sont surlignés.</p>" +
      '<div class="adm-search"><input type="text" id="text-filter" placeholder="🔍 Rechercher un texte (ex. : adresse, Odos, réserver…)" value="' + esc(state.filter) + '"></div>' +
      '<div id="texts"></div>';
  }

  function inputHTML(value, def, attrs) {
    var changed = norm(value) !== norm(def);
    var long = value.length > 70;
    return (long ? "<textarea rows=\"" + Math.min(9, Math.ceil(value.length / 38)) + "\"" : '<input type="text"') + attrs +
      (changed ? ' class="is-changed"' : "") + (long ? ">" + esc(value) + "</textarea>" : ' value="' + esc(value) + '">');
  }

  function entryHTML(e) {
    var meta = [];
    if (e.kind === "group") {
      var places = e.members.filter(function (m) { return m.type !== "ui"; }).length;
      if (e.members.some(function (m) { return m.type === "attr"; })) meta.push("description d’image ou d’un bouton (lue par Google et les lecteurs d’écran)");
      if (places > 1) meta.push("utilisé à " + places + " endroits de la page");
      var changed = LANGS.some(function (l) { return groupValue(e, l) !== e.def[l]; });
      return '<div class="adm-text" data-entry="' + e.id + '">' +
        (meta.length || changed ? '<p class="adm-text-meta">' + esc(meta.join(" · ")) +
          (changed ? '<button type="button" class="adm-reset" data-reset>Rétablir le texte d’origine</button>' : "") + "</p>" : "") +
        '<div class="adm-langs">' + LANGS.map(function (l) {
          return '<label class="adm-lang"><b>' + LANG_LABEL[l] + "</b>" + inputHTML(groupValue(e, l), e.def[l], ' data-lang="' + l + '"') + "</label>";
        }).join("") + "</div></div>";
    }
    var changedP = LANGS.some(function (l) { return piecesValue(e, l).join("|") !== e.def[l].map(norm).join("|"); });
    return '<div class="adm-text" data-entry="' + e.id + '"><p class="adm-text-meta">texte en ' + e.def.fr.length +
      " morceaux (autour d’un mot mis en valeur, d’une icône ou d’un lien)" +
      (changedP ? '<button type="button" class="adm-reset" data-reset>Rétablir le texte d’origine</button>' : "") + "</p>" +
      '<div class="adm-langs">' + LANGS.map(function (l) {
        var vals = piecesValue(e, l);
        return '<div class="adm-lang"><b>' + LANG_LABEL[l] + "</b>" + vals.map(function (v, i) {
          return inputHTML(v, e.def[l][i], ' data-lang="' + l + '" data-piece="' + i + '" aria-label="' + LANG_LABEL[l] + " morceau " + (i + 1) + '"') +
            (i < vals.length - 1 ? '<span class="adm-piece-note">…</span>' : "");
        }).join("") + "</div>";
      }).join("") + "</div></div>";
  }

  function entryMatches(e, q) {
    if (!q) return true;
    var hay = e.section + " ";
    LANGS.forEach(function (l) { hay += " " + (e.kind === "group" ? groupValue(e, l) : piecesValue(e, l).join(" ")); });
    hay = hay.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return q.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/\s+/).every(function (w) { return hay.indexOf(w) !== -1; });
  }

  function renderTexts() {
    var box = $("#texts");
    var q = norm(state.filter);
    var html = "", current = null, open = false, count = 0;
    D.entries.forEach(function (e) {
      if (!entryMatches(e, q)) return;
      count++;
      if (e.section !== current) {
        if (open) html += "</section>";
        html += '<section class="adm-card"><h3>' + esc(e.section) + "</h3>";
        current = e.section;
        open = true;
      }
      html += entryHTML(e);
    });
    if (open) html += "</section>";
    box.innerHTML = count ? html : '<p class="adm-empty">Aucun texte ne correspond à « ' + esc(q) + " ».</p>";
  }

  /* ---------- Images ---------- */

  function imageValue(path) { return (state.config.images && state.config.images[path]) || path; }
  function imagePreview(path) { var v = imageValue(path); return state.previews[v] || v; }

  function imagesHTML() {
    return "<h2>Images</h2><p class=\"adm-intro\">Remplacez une photo en envoyant un fichier (JPEG, PNG…) ou en collant l’adresse d’une image en ligne. " +
      "Les photos envoyées sont rangées dans le dossier images/uploads du site. Cliquez ensuite sur <strong>Enregistrer</strong>.</p>" +
      '<div class="adm-images">' + IMAGES.map(function (img) {
        var val = imageValue(img.path);
        var changed = val !== img.path;
        return '<div class="adm-image" data-image="' + esc(img.path) + '"><img src="' + esc(imagePreview(img.path)) + '" alt=""><div><strong>' + esc(img.label) + "</strong>" +
          '<p class="adm-muted">' + esc(img.where) + "</p></div>" +
          '<div class="adm-image-actions"><span class="adm-small-btn adm-file">Envoyer une photo<input type="file" accept="image/*" data-upload></span>' +
          (changed ? '<button type="button" class="adm-small-btn is-danger" data-image-reset>Rétablir</button>' : "") + "</div>" +
          '<input type="url" data-image-url placeholder="ou collez une adresse https://…" value="' + esc(changed && /^https:/.test(val) ? val : "") + '"></div>';
      }).join("") + "</div>";
  }

  function setImage(path, url) {
    state.config.images = state.config.images || {};
    if (!url || url === path) delete state.config.images[path];
    else state.config.images[path] = url;
    cleanup();
  }

  function resizeImage(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var max = 1800;
        var s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement("canvas");
        c.width = Math.round(img.naturalWidth * s);
        c.height = Math.round(img.naturalHeight * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        resolve(c.toDataURL("image/jpeg", 0.86));
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }

  /* ---------- E-mails ---------- */

  function emailsHTML() {
    return "<h2>E-mails des commandes</h2><p class=\"adm-intro\">Chaque réservation faite sur le site est envoyée par e-mail à ces adresses, " +
      "grâce au service gratuit Web3Forms. Chaque adresse a besoin de sa <strong>clé Web3Forms</strong>. Cliquez sur <strong>Enregistrer</strong> après un changement.</p>" +
      '<div class="adm-notice"><strong>Obtenir la clé d’une adresse (1 minute) :</strong> ouvrez <a href="https://web3forms.com" target="_blank" rel="noopener">web3forms.com</a>, ' +
      "tapez l’adresse dans « Create your Access Key », validez, puis ouvrez l’e-mail reçu sur cette adresse : il contient la clé " +
      "(du type <code>4de633fe-65e2-…</code>). Collez-la à côté de l’adresse.</div>" +
      (state.recipients.length ? "" : '<div class="adm-notice">⚠️ Aucune adresse : les commandes ne seront envoyées à personne.</div>') +
      '<div class="adm-emails">' + state.recipients.map(function (r, i) {
        var warn = '<p class="adm-key-warn"' + (isKey(r.key) ? " hidden" : "") + ">⚠️ Pas de clé valide : cette adresse ne reçoit rien pour l’instant.</p>";
        return '<div class="adm-email-block"><div class="adm-email adm-email--key">' +
          '<input type="email" value="' + esc(r.email) + '" data-email="' + i + '" aria-label="Adresse e-mail">' +
          '<input type="text" value="' + esc(r.key) + '" data-key="' + i + '" placeholder="Clé Web3Forms" aria-label="Clé Web3Forms" spellcheck="false">' +
          '<button type="button" class="adm-icon-btn is-danger" data-email-remove="' + i + '" title="Retirer">✕</button></div>' + warn + "</div>";
      }).join("") + "</div>" +
      '<form class="adm-add-row adm-add-row--key" id="email-add"><input type="email" id="email-new" placeholder="nouvelle.adresse@exemple.fr">' +
      '<input type="text" id="key-new" placeholder="Clé Web3Forms" spellcheck="false"><button type="submit" class="adm-small-btn">+ Ajouter</button></form>' +
      '<p class="adm-error" id="email-error" hidden></p>' +
      '<section class="adm-card adm-test"><h3>Vérifier que ça marche</h3><p class="adm-muted">Envoie tout de suite un e-mail de test à chaque adresse de la liste ci-dessus.</p>' +
      '<button type="button" class="btn btn-primary btn-sm" id="email-test">📨 Envoyer un e-mail de test</button><div id="email-test-result"></div></section>';
  }

  /* ---------- Security ---------- */

  function securityHTML() {
    return "<h2>Réglages</h2><p class=\"adm-intro\">Changez le code qui ouvre ce panneau. Le changement est envoyé tout de suite " +
      "(avec les autres modifications en cours), comme avec Enregistrer.</p>" +
      '<form class="adm-security adm-card" id="code-form"><label class="adm-field"><span>Nouveau code</span><input type="password" id="code-new" inputmode="numeric" autocomplete="new-password"></label>' +
      '<label class="adm-field"><span>Confirmer le nouveau code</span><input type="password" id="code-confirm" inputmode="numeric" autocomplete="new-password"></label>' +
      '<p class="adm-error" id="code-error" hidden></p><button type="submit" class="btn btn-primary btn-sm">Changer le code</button></form>' +
      '<section class="adm-card"><h3>Remettre le site comme au début</h3><p class="adm-muted">Annule toutes les modifications faites depuis ce panneau : ' +
      "textes, produits et photos reviennent à la version d’origine. Le code admin reste le même.</p>" +
      '<label class="adm-age" style="margin:12px 0"><input type="checkbox" id="reset-emails"> Remettre aussi les e-mails de commande d’origine</label>' +
      '<button type="button" class="adm-small-btn is-danger" id="reset-site">Réinitialiser le site</button></section>';
  }

  /* ------------------------------------------------------------------ */
  /* Events                                                             */
  /* ------------------------------------------------------------------ */

  $("#tabs").addEventListener("click", function (e) {
    var b = e.target.closest("[data-tab]");
    if (!b) return;
    state.tab = b.getAttribute("data-tab");
    render();
    window.scrollTo(0, 0);
  });

  var main = $("#main");

  main.addEventListener("input", function (e) {
    var t = e.target;
    if (t.id === "text-filter") { state.filter = t.value; renderTexts(); return; }
    var entryEl = t.closest("[data-entry]");
    if (entryEl && t.hasAttribute("data-lang")) {
      var en = D.byId[entryEl.getAttribute("data-entry")];
      var l = t.getAttribute("data-lang");
      if (en.kind === "group") {
        setGroupValue(en, l, t.value);
        t.classList.toggle("is-changed", norm(t.value) !== en.def[l]);
      } else {
        var i = +t.getAttribute("data-piece");
        setPieceValue(en, l, i, t.value);
        t.classList.toggle("is-changed", norm(t.value) !== norm(en.def[l][i]));
      }
      return;
    }
    var card = t.closest("[data-cat]");
    if (card && t.hasAttribute("data-field")) { setProducts(card.getAttribute("data-cat"), productsFromCard(card)); return; }
    if (t.hasAttribute("data-image-url")) {
      var path = t.closest("[data-image]").getAttribute("data-image");
      var url = t.value.trim();
      if (!url) { setImage(path, null); return; }
      if (/^https:\/\/\S+$/.test(url)) { setImage(path, url); t.closest("[data-image]").querySelector("img").src = url; }
      return;
    }
    if (t.hasAttribute("data-email")) { state.recipients[+t.getAttribute("data-email")].email = t.value.trim(); refreshSaveButton(); }
    if (t.hasAttribute("data-key")) {
      state.recipients[+t.getAttribute("data-key")].key = t.value.trim();
      t.closest(".adm-email-block").querySelector(".adm-key-warn").hidden = isKey(t.value);
      refreshSaveButton();
    }
  });

  main.addEventListener("change", function (e) {
    var t = e.target;
    var card = t.closest("[data-cat]");
    if (card && t.getAttribute("data-field") === "age") setProducts(card.getAttribute("data-cat"), productsFromCard(card));
    if (t.hasAttribute("data-upload") && t.files && t.files[0]) {
      var box = t.closest("[data-image]");
      var path = box.getAttribute("data-image");
      var file = path.split("/").pop().replace(/\.\w+$/, "") + "-" + Date.now() + ".jpg";
      var dest = "images/uploads/" + file;
      resizeImage(t.files[0])
        .then(function (dataUrl) {
          state.previews[dest] = dataUrl;
          state.pendingImages[dest] = dataUrl;
          setImage(path, dest);
          render();
          setStatus("Photo prête — cliquez sur Enregistrer pour la mettre sur le site.", "ok");
        })
        .catch(function () { setStatus("Ce fichier n’est pas une image valide.", "error"); });
    }
  });

  main.addEventListener("click", function (e) {
    var t = e.target;
    var card = t.closest("[data-cat]");
    if (card) {
      var cat = card.getAttribute("data-cat");
      var list = productsFromCard(card);
      var row = t.closest("[data-index]");
      if (t.closest("[data-add-product]")) {
        list.push({ fr: "", age: false, en: "", pl: "" });
        setProducts(cat, list);
        render();
        var rows = $$('[data-cat="' + cat + '"] .adm-product[data-index]');
        $('[data-field="fr"]', rows[rows.length - 1]).focus();
        return;
      }
      if (row && t.closest("[data-remove]")) {
        list.splice(+row.getAttribute("data-index"), 1);
        setProducts(cat, list);
        render();
        return;
      }
      var mv = t.closest("[data-move]");
      if (row && mv) {
        var i = +row.getAttribute("data-index"), j = i + +mv.getAttribute("data-move");
        var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
        setProducts(cat, list);
        render();
        return;
      }
    }
    if (t.closest("[data-reset]")) {
      var en = D.byId[t.closest("[data-entry]").getAttribute("data-entry")];
      LANGS.forEach(function (l) {
        if (en.kind === "group") setGroupValue(en, l, en.def[l]);
        else en.def[l].forEach(function (v, i) { setPieceValue(en, l, i, v); });
      });
      renderTexts();
      return;
    }
    if (t.closest("[data-image-reset]")) { setImage(t.closest("[data-image]").getAttribute("data-image"), null); render(); return; }
    var rm = t.closest("[data-email-remove]");
    if (rm) { state.recipients.splice(+rm.getAttribute("data-email-remove"), 1); refreshSaveButton(); render(); }
  });

  main.addEventListener("submit", function (e) {
    e.preventDefault();
    if (e.target.id === "email-add") {
      var input = $("#email-new"), err = $("#email-error");
      var v = input.value.trim(), k = $("#key-new").value.trim();
      if (!isEmail(v)) { err.textContent = "Adresse e-mail invalide."; err.hidden = false; return; }
      if (k && !isKey(k)) { err.textContent = "Cette clé Web3Forms n’a pas le bon format (ex. : 4de633fe-65e2-4a3f-bd13-d02d50620c67)."; err.hidden = false; return; }
      var found = state.recipients.filter(function (r) { return r.email === v; })[0];
      if (found) found.key = k || found.key; else state.recipients.push({ email: v, key: k });
      refreshSaveButton();
      render();
      $("#email-new").focus();
    }
    if (e.target.id === "code-form") {
      var a = $("#code-new").value.trim(), b = $("#code-confirm").value.trim(), box = $("#code-error");
      box.hidden = true;
      if (a.length < 4) { box.textContent = errorText("code_too_short"); box.hidden = false; return; }
      if (a !== b) { box.textContent = "Les deux codes ne sont pas identiques."; box.hidden = false; return; }
      setStatus("Changement du code…");
      newAdmin(a).then(function (admin) {
        state.admin = admin;
        state.code = a;
        try { sessionStorage.setItem(SESSION_KEY, a); } catch (er) {}
        e.target.reset();
        return save("Nouveau code envoyé ✓ — actif 1 à 2 minutes après « Commit changes ».");
      });
    }
  });

  function fileContent() {
    var out = clone(state.config);
    out.orders = { recipients: state.recipients.filter(function (r) { return isEmail(r.email); }) };
    out.admin = { salt: state.admin.salt, iter: state.admin.iter, check: state.admin.check };
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Saving: no key, the GitHub website does the writing                */
  /* ------------------------------------------------------------------ */

  function stamp() {
    var d = new Date(), p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }

  function bytesToBase64Url(bytes) {
    var bin = "";
    for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  // Short text version of the update for the GitHub address: "LPG1:" + gzip + base64 (plain JSON without gzip support)
  function packShort(json) {
    if (typeof CompressionStream === "undefined") return Promise.resolve(json);
    var stream = new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"));
    return new Response(stream).arrayBuffer().then(function (buf) { return "LPG1:" + bytesToBase64Url(new Uint8Array(buf)); });
  }

  function githubUrl(kind) {
    var base = "https://github.com/" + REPO.owner + "/" + REPO.name;
    var branch = BRANCH.split("/").map(encodeURIComponent).join("/");
    return kind === "upload" ? base + "/upload/" + branch + "/updates" : base + "/new/" + branch;
  }

  function download(name, text) {
    var url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  function showSaveDialog(html) {
    var box = $("#save-dialog");
    $("#save-dialog-body").innerHTML = html;
    box.hidden = false;
    var first = $("#save-dialog-body a, #save-dialog-body button");
    if (first) first.focus();
  }
  function closeSaveDialog() { $("#save-dialog").hidden = true; }

  function markSaved(okText) {
    var cfg = fileContent();
    state.snapshot = currentSnapshot();
    state.pendingImages = {};
    // Your own browser shows the changes straight away (other visitors after GitHub has published them)
    try { localStorage.setItem(SITE_CACHE_KEY, JSON.stringify(cfg)); } catch (e) {}
    $("#save-btn").disabled = true;
    setStatus(okText || "Envoyé à GitHub ✓ — visible sur le site 1 à 2 minutes après « Commit changes ».", "ok");
  }

  function save(okText) {
    var cfg = fileContent();
    var name = stamp();
    var images = {};
    Object.keys(state.pendingImages).forEach(function (p) {
      if (JSON.stringify(cfg.images || {}).indexOf(p) !== -1) images[p] = state.pendingImages[p].split(",")[1];
    });
    var hasImages = Object.keys(images).length > 0;
    setStatus("Préparation…");
    var update = { v: 1, saved: new Date().toISOString(), config: cfg };
    return (hasImages ? Promise.resolve(null) : packShort(JSON.stringify(update))).then(function (short) {
      var url = short && githubUrl("new") + "?filename=" + encodeURIComponent("updates/" + name + ".txt") +
        "&value=" + encodeURIComponent(short) + "&message=" + encodeURIComponent("Mise à jour du site (" + name + ")");
      if (url && url.length <= MAX_URL) {
        showSaveDialog(
          "<h2 id=\"save-dialog-title\">Dernière étape : valider sur GitHub</h2>" +
          '<ol class="adm-steps"><li>Cliquez sur le bouton ci-dessous : GitHub s’ouvre, <strong>tout est déjà rempli</strong>. ' +
          "(Si GitHub demande de vous connecter, connectez-vous au compte du site.)</li>" +
          "<li>Cliquez sur le bouton vert <strong>Commit changes…</strong>, puis encore sur <strong>Commit changes</strong>.</li>" +
          "<li>C’est tout ! Le site se met à jour tout seul en 1 à 2 minutes.</li></ol>" +
          '<a class="btn btn-primary" id="open-github" href="' + esc(url) + '" target="_blank" rel="noopener">Ouvrir GitHub et valider ↗</a>'
        );
        $("#open-github").addEventListener("click", function () { markSaved(okText); });
        setStatus("");
        return;
      }
      // Big change or new photos: a file to drop on GitHub
      update.images = images;
      var file = "mise-a-jour-" + name + ".json";
      var text = JSON.stringify(update);
      download(file, text);
      showSaveDialog(
        "<h2 id=\"save-dialog-title\">Dernière étape : déposer le fichier sur GitHub</h2>" +
        '<ol class="adm-steps"><li>Le fichier <strong>' + esc(file) + "</strong> vient d’être téléchargé " +
        '(sinon : <button type="button" class="adm-small-btn" id="download-again">le télécharger</button>).</li>' +
        "<li>Cliquez sur le bouton ci-dessous : la page GitHub d’envoi s’ouvre (connectez-vous au compte du site si besoin).</li>" +
        "<li><strong>Glissez le fichier</strong> téléchargé dans la page GitHub, puis cliquez sur le bouton vert <strong>Commit changes</strong>.</li>" +
        "<li>C’est tout ! Le site se met à jour tout seul en 1 à 2 minutes.</li></ol>" +
        '<a class="btn btn-primary" id="open-github" href="' + esc(githubUrl("upload")) + '" target="_blank" rel="noopener">Ouvrir GitHub ↗</a>'
      );
      $("#download-again").addEventListener("click", function () { download(file, text); });
      $("#open-github").addEventListener("click", function () { markSaved(okText); });
      setStatus("");
    });
  }

  $("#save-btn").addEventListener("click", function () {
    var bad = state.recipients.filter(function (r) { return !isEmail(r.email) || (r.key && !isKey(r.key)); });
    if (bad.length) { state.tab = "emails"; render(); setStatus("Adresse ou clé invalide : " + (bad[0].email || "(vide)"), "error"); return; }
    var missing = Object.keys(state.config.products || {}).some(function (k) {
      return state.config.products[k].some(function (p) { return !p.fr; });
    });
    if (missing) { state.tab = "products"; render(); setStatus("Un produit n’a pas de nom en français.", "error"); return; }
    save();
  });

  document.addEventListener("click", function (e) {
    if (e.target.closest("[data-close-dialog]") || e.target.id === "save-dialog") closeSaveDialog();
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("#save-dialog").hidden) closeSaveDialog(); });

  $("#logout-btn").addEventListener("click", function () {
    if (isDirty() && !confirm("Des modifications ne sont pas enregistrées. Se déconnecter quand même ?")) return;
    try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
    state.snapshot = currentSnapshot();
    location.reload();
  });

  window.addEventListener("beforeunload", function (e) {
    if (state.code && isDirty()) { e.preventDefault(); e.returnValue = ""; }
  });

  /* ------------------------------------------------------------------ */
  /* E-mail test                                                        */
  /* ------------------------------------------------------------------ */

  document.addEventListener("click", function (e) {
    if (e.target.id !== "email-test") return;
    var list = state.recipients.filter(function (r) { return isEmail(r.email); });
    var out = $("#email-test-result");
    if (!list.length) { out.innerHTML = '<p class="adm-error">Ajoutez d’abord une adresse.</p>'; return; }
    e.target.disabled = true;
    out.innerHTML = '<p class="adm-muted">Envoi en cours…</p>';
    window.LPG_MAIL.send(list, {
      subject: "TEST — Le Premier Goûter",
      name: "Panneau admin",
      lines: [["Message", "Ceci est un e-mail de test envoyé depuis le panneau admin. Les réservations arriveront comme ça."], ["Envoyé le", new Date().toLocaleString("fr-FR")]],
    }).then(function (results) {
      e.target.disabled = false;
      out.innerHTML = '<ul class="adm-test-list">' + results.map(function (r) {
        if (r.ok) return '<li class="is-ok">✅ <strong>' + esc(r.email) + "</strong> : envoyé. Regardez la boîte de réception (et les spams).</li>";
        if (r.noKey) return '<li class="is-warn">🔑 <strong>' + esc(r.email) + "</strong> : pas de clé Web3Forms, donc rien n’est envoyé. Ajoutez sa clé (voir plus haut).</li>";
        return '<li class="is-bad">❌ <strong>' + esc(r.email) + "</strong> : pas envoyé" + (r.error ? " (" + esc(r.error) + ")" : "") +
          ". Vérifiez la clé, ou réessayez dans quelques minutes.</li>";
      }).join("") + "</ul>";
    });
  });

  /* ------------------------------------------------------------------ */
  /* Login                                                              */
  /* ------------------------------------------------------------------ */

  function showLoginError(text) {
    var el = $("#login-error");
    el.textContent = text;
    el.hidden = !text;
  }

  var wrongTries = 0;

  function readPublicConfig() {
    return fetch(CONFIG_PATH + "?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .catch(function () { return {}; });
  }

  // Checks the code; resolves to the site settings when right, null when wrong
  function checkCode(code) {
    return readPublicConfig().then(function (cfg) {
      var admin = cfg.admin;
      if (!admin || !admin.salt || !admin.check) return null;
      return deriveCheck(code, admin.salt, admin.iter || KDF_ITERATIONS).then(function (check) {
        return check === admin.check ? cfg : null;
      });
    });
  }

  function openPanel(cfg) {
    cfg = clone(cfg);
    state.recipients = normRecipients(cfg.orders && cfg.orders.recipients);
    state.admin = cfg.admin;
    delete cfg.orders;
    delete cfg.admin;
    delete cfg.adminCodeHash;
    state.config = cfg;
    state.snapshot = currentSnapshot();
    $("#login").hidden = true;
    $("#app").hidden = false;
    render();
    setStatus("");
  }

  $("#login-form").addEventListener("submit", function (e) {
    e.preventDefault();
    if (!D) return;
    var code = $("#login-code").value.trim();
    var btn = $("#login-btn");
    btn.disabled = true;
    btn.textContent = "Vérification…";
    showLoginError("");
    setTimeout(function () {
      checkCode(code).then(function (cfg) {
        btn.disabled = false;
        btn.textContent = "Entrer";
        if (!cfg) {
          wrongTries++;
          showLoginError(wrongTries >= 5 ? "Code incorrect. Patientez un peu avant de réessayer." : "Code incorrect.");
          if (wrongTries >= 5) { btn.disabled = true; setTimeout(function () { btn.disabled = false; }, 30000); }
          return;
        }
        state.code = code;
        try { sessionStorage.setItem(SESSION_KEY, code); } catch (er) {}
        openPanel(cfg);
      });
    }, Math.min(3000, wrongTries * 400));
  });

  // Reset the site to how it was at the start
  document.addEventListener("click", function (e) {
    if (e.target.id !== "reset-site") return;
    if (!confirm("Remettre tout le site comme au début ? Toutes les modifications faites depuis le panneau seront annulées.")) return;
    state.config = {};
    state.pendingImages = {};
    if ($("#reset-emails").checked) state.recipients = clone(ORIGINAL_RECIPIENTS);
    render();
    save("Réinitialisation envoyée ✓ — visible 1 à 2 minutes après « Commit changes ».");
  });

  function start() {
    // The real name of the site's branch (public information, no key needed)
    fetch("https://api.github.com/repos/" + REPO.owner + "/" + REPO.name)
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (repo) { if (repo && repo.default_branch) BRANCH = repo.default_branch; })
      .catch(function () {});
    fetch("index.html", { cache: "no-store" })
      .then(function (r) { return r.text(); })
      .then(function (html) {
        D = buildDefaults(html);
        var saved = null;
        try { saved = sessionStorage.getItem(SESSION_KEY); } catch (e) {}
        if (saved) {
          checkCode(saved).then(function (cfg) { if (cfg) { state.code = saved; openPanel(cfg); } else $("#login-code").focus(); });
        } else $("#login-code").focus();
      })
      .catch(function () { showLoginError("Impossible de lire index.html."); });
  }

  start();
})();
