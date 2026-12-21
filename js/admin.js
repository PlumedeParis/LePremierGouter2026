/*
 * Le Premier Goûter — admin panel (admin.html).
 *
 * Reads the default content from index.html and js/translations.js, lets you change it,
 * and saves only the changes to the Google Apps Script backend (apps-script/Code.gs).
 * The public site (js/main.js) downloads those changes every time a visitor opens it.
 */
(function () {
  "use strict";

  var BACKEND = String(window.LPG_BACKEND_URL || "").trim();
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

  function api(body) {
    return fetch(BACKEND, { method: "POST", body: JSON.stringify(body) }).then(function (r) { return r.json(); });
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

  function currentSnapshot() { return JSON.stringify({ c: state.config, r: state.recipients }); }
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

  function imagesHTML() {
    return "<h2>Images</h2><p class=\"adm-intro\">Remplacez une photo en envoyant un fichier (JPEG, PNG…) ou en collant l’adresse d’une image en ligne. " +
      "Les photos envoyées sont rangées dans votre Google Drive. Cliquez ensuite sur <strong>Enregistrer</strong>.</p>" +
      '<div class="adm-images">' + IMAGES.map(function (img) {
        var val = imageValue(img.path);
        var changed = val !== img.path;
        return '<div class="adm-image" data-image="' + esc(img.path) + '"><img src="' + esc(val) + '" alt=""><div><strong>' + esc(img.label) + "</strong>" +
          '<p class="adm-muted">' + esc(img.where) + "</p></div>" +
          '<div class="adm-image-actions"><span class="adm-small-btn adm-file">Envoyer une photo<input type="file" accept="image/*" data-upload></span>' +
          (changed ? '<button type="button" class="adm-small-btn is-danger" data-image-reset>Rétablir</button>' : "") + "</div>" +
          '<input type="url" data-image-url placeholder="ou collez une adresse https://…" value="' + esc(changed ? val : "") + '"></div>';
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
    return "<h2>E-mails des commandes</h2><p class=\"adm-intro\">Chaque réservation faite sur le site est envoyée par e-mail à ces adresses. " +
      "Ces adresses ne sont jamais visibles sur le site. Cliquez sur <strong>Enregistrer</strong> après un changement.</p>" +
      (state.recipients.length ? "" : '<div class="adm-notice">⚠️ Aucune adresse : les commandes ne seront envoyées à personne.</div>') +
      '<div class="adm-emails">' + state.recipients.map(function (r, i) {
        return '<div class="adm-email"><input type="email" value="' + esc(r) + '" data-email="' + i + '"><button type="button" class="adm-icon-btn is-danger" data-email-remove="' + i + '" title="Retirer">✕</button></div>';
      }).join("") + "</div>" +
      '<form class="adm-add-row" id="email-add"><input type="email" id="email-new" placeholder="nouvelle.adresse@exemple.fr"><button type="submit" class="adm-small-btn">+ Ajouter</button></form>' +
      '<p class="adm-error" id="email-error" hidden></p>';
  }

  /* ---------- Security ---------- */

  function securityHTML() {
    return "<h2>Code admin</h2><p class=\"adm-intro\">Changez le code qui ouvre ce panneau. Le nouveau code est actif tout de suite (pas besoin d’enregistrer).</p>" +
      '<form class="adm-security adm-card" id="code-form"><label class="adm-field"><span>Nouveau code</span><input type="password" id="code-new" inputmode="numeric" autocomplete="new-password"></label>' +
      '<label class="adm-field"><span>Confirmer le nouveau code</span><input type="password" id="code-confirm" inputmode="numeric" autocomplete="new-password"></label>' +
      '<p class="adm-error" id="code-error" hidden></p><button type="submit" class="btn btn-primary btn-sm">Changer le code</button></form>';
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
    if (t.hasAttribute("data-email")) { state.recipients[+t.getAttribute("data-email")] = t.value.trim(); refreshSaveButton(); }
  });

  main.addEventListener("change", function (e) {
    var t = e.target;
    var card = t.closest("[data-cat]");
    if (card && t.getAttribute("data-field") === "age") setProducts(card.getAttribute("data-cat"), productsFromCard(card));
    if (t.hasAttribute("data-upload") && t.files && t.files[0]) {
      var box = t.closest("[data-image]");
      var path = box.getAttribute("data-image");
      setStatus("Envoi de la photo…");
      resizeImage(t.files[0])
        .then(function (dataUrl) { return api({ action: "upload", code: state.code, name: path.split("/").pop(), dataUrl: dataUrl }); })
        .then(function (res) {
          if (!res.ok) throw new Error(errorText(res.error));
          setImage(path, res.url);
          render();
          setStatus("Photo envoyée — cliquez sur Enregistrer pour la mettre sur le site.", "ok");
        })
        .catch(function (err) { setStatus("Échec de l’envoi : " + (err.message || err), "error"); });
    }
    if (t.hasAttribute("data-email")) render();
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
      var v = input.value.trim();
      if (!isEmail(v)) { err.textContent = "Adresse e-mail invalide."; err.hidden = false; return; }
      if (state.recipients.indexOf(v) === -1) state.recipients.push(v);
      refreshSaveButton();
      render();
      $("#email-new").focus();
    }
    if (e.target.id === "code-form") {
      var a = $("#code-new").value.trim(), b = $("#code-confirm").value.trim(), box = $("#code-error");
      box.hidden = true;
      if (a.length < 4) { box.textContent = errorText("code_too_short"); box.hidden = false; return; }
      if (a !== b) { box.textContent = "Les deux codes ne sont pas identiques."; box.hidden = false; return; }
      api({ action: "changeCode", code: state.code, newCode: a }).then(function (res) {
        if (!res.ok) throw new Error(errorText(res.error));
        state.code = a;
        try { sessionStorage.setItem(SESSION_KEY, a); } catch (er) {}
        e.target.reset();
        setStatus("Nouveau code enregistré ✓", "ok");
      }).catch(function (er) { box.textContent = er.message || String(er); box.hidden = false; });
    }
  });

  $("#save-btn").addEventListener("click", function () {
    var bad = state.recipients.filter(function (r) { return !isEmail(r); });
    if (bad.length) { state.tab = "emails"; render(); setStatus("Adresse e-mail invalide : " + bad[0], "error"); return; }
    var missing = Object.keys(state.config.products || {}).some(function (k) {
      return state.config.products[k].some(function (p) { return !p.fr; });
    });
    if (missing) { state.tab = "products"; render(); setStatus("Un produit n’a pas de nom en français.", "error"); return; }
    var btn = $("#save-btn");
    btn.disabled = true;
    setStatus("Enregistrement…");
    api({ action: "save", code: state.code, config: state.config, recipients: state.recipients })
      .then(function (res) {
        if (!res.ok) throw new Error(errorText(res.error));
        state.recipients = res.recipients || state.recipients;
        state.snapshot = currentSnapshot();
        try { localStorage.setItem(SITE_CACHE_KEY, JSON.stringify(state.config)); } catch (e) {}
        setStatus("Enregistré ✓ — le site est à jour.", "ok");
        if (state.tab === "emails") render();
      })
      .catch(function (err) { btn.disabled = false; setStatus("Échec : " + (err.message || err), "error"); });
  });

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
  /* Login                                                              */
  /* ------------------------------------------------------------------ */

  function showLoginError(text) {
    var el = $("#login-error");
    el.textContent = text;
    el.hidden = !text;
  }

  function login(code, silent) {
    var btn = $("#login-btn");
    btn.disabled = true;
    showLoginError("");
    return api({ action: "login", code: code })
      .then(function (res) {
        if (!res.ok) throw new Error(errorText(res.error));
        state.code = code;
        state.config = res.config && typeof res.config === "object" ? res.config : {};
        state.recipients = Array.isArray(res.recipients) ? res.recipients : [];
        state.snapshot = currentSnapshot();
        try { sessionStorage.setItem(SESSION_KEY, code); } catch (e) {}
        $("#login").hidden = true;
        $("#app").hidden = false;
        render();
        setStatus("");
      })
      .catch(function (err) {
        try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
        if (!silent) showLoginError(err instanceof TypeError ? "Impossible de joindre le serveur. Vérifiez votre connexion." : err.message);
      })
      .then(function () { btn.disabled = false; });
  }

  $("#login-form").addEventListener("submit", function (e) {
    e.preventDefault();
    if (!BACKEND || !D) return;
    login($("#login-code").value.trim());
  });

  function start() {
    if (!BACKEND) {
      showLoginError("Le panneau n’est pas encore relié à son serveur Google : collez l’adresse du script dans js/config.js (voir README.md).");
      $("#login-btn").disabled = true;
      return;
    }
    fetch("index.html", { cache: "no-store" })
      .then(function (r) { return r.text(); })
      .then(function (html) {
        D = buildDefaults(html);
        var saved = null;
        try { saved = sessionStorage.getItem(SESSION_KEY); } catch (e) {}
        if (saved) login(saved, true);
        else $("#login-code").focus();
      })
      .catch(function () { showLoginError("Impossible de lire index.html."); });
  }

  start();
})();
