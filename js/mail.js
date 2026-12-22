/*
 * Le Premier Goûter — sends the reservation e-mails (used by the site and by the admin "test" button).
 *
 * Uses Web3Forms (web3forms.com, free, no server needed). Each address has its own access key,
 * created for free on web3forms.com; an address without a key receives nothing.
 *
 * LPG_MAIL.send(recipients, mail) → Promise of [{ email, ok, noKey, error }]
 *   recipients: [{ email, key }]   mail: { subject, name, replyTo, lines: [[label, value], ...], honey }
 */
(function () {
  "use strict";

  var KEY_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
  var TIMEOUT = 20000;

  function withTimeout(promise) {
    return Promise.race([
      promise,
      new Promise(function (_, reject) { setTimeout(function () { reject(new Error("timeout")); }, TIMEOUT); }),
    ]);
  }

  function postJSON(url, body) {
    return withTimeout(
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
      }).then(function (r) { return r.json().catch(function () { return {}; }); })
    );
  }

  function viaWeb3Forms(r, mail) {
    var body = {
      access_key: r.key,
      subject: mail.subject,
      from_name: "Le Premier Goûter (site)",
      name: mail.name || "Client",
      message: mail.lines.map(function (l) { var v = String(l[1]); return l[0] + " : " + (v.indexOf("\n") !== -1 ? "\n" + v + "\n" : v); }).join("\n"),
      botcheck: mail.honey || "",
    };
    if (EMAIL_RE.test(mail.replyTo || "")) body.email = mail.replyTo;
    return postJSON("https://api.web3forms.com/submit", body).then(function (res) {
      return { email: r.email, ok: !!res.success, error: res.success ? "" : res.message || "" };
    });
  }

  function send(recipients, mail) {
    var list = (recipients || [])
      .map(function (r) { return typeof r === "string" ? { email: r, key: "" } : { email: String((r && r.email) || "").trim(), key: String((r && r.key) || "").trim() }; })
      .filter(function (r) { return EMAIL_RE.test(r.email); });
    return Promise.all(list.map(function (r) {
      if (!KEY_RE.test(r.key)) return Promise.resolve({ email: r.email, ok: false, noKey: true, error: "" });
      return viaWeb3Forms(r, mail).catch(function (e) { return { email: r.email, ok: false, error: e.message || String(e) }; });
    }));
  }

  window.LPG_MAIL = { send: send, isKey: function (k) { return KEY_RE.test(String(k || "").trim()); }, isEmail: function (e) { return EMAIL_RE.test(String(e || "")); } };
})();
