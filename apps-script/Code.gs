/**
 * Le Premier Goûter — backend (Google Apps Script).
 *
 * What it does:
 *   - sends an e-mail to the order recipients for every reservation made on the website
 *   - stores the website settings saved from the admin panel (texts, products, images)
 *   - checks the admin code (the code is NOT in the website files, only here in Script properties)
 *
 * Setup (once): see README.md, section "Admin panel and e-mails".
 * Script properties to create (Project Settings → Script properties):
 *   ADMIN_CODE  = your admin code
 *   RECIPIENTS  = e-mail addresses that receive orders, separated by commas
 */

var CONFIG_FILE_NAME = "lepremiergouter-site-config.json";
var IMAGE_FOLDER_NAME = "Le Premier Goûter — images du site";
var MAX_CONFIG_CHARS = 400000;
var MAX_FAILED_LOGINS = 8; // then the admin login is locked for 15 minutes
var MAX_ORDERS_PER_10_MIN = 30;

/* ------------------------------------------------------------------ */
/* Entry points                                                       */
/* ------------------------------------------------------------------ */

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || "config";
  if (action === "config") return json({ ok: true, config: readConfig() });
  return json({ ok: false, error: "unknown_action" });
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
  } catch (err) {
    return json({ ok: false, error: "bad_json" });
  }
  try {
    switch (body.action) {
      case "order":
        return json(handleOrder(body.order || {}));
      case "login":
        return json(withAdmin(body, function () {
          return { ok: true, config: readConfig(), recipients: getRecipients() };
        }));
      case "save":
        return json(withAdmin(body, function () { return handleSave(body); }));
      case "upload":
        return json(withAdmin(body, function () { return handleUpload(body); }));
      case "changeCode":
        return json(withAdmin(body, function () { return handleChangeCode(body); }));
      default:
        return json({ ok: false, error: "unknown_action" });
    }
  } catch (err) {
    return json({ ok: false, error: "server_error", detail: String(err && err.message || err) });
  }
}

/* ------------------------------------------------------------------ */
/* Admin                                                              */
/* ------------------------------------------------------------------ */

function withAdmin(body, fn) {
  var cache = CacheService.getScriptCache();
  var fails = Number(cache.get("login_fails") || 0);
  if (fails >= MAX_FAILED_LOGINS) return { ok: false, error: "locked" };
  var code = PropertiesService.getScriptProperties().getProperty("ADMIN_CODE");
  if (!code) return { ok: false, error: "no_admin_code" };
  if (String(body.code || "") !== String(code)) {
    cache.put("login_fails", String(fails + 1), 15 * 60);
    return { ok: false, error: "wrong_code" };
  }
  cache.remove("login_fails");
  return fn();
}

function handleSave(body) {
  var config = body.config;
  if (!config || typeof config !== "object") return { ok: false, error: "bad_config" };
  var text = JSON.stringify(config);
  if (text.length > MAX_CONFIG_CHARS) return { ok: false, error: "config_too_big" };
  writeConfig(text);
  if (Array.isArray(body.recipients)) {
    var list = body.recipients.map(function (s) { return String(s).trim(); }).filter(isEmail);
    PropertiesService.getScriptProperties().setProperty("RECIPIENTS", list.join(","));
  }
  return { ok: true, savedAt: new Date().toISOString(), recipients: getRecipients() };
}

function handleUpload(body) {
  var m = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(String(body.dataUrl || ""));
  if (!m) return { ok: false, error: "bad_image" };
  if (m[2].length > 8 * 1024 * 1024) return { ok: false, error: "image_too_big" };
  var name = String(body.name || "image").replace(/[^\w.\- ]+/g, "_").slice(0, 80);
  var blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], name);
  var file = imageFolder().createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { ok: true, url: "https://lh3.googleusercontent.com/d/" + file.getId() };
}

