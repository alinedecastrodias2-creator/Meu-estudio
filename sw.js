/* Meu Estúdio: guarda o app no aparelho para abrir sem internet.
   Com internet, busca sempre a versão nova; sem internet, usa a cópia guardada. */
var CACHE = "meu-estudio-offline-v1";

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return c.addAll(["./", "./index.html"]); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (ks) {
        return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

function guarda(req, res) {
  if (res && (res.ok || res.type === "opaque")) {
    var copia = res.clone();
    caches.open(CACHE).then(function (c) { c.put(req, copia); });
  }
  return res;
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var u = new URL(req.url);

  // Fontes do Google: usa a cópia guardada primeiro (mudam pouco).
  if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    e.respondWith(
      caches.match(req).then(function (m) {
        return m || fetch(req).then(function (res) { return guarda(req, res); });
      })
    );
    return;
  }

  // O próprio app: tenta a internet (versão nova); se falhar ou demorar mais de 4 s, usa a cópia.
  if (u.origin === self.location.origin) {
    var copia = function () {
      return caches.match(req, { ignoreSearch: true }).then(function (m) { return m || caches.match("./index.html"); });
    };
    var rede = fetch(req).then(function (res) { return guarda(req, res); });
    e.respondWith(new Promise(function (ok) {
      var feito = false;
      var t = setTimeout(function () { copia().then(function (m) { if (m && !feito) { feito = true; ok(m); } }); }, 4000);
      rede.then(function (res) { if (!feito) { feito = true; clearTimeout(t); ok(res); } })
        .catch(function () { clearTimeout(t); copia().then(function (m) { if (!feito) { feito = true; ok(m || Response.error()); } }); });
    }));
  }
});
