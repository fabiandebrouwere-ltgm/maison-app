// Service worker de Maison. Généré à chaque build par vite.config.ts :
// la version et la liste des fichiers sont injectées : inutile de les changer à la main.
const VERSION = '__VERSION__';
const CACHE = `maison-${VERSION}`;
const ASSETS = __ASSETS__;

// `cache: 'reload'` : on prend les fichiers sur le serveur, jamais une copie périmée du cache HTTP.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('maison-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Fichiers versionnés (assets/…) : cache d'abord. Le reste : réseau d'abord, cache si hors ligne.
// L'API GitHub n'est jamais mise en cache (autre origine).
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.includes('/assets/')) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
    return;
  }
  // La page et les fichiers non versionnés sont revalidés auprès du serveur (`no-cache`) : GitHub Pages
  // autorise 10 min de cache HTTP, ce qui laissait l'app installée sur une ancienne version.
  const fresh = req.mode === 'navigate'
    ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
    : fetch(req, { cache: 'no-cache' });
  event.respondWith(
    fresh
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./index.html'))),
  );
});

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data && event.data.text() }; }
  const shown = self.registration.showNotification(String(d.title || 'Maison').slice(0, 120), {
    body: String(d.body || '').slice(0, 300),
    tag: d.tag,
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    data: { url: d.url },
  });
  // Pastille de l'icône : nombre de tâches à faire, calculé par le script des rappels.
  const n = d.appBadge;
  const nav = self.navigator;
  const badge = Number.isInteger(n) && n >= 0 && nav && 'setAppBadge' in nav
    ? Promise.resolve().then(() => (n > 0 ? nav.setAppBadge(n) : nav.clearAppBadge())).catch(() => {})
    : Promise.resolve();
  event.waitUntil(Promise.all([shown, badge]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // On n'ouvre que des pages de l'app elle-même : #onglet ou #onglet/tache|entretien/id
  // (même format que LINK_PATTERN dans src/core/links.ts).
  const scope = self.registration.scope;
  const wanted = event.notification.data && event.notification.data.url;
  const raw = typeof wanted === 'string' && wanted.includes('#') ? wanted.slice(wanted.indexOf('#')) : '';
  const hash = /^#[a-z]+(?:\/(?:tache|entretien)\/[a-z0-9-]{1,60})?$/.test(raw) ? raw : '';
  const target = scope + hash;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        // App déjà ouverte : on lui passe l'adresse (navigate() échoue souvent sur iOS quand l'app est en veille).
        if ('focus' in c) { if (hash) c.postMessage({ type: 'open-link', hash }); return c.focus(); }
      }
      return self.clients.openWindow(target);
    }),
  );
});
