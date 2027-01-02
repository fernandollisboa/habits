// Abre o app sem internet. A página vem da rede primeiro, então versão nova chega na hora;
// com sinal ruim ou sem rede, usa a última cópia. Os dados ficam no localStorage, fora daqui.
const CACHE = "habitos-v1";
const PRAZO_MS = 2000;
const SDK = "https://www.gstatic.com/firebasejs/"; // o endereço tem a versão: a cópia nunca fica velha

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request("./", { cache: "no-cache" }))));
});
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())));

async function daRede(pedido, chave) {
  const r = await fetch(pedido);
  if (r.ok) await (await caches.open(CACHE)).put(chave, r.clone());
  return r;
}

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== "GET") return;
  if (request.mode === "navigate" && url.origin === location.origin) {
    const rede = daRede(new Request(url.origin + url.pathname, { cache: "no-cache" }), "./");
    e.waitUntil(rede.catch(() => {}));
    e.respondWith((async () => {
      const copia = await caches.match("./");
      if (!copia) return rede;
      const prazo = new Promise((ok) => setTimeout(ok, PRAZO_MS, copia));
      return Promise.race([rede.catch(() => copia), prazo]);
    })());
  } else if (url.href.startsWith(SDK) || (url.origin === location.origin && /\.(png|json)$/.test(url.pathname))) {
    e.respondWith(caches.match(request).then((r) => r || daRede(request, request)));
  }
});

// ---- Lembrete ----
self.addEventListener("push", (e) => {
  const { titulo, texto, dia } = e.data.json();
  e.waitUntil(self.registration.showNotification(titulo, {
    body: texto, tag: "lembrete", icon: "icone-192.png", badge: "selo.png", lang: "pt-BR", data: { dia },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const alvo = new URL(`./#${e.notification.data?.dia || "hoje"}`, self.registration.scope).href;
  e.waitUntil((async () => {
    const [aberta] = await self.clients.matchAll({ type: "window" });
    if (!aberta) return self.clients.openWindow(alvo);
    await aberta.navigate(alvo);
    return aberta.focus();
  })());
});
