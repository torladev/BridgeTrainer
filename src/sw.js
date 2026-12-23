// Gjør at appen virker uten nett. Bygget fyller inn versjonen og fillisten (se vite.config.ts).
// Med nett hentes alltid nyeste index.html, så nye versjoner kommer med en gang.
const CACHE = 'bridgetrainer-__VERSION__';
const FILES = /* __FILES__ */ [];
const INDEX = new URL('index.html', self.registration.scope).href;

self.addEventListener('install', (e) => {
  // cache: 'reload' går forbi nettleserens egen cache, så filene hører til samme versjon
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(new URL(f, self.registration.scope), { cache: 'reload' })))));
});

// Den nye versjonen tar ikke over før appen er lukket. Da har en åpen side alltid filene sine.
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('bridgetrainer-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Siden fra nettet, eller den lagrede hvis nettet er borte eller tregt. */
async function page(request) {
  const saved = await caches.match(INDEX);
  if (!saved) return fetch(request);
  const slow = new Promise((resolve) => setTimeout(() => resolve(saved), 3000));
  return Promise.race([fetch(request).then((r) => (r.ok ? r : saved)).catch(() => saved), slow]).then((r) => r.clone());
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const path = request.url.slice(self.registration.scope.length).split(/[?#]/)[0];
  if (request.mode === 'navigate' && (path === '' || path === 'index.html')) e.respondWith(page(request));
  else e.respondWith(caches.match(request, { ignoreSearch: true }).then((r) => r ?? fetch(request)));
});
