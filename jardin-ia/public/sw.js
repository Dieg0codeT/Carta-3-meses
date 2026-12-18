// Service worker: guarda la app para que abra al instante y recibe fotos
// compartidas desde la galería en la app de administración (Android: Compartir → Jardín Admin).
const VERSION = "jardin-v6";
const ARCHIVOS = [
  "/", "/cliente.css", "/cliente.js", "/temporadas.js", "/sugeridas.js", "/fuente-titulos.woff2", "/fuente-texto.woff2",
  "/icono.svg", "/manifest.webmanifest",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(
        claves.filter((k) => k !== VERSION && k !== "compartidas").map((k) => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;

  if (url.pathname === "/compartir" && e.request.method === "POST") {
    e.respondWith((async () => {
      const form = await e.request.formData();
      const cache = await caches.open("compartidas");
      let n = 0;
      for (const foto of form.getAll("fotos")) {
        if (typeof foto === "string") continue;
        await cache.put(`/compartida/${Date.now()}-${n++}`, new Response(foto, { headers: { "Content-Type": foto.type } }));
      }
      return Response.redirect("/admin?compartido=1", 303);
    })());
    return;
  }

  if (url.pathname.startsWith("/api/") || e.request.method !== "GET") return;

  // Red primero (para recibir actualizaciones); si no hay señal, la copia guardada.
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copia = res.clone();
          caches.open(VERSION).then((c) => c.put(e.request, copia));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
