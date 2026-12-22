/*
 * Le Premier Goûter — live order status between the house (pret.html) and the customer's page.
 * The house sends "preparing" and "ready"; the customer can send "cancelled".
 *
 * Free public MQTT relays, no account and no key. Three are used at once, so one can be down.
 * The secret in the order link never leaves the two devices: the relays only see a hashed
 * channel name and hashed messages, so nobody else can read or fake a status.
 * The relay keeps the last status ("retained"), so a page opened later still gets it.
 *
 *   LPG_LIVE.send(secret, "ready")   -> Promise, resolved once a relay has confirmed
 *   LPG_LIVE.watch(secret, callback, synced) -> { check(), close() }
 *     synced (optional) is called once a relay has answered and its saved statuses have arrived
 */
(function () {
  "use strict";
  var RELAYS = ["wss://broker.emqx.io:8084/mqtt", "wss://broker.hivemq.com:8884/mqtt", "wss://test.mosquitto.org:8081/mqtt"];
  var STATUSES = ["preparing", "ready", "cancelled"];
  var enc = new TextEncoder(), dec = new TextDecoder();

  function hash(text) {
    return crypto.subtle.digest("SHA-256", enc.encode(text)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
    });
  }
  // Channel names and the possible messages for an order. Cancelling has its own channel, so that
  // a "preparing" sent at the same moment can never overwrite it.
  function codes(secret) {
    return Promise.all([hash("lpg|channel|" + secret), hash("lpg|cancel|" + secret)].concat(STATUSES.map(function (s) { return hash("lpg|" + s + "|" + secret); }))).then(function (h) {
      return { topics: h.slice(0, 2).map(function (x) { return "lepremiergouter/" + x.slice(0, 40); }), messages: h.slice(2) };
    });
  }

  /* --- Just enough MQTT 3.1.1 --- */
  function str(s) { var b = Array.from(enc.encode(s)); return [b.length >> 8, b.length & 255].concat(b); }
  function packet(type, body) {
    var n = body.length, len = [];
    do { var d = n % 128; n = Math.floor(n / 128); len.push(n ? d | 128 : d); } while (n);
    return new Uint8Array([type].concat(len, body));
  }
  function connect(url, on) {
    var ws, ping, buf = [], closed = false;
    function close() {
      if (closed) return;
      closed = true;
      clearInterval(ping);
      try { ws.close(); } catch (e) {}
      if (on.close) on.close();
    }
    try { ws = new WebSocket(url, "mqtt"); } catch (e) { setTimeout(close); return { close: close }; }
    ws.binaryType = "arraybuffer";
    ws.onopen = function () {
      var id = "lpg" + Array.from(crypto.getRandomValues(new Uint8Array(9)), function (b) { return (b % 36).toString(36); }).join("");
      ws.send(packet(0x10, str("MQTT").concat([4, 2, 0, 60], str(id))));
    };
    ws.onmessage = function (e) {
      buf = buf.concat(Array.from(new Uint8Array(e.data)));
      for (;;) {
        var n = 0, mul = 1, i = 1, b;
        do { if (i >= buf.length) return; b = buf[i++]; n += (b & 127) * mul; mul *= 128; } while (b & 128 && i < 5);
        if (n > 65536) { close(); return; }
        if (buf.length < i + n) return;
        var head = buf[0], body = buf.slice(i, i + n);
        buf = buf.slice(i + n);
        var type = head >> 4;
        if (type === 2) {
          if (body[1] !== 0) { close(); return; }
          ping = setInterval(function () { if (ws.readyState === 1) ws.send(packet(0xc0, [])); }, 30000);
          on.ready(ws);
        } else if (type === 3 && on.message) {
          var t = (body[0] << 8) | body[1], skip = (head >> 1) & 3 ? 2 : 0;
          on.message(dec.decode(new Uint8Array(body.slice(2 + t + skip))));
        } else if (type === 4 && on.ack) on.ack();
        else if (type === 9 && on.subscribed) on.subscribed();
      }
    };
    ws.onerror = ws.onclose = close;
    return { close: close };
  }

  function send(secret, status) {
    return codes(secret).then(function (c) {
      return new Promise(function (resolve, reject) {
        var left = RELAYS.length, done = false;
        RELAYS.forEach(function (url) {
          var ok = false;
          var conn = connect(url, {
            // Kept by the relay (retain), confirmed on arrival (QoS 1)
            ready: function (ws) { ws.send(packet(0x33, str(c.topics[status === "cancelled" ? 1 : 0]).concat([0, 1], Array.from(enc.encode(c.messages[STATUSES.indexOf(status)]))))); },
            ack: function () { ok = true; done = true; resolve(); conn.close(); },
            close: function () { clearTimeout(timer); if (!--left && !done && !ok) reject(new Error("no relay")); },
          });
          var timer = setTimeout(function () { conn.close(); }, 10000);
        });
      });
    });
  }

  function watch(secret, onStatus, synced) {
    var stopped = false, conns = [], timers = [], c = null;
    function open(i) {
      if (stopped || !c || conns[i]) return;
      clearTimeout(timers[i]);
      conns[i] = connect(RELAYS[i], {
        ready: function (ws) { ws.send(packet(0x82, [0, 1].concat(str(c.topics[0]), [1], str(c.topics[1]), [1]))); },
        subscribed: function () { if (synced) setTimeout(function () { if (synced && !stopped) synced(); synced = null; }, 600); },
        message: function (m) { var k = c.messages.indexOf(m); if (k !== -1 && !stopped) onStatus(STATUSES[k]); },
        close: function () { conns[i] = null; if (!stopped) timers[i] = setTimeout(function () { open(i); }, 5000); },
      });
    }
    codes(secret).then(function (r) { c = r; RELAYS.forEach(function (_, i) { open(i); }); });
    return {
      // Back on the page: phones silently cut connections in the background, so start fresh ones
      check: function () { RELAYS.forEach(function (_, i) { if (conns[i]) conns[i].close(); open(i); }); },
      close: function () { stopped = true; timers.forEach(clearTimeout); conns.forEach(function (x) { if (x) x.close(); }); },
    };
  }

  window.LPG_LIVE = { send: send, watch: watch, relays: RELAYS };
})();
