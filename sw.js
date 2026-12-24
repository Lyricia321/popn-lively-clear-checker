const cacheName = 'popn-lively-clear-checker-v1';
const home = self.registration.scope;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.add(home)));
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  if (event.request.mode !== 'navigate') return;
  const url = new URL(event.request.url);
  if (url.href !== home && url.href !== home + 'index.html') return;
  event.respondWith(loadChecker(event.request));
});

async function loadChecker(request) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(home, response.clone()).catch(() => {});
    }
    return response;
  } catch (error) {
    const saved = await cache.match(home);
    if (saved) return saved;
    throw error;
  }
}
