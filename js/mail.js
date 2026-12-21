/*
 * Le Premier Goûter — sends the reservation e-mails (used by the site and by the admin "test" button).
 *
 * Two free services, no server needed:
 *   - FormSubmit (formsubmit.co): no key, no account. The very first message to an address sends
 *     an "Activate Form" e-mail to that address; click the button inside it once and it works for good.
 *   - Web3Forms (web3forms.com): used instead for an address that has a Web3Forms key (optional).
 *
 * LPG_MAIL.send(recipients, mail) → Promise of [{ email, ok, via, activation, error }]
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
      message: mail.lines.map(function (l) { return l[0] + " : " + l[1]; }).join("\n"),
      botcheck: mail.honey || "",
    };
    if (EMAIL_RE.test(mail.replyTo || "")) body.email = mail.replyTo;
    return postJSON("https://api.web3forms.com/submit", body).then(function (res) {
      return { email: r.email, via: "Web3Forms", ok: !!res.success, error: res.success ? "" : res.message || "" };
    });
  }

  function viaFormSubmit(r, mail) {
    var body = { _subject: mail.subject, _template: "table", _captcha: "false", _honey: mail.honey || "" };
    mail.lines.forEach(function (l) { body[l[0]] = l[1]; });
    if (EMAIL_RE.test(mail.replyTo || "")) body._replyto = mail.replyTo;
    return postJSON("https://formsubmit.co/ajax/" + encodeURIComponent(r.email), body).then(function (res) {
      var ok = res.success === true || res.success === "true";
      var msg = String(res.message || "");
      return { email: r.email, via: "FormSubmit", ok: ok, activation: !ok && /activat/i.test(msg), error: ok ? "" : msg };
    });
  }

  function send(recipients, mail) {
    var list = (recipients || [])
      .map(function (r) { return typeof r === "string" ? { email: r, key: "" } : { email: String((r && r.email) || "").trim(), key: String((r && r.key) || "").trim() }; })
      .filter(function (r) { return EMAIL_RE.test(r.email); });
    return Promise.all(list.map(function (r) {
      var first = KEY_RE.test(r.key) ? viaWeb3Forms : viaFormSubmit;
      return first(r, mail)
        .catch(function (e) { return { email: r.email, ok: false, error: e.message || String(e) }; })
        .then(function (res) {
          // Web3Forms failed: try FormSubmit as a backup (and the other way round)
          if (res.ok || res.activation) return res;
          var second = first === viaWeb3Forms ? viaFormSubmit : KEY_RE.test(r.key) ? viaWeb3Forms : null;
          if (!second) return res;
          return second(r, mail).catch(function () { return res; }).then(function (b) { return b.ok || b.activation ? b : res; });
        });
    }));
  }

  window.LPG_MAIL = { send: send, isKey: function (k) { return KEY_RE.test(String(k || "").trim()); }, isEmail: function (e) { return EMAIL_RE.test(String(e || "")); } };
})();
