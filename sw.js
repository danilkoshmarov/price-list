const APP_CACHE = 'smoky-notes-app-v4';
const IMAGE_CACHE = 'smoky-notes-images-v1';
const MAX_CACHED_IMAGES = 250;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP_CACHE);
    await cache.addAll(['./', './index.html']);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => (key.startsWith('smoky-notes-') || key === 'smoky-notes-v3') && key !== APP_CACHE && key !== IMAGE_CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  if (request.destination === 'image') {
    event.respondWith((async () => {
      const cache = await caches.open(IMAGE_CACHE);
      const cached = await cache.match(request);

      const refresh = fetch(request).then(async response => {
        if (response && (response.ok || response.type === 'opaque')) {
          try {
            await cache.put(request, response.clone());
            const keys = await cache.keys();
            if (keys.length > MAX_CACHED_IMAGES) {
              await Promise.all(keys.slice(0, keys.length - MAX_CACHED_IMAGES).map(key => cache.delete(key)));
            }
          } catch (error) {
            console.warn('Image cache write failed:', error);
          }
        }
        return response;
      });

      if (cached) {
        event.waitUntil(refresh.catch(() => {}));
        return cached;
      }

      try {
        return await refresh;
      } catch (error) {
        return new Response('', { status: 504, statusText: 'Image unavailable offline' });
      }
    })());
    return;
  }

  // Never cache API/data requests: they must remain fresh.
  if (new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(async response => {
      if (response.ok) {
        const cache = await caches.open(APP_CACHE);
        cache.put('./index.html', response.clone()).catch(() => {});
      }
      return response;
    }).catch(async () => {
      const cache = await caches.open(APP_CACHE);
      return (await cache.match('./index.html')) || Response.error();
    }));
  }
});

console.log('Smoky Notes service worker v4 ready');