function handleChangeCode(body) {
  var next = String(body.newCode || "").trim();
  if (next.length < 4) return { ok: false, error: "code_too_short" };
  PropertiesService.getScriptProperties().setProperty("ADMIN_CODE", next);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Orders → e-mail                                                    */
/* ------------------------------------------------------------------ */

function handleOrder(o) {
  if (o.website) return { ok: true }; // hidden anti-spam field filled by a robot
  var cache = CacheService.getScriptCache();
  var count = Number(cache.get("orders_count") || 0);
  if (count >= MAX_ORDERS_PER_10_MIN) return { ok: false, error: "too_many_orders" };
  cache.put("orders_count", String(count + 1), 10 * 60);

  var recipients = getRecipients();
  if (!recipients.length) return { ok: false, error: "no_recipients" };

  var clip = function (v, n) { return String(v == null ? "" : v).trim().slice(0, n || 200); };
  var fields = [
    ["Ce que je veux", clip(o.order, 1000)],
    ["Envie", clip(o.want)],
    ["Personnes", clip(o.guests)],
    ["Quand", clip(o.when)],
    ["Prénom", clip(o.name)],
    ["E-mail", clip(o.email)],
    ["Langue", clip(o.lang, 8)],
  ];
  var text = "Nouvelle réservation — Le Premier Goûter\n\n" +
    fields.map(function (f) { return f[0] + " : " + (f[1] || "—"); }).join("\n") +
    "\n\nEnvoyé depuis " + clip(o.page, 300);
  var html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#1c2541">' +
    '<h2 style="font-family:Georgia,serif;font-weight:500;margin:0 0 12px">Nouvelle réservation — Le Premier Goûter</h2>' +
    '<table cellpadding="6" style="border-collapse:collapse">' +
    fields.map(function (f) {
      return '<tr><td style="color:#77716b;border-bottom:1px solid #eee">' + esc(f[0]) +
        '</td><td style="border-bottom:1px solid #eee"><strong>' + esc(f[1] || "—").replace(/\n/g, "<br>") + "</strong></td></tr>";
    }).join("") + "</table>" +
    '<p style="color:#9b948a;font-size:12px">Envoyé depuis ' + esc(clip(o.page, 300)) + "</p></div>";

  var mail = {
    to: recipients.join(","),
    subject: "Nouvelle réservation" + (clip(o.name) ? " — " + clip(o.name) : "") + " · Le Premier Goûter",
    body: text,
    htmlBody: html,
    name: "Le Premier Goûter",
  };
  if (isEmail(clip(o.email))) mail.replyTo = clip(o.email);
  MailApp.sendEmail(mail);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Storage                                                            */
/* ------------------------------------------------------------------ */

function readConfig() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get("config");
  if (cached) return JSON.parse(cached);
  var id = PropertiesService.getScriptProperties().getProperty("CONFIG_FILE_ID");
  var text = "{}";
  if (id) {
    try { text = DriveApp.getFileById(id).getBlob().getDataAsString("UTF-8") || "{}"; } catch (err) { text = "{}"; }
  }
  if (text.length < 90000) cache.put("config", text, 6 * 60 * 60);
  return JSON.parse(text);
}

function writeConfig(text) {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty("CONFIG_FILE_ID");
  var file = null;
  if (id) { try { file = DriveApp.getFileById(id); } catch (err) { file = null; } }
  if (file) file.setContent(text);
  else props.setProperty("CONFIG_FILE_ID", DriveApp.createFile(CONFIG_FILE_NAME, text, "application/json").getId());
  var cache = CacheService.getScriptCache();
  cache.remove("config");
  if (text.length < 90000) cache.put("config", text, 6 * 60 * 60);
}

function imageFolder() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty("IMAGE_FOLDER_ID");
  if (id) { try { return DriveApp.getFolderById(id); } catch (err) {} }
  var folder = DriveApp.createFolder(IMAGE_FOLDER_NAME);
  props.setProperty("IMAGE_FOLDER_ID", folder.getId());
  return folder;
}

function getRecipients() {
  var raw = PropertiesService.getScriptProperties().getProperty("RECIPIENTS") || "";
  return raw.split(",").map(function (s) { return s.trim(); }).filter(isEmail);
}

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

function isEmail(s) { return /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(String(s)); }

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Run this once from the editor (select "testSetup" then ▶ Run) to give the script
 * permission to send e-mails and use Google Drive. It sends you a test e-mail.
 */
function testSetup() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty("ADMIN_CODE")) throw new Error("Add the ADMIN_CODE script property first.");
  var recipients = getRecipients();
  if (!recipients.length) throw new Error("Add the RECIPIENTS script property first.");
  readConfig();
  imageFolder();
  MailApp.sendEmail(recipients.join(","), "Le Premier Goûter — test", "Les e-mails de réservation fonctionnent. 🎉");
  Logger.log("OK — test e-mail sent to " + recipients.join(", "));
}
