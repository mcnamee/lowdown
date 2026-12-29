// lowdown service worker. The build fills in the two placeholders (see precache.ts).
//
// - Installing saves every file or fails. A half-saved app never replaces a whole one.
// - A new version waits. It takes over only when the page asks at launch, or once the app is closed.

const sw = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));
const VERSION = '__VERSION__';
/** @type {{ url: string, integrity: string }[]} */
const FILES = JSON.parse('__FILES__');

const PREFIX = `lowdown:${sw.registration.scope}:`;
const CACHE = PREFIX + VERSION;
const PAGE = sw.registration.scope;

sw.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // All or nothing. The hash check rejects a mix of old and new files while a deploy is still spreading.
      await cache.addAll(
        FILES.map(({ url, integrity }) => new Request(new URL(url, PAGE), { integrity, cache: 'reload' })),
      );
    })(),
  );
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
      }
      // Lets the first visit work offline without a reload. The page never reloads because of this.
      await sw.clients.claim();
    })(),
  );
});

sw.addEventListener('message', (event) => {
  if (event.data === 'activate') event.waitUntil(sw.skipWaiting());
});

sw.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(PAGE)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const saved = await cache.match(request.mode === 'navigate' ? PAGE : request, { ignoreSearch: true });
      return saved ?? fetch(request);
    })(),
  );
});
